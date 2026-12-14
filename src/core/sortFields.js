// Keyword-typed fields to sort on in place of text-only fields that have no keyword sub-field
export const SORT_FIELD_FALLBACKS = {
    'gather.pds_archive.file_name': 'archive.name',
}

const resolveSortField = (properties, field) => {
    let definition = { properties }
    for (const key of field.split('.')) {
        definition = definition?.properties?.[key]
        if (definition == null) {
            return field
        }
    }
    if (definition.type !== 'text' || definition.fielddata === true) {
        return field
    }
    const subFields = definition.fields || {}
    const keyword = Object.keys(subFields).find((k) => subFields[k].type === 'keyword')
    return keyword != null ? `${field}.${keyword}` : null
}

/**
 * Resolves the index field to sort on for a dotted field path.
 * Text fields sort on their keyword sub-field (or their SORT_FIELD_FALLBACKS field).
 * @param {Object} mapping - raw index mapping ({ mappings: { properties } })
 * @param {string} field
 * @return {string|null} field to sort on, or null if the field can't be sorted
 */
export const getSortField = (mapping, field) => {
    if (field == null) {
        return null
    }
    const properties = mapping?.mappings?.properties
    if (properties == null) {
        return field
    }
    const sortField = resolveSortField(properties, field)
    if (sortField != null || SORT_FIELD_FALLBACKS[field] == null) {
        return sortField
    }
    return resolveSortField(properties, SORT_FIELD_FALLBACKS[field])
}

/**
 * Builds the OpenSearch sort object for a search query.
 * When sorting by novelty, adds start_time as a secondary sort key so records
 * without a novelty score don't tie at null and fall through to uri asc.
 * Avoids overwriting a primary sort on uri or release_id with fixed tie-breakers.
 */
export const buildSearchSortSpec = (
    mapping,
    resultSorting,
    { noveltyField, startTimeField, uriField, releaseIdField }
) => {
    const sortField =
        getSortField(mapping, resultSorting.field) ??
        getSortField(mapping, resultSorting.defaultField)

    const sortSpec = {}
    if (sortField != null) {
        sortSpec[sortField] = {
            order: resultSorting.direction,
            missing: '_last',
            unmapped_type: 'keyword',
        }
    }
    if (sortField === noveltyField) {
        sortSpec[startTimeField] = {
            order: resultSorting.direction,
            missing: '_last',
            unmapped_type: 'date',
        }
    }
    if (sortField !== uriField) {
        sortSpec[uriField] = 'asc'
    }
    if (sortField !== releaseIdField) {
        sortSpec[releaseIdField] = 'desc'
    }
    return sortSpec
}
