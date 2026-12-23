import { capitalize, prettify, isObject, objectToString } from '../../../../../../core/utils'
import {
    formatGeoBounds, GEO_RELATIONS, hasGeoBounds, normalizeGeoState,
} from '../../../../../../core/geoFilters'

export const getActiveFilterChips = (activeFilters) => {
    const chips = []

    Object.keys(activeFilters).forEach((filterKey) => {
        const filter = activeFilters[filterKey]
        if (filter == null || filter.facets == null) return

        filter.facets.forEach((facet, facetId) => {
            if (!facet.state) return

            if (facet.type === 'geo_bounds') {
                const { bounds, relation } = facet.state
                if (hasGeoBounds(bounds)) {
                    const coordinates = formatGeoBounds(bounds)
                    const label = relation ? `${GEO_RELATIONS[relation].label}: ${coordinates}` : coordinates
                    chips.push({
                        id: `${filterKey}-${facetId}`,
                        label: `${filter.display_name}: ${label}`,
                        filterKey,
                        facetId,
                        clearedState: normalizeGeoState({}, facet.geoType),
                    })
                }
                return
            }

            Object.keys(facet.state).forEach((stateKey) => {
                if (stateKey === 'exclude' || stateKey === 'regex') {
                    return
                }
                let value = facet.state[stateKey]
                if ((stateKey === '__filter' || stateKey === 'input') && (value == '' || value == null)) {
                    return
                }
                if (value === false) return
                if (value === true) value = stateKey

                if (typeof value !== 'string' && value.length === 2) {
                    if (value[0] == null && value[1] == null) return
                    value = `${value[0]?.toFixed(2) ?? 'Any'} ➔ ${value[1]?.toFixed(2) ?? 'Any'}`
                } else if (isObject(value)) 
                    value = objectToString(value)
                

                let subName = ''
                if (filter.facets.length > 1)
                    subName = ` (${facet.display_name || prettify(facet.field_name)})`
                if (stateKey === 'input' && facet.state.regex) {
                    subName += ' (regex)'
                }

                chips.push({
                    id: `${filterKey}-${facetId}-${stateKey}`,
                    label: `${capitalize(filter.display_name || filterKey)}${subName}: ${
                        stateKey === '__filter' ? `*${value}*` : value
                    }`,
                    filterKey,
                    facetId,
                    stateKey,
                    currentValue: facet.state[stateKey],
                })
            })
        })
    })

    return chips
}
