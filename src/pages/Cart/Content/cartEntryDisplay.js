import { getFilename } from '../../../core/utils'

function describeQuery(query) {
    if (!query || typeof query !== 'object') {
        return ''
    }
    const clauses = Array.isArray(query) ? query : [query]
    return clauses
        .flatMap((clause) => {
            if (!clause || typeof clause !== 'object') {
                return []
            }
            if (clause.bool) {
                const { must, filter, should, must_not } = clause.bool
                const alternatives = describeQuery(should).replaceAll(' / ', ' or ')
                const excluded = describeQuery(must_not)
                return [
                    describeQuery(must),
                    describeQuery(filter),
                    alternatives && `(${alternatives})`,
                    excluded && `Not (${excluded})`,
                ]
            }
            if (clause.nested) {
                return [describeQuery(clause.nested.query)]
            }
            if (typeof clause.query_string?.query === 'string') {
                return [
                    clause.query_string.query.replace(/^_exists_:gather\.uri AND \((.*)\)$/s, '$1'),
                ]
            }
            return ['term', 'terms', 'match', 'match_phrase', 'regexp', 'range'].flatMap(
                (operation) =>
                    Object.entries(clause[operation] || {}).map(([field, value]) => {
                        const name = field
                            .replace(/\.keyword$/, '')
                            .split('.')
                            .pop()
                        const detail = Array.isArray(value)
                            ? value.join(', ')
                            : (value?.value ??
                              value?.query ??
                              (operation === 'range'
                                  ? Object.entries(value || {})
                                        .map(([operator, limit]) => `${operator} ${limit}`)
                                        .join(', ')
                                  : value))
                        return typeof detail === 'object' ? '' : `${name}=${detail}`
                    })
            )
        })
        .filter(Boolean)
        .join(' / ')
}

export function cartEntryDisplay(type, item) {
    const { uri, query, name } = item
    if (type === 'query' || type === 'regex') {
        const summary = describeQuery(query)
        const detail = type === 'regex' ? summary.replace(/^uri=/, '') : summary
        const fallback = type === 'regex' ? 'Filename pattern' : summary || 'Saved search'
        return { title: name || detail || fallback, detail, full: detail }
    }
    const raw = uri || ''
    const detail = raw.startsWith('atlas:') ? raw.slice(raw.indexOf(':/') + 1).split('::')[0] : raw
    const pdsStandard =
        type === 'directory' ? /^atlas:(pds[34]):/.exec(raw)?.[1] : undefined
    return {
        title:
            getFilename(detail.replace(/\/+$/, '')) ||
            name ||
            (type === 'directory' ? 'Archive root' : 'Unnamed product'),
        detail,
        full: raw,
        ...(pdsStandard ? { pdsStandard } : {}),
    }
}
