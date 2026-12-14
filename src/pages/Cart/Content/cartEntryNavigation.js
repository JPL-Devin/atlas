import { ES_PATHS, HASH_PATHS } from '../../../core/constants'
import { getPublicUrl } from '../../../core/runtimeConfig'
import { removeComments } from '../../../core/utils'
import { getSearchURL } from '../../Search/Panels/FiltersPanel/subcomponents/FilterList/FilterList'

const legacyFacets = ['mission', 'instrument', 'spacecraft', 'target', 'product_type']

const clauses = (list) => (Array.isArray(list) ? list : list ? [list] : [])

export function savedCartSearch(item) {
    if (item.cartSearch) {return item.cartSearch}
    const bool = item.query?.bool
    if (!bool) {return null}
    const baseExclusions = ['gather.pds_archive.bundle_id', 'gather.pds_archive.volume_id']
    if (bool.should || clauses(bool.must_not).some((clause) =>
        !clause || Object.keys(clause).length !== 1 || !baseExclusions.some((field) => clause.wildcard?.[field] === '*deprecated*')
    )) {return null}
    const filters = [...clauses(bool.must), ...clauses(bool.filter)].filter((clause) => clause?.exists?.field !== 'gather.uri')
    const advanced = filters.length === 1 &&
        typeof filters[0]?.query_string?.query === 'string' &&
        filters[0].query_string.query.match(/^_exists_:gather\.uri AND \((.*)\)$/s)
    if (advanced) {return { advanced: advanced[1] }}
    const query = {}
    for (const filter of filters) {
        if (!filter) {return null}
        const alternatives = filter.bool ? clauses(filter.bool.should) : [filter]
        if (filter.bool && Object.keys(filter.bool).some((key) => key !== 'should')) {return null}
        const values = []
        let facet
        for (const clause of alternatives) {
            if (!clause) {return null}
            const entries = Object.entries(clause.term ?? clause.match ?? clause.terms ?? {})
            if (entries.length !== 1 || Object.keys(clause).length !== 1) {return null}
            const [[field, raw]] = entries
            const key = legacyFacets.find((name) => field === name || field === ES_PATHS[name]?.join('.'))
            if (!key || (facet && key !== facet) || query[ES_PATHS[key].join('.')]) {return null}
            facet = key
            const input = raw?.query ?? raw?.value ?? raw
            const terms = Array.isArray(input) ? input : [input]
            if (terms.some((value) => typeof value !== 'string' || !value || value.includes(',') || value.includes('_to_'))) {return null}
            values.push(...terms)
        }
        if (!facet || !values.length) {return null}
        query[ES_PATHS[facet].join('.')] = values.join(',')
    }
    return { query }
}

export function savedCartRegex(query) {
    const must = clauses(query?.bool?.must)
    const regexp = must.find((clause) => clause?.regexp?.uri)?.regexp.uri
    const pattern = typeof regexp === 'string' ? regexp : regexp?.value
    if (typeof pattern !== 'string' || !pattern) {return null}
    return {
        pattern,
        caseSensitive: !regexp.case_insensitive,
        includeDirectories: !must.some((clause) => clause?.match?.['archive.fs_type'] === 'file'),
    }
}

export function savedCartSearchUrl(search) {
    if (!search) {return null}
    const base = getPublicUrl()
    if (typeof search.advanced === 'string') {
        const cleaned = removeComments(search.advanced)
        return `${base}${HASH_PATHS.search}${cleaned ? `?_adv=${encodeURIComponent(cleaned)}` : ''}`
    }
    if (search.filters) {
        return `${base}${getSearchURL(search.filters)}`
    }
    if (search.query) {
        const qs = Object.entries(search.query)
            .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
            .join('&')
        return `${base}${HASH_PATHS.search}${qs ? `?${qs}` : ''}`
    }
    return `${base}${HASH_PATHS.search}`
}

export function savedCartRegexUrl(regex) {
    if (!regex?.pattern) {return null}
    const params = new URLSearchParams({
        _regex: regex.pattern,
        _regexCase: regex.caseSensitive ? '1' : '0',
        _regexDirs: regex.includeDirectories ? '1' : '0',
    })
    return `${getPublicUrl()}${HASH_PATHS.fileExplorer}?${params.toString()}`
}
