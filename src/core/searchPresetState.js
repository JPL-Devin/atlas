import { Map as ImmutableMap } from 'immutable'

import { getAppConfig } from './appConfig'
import { decodeGeoState, hasGeoBounds } from './geoFilters'
import { FILENAME_REGEX_PARAM_SUFFIX } from './filenameSearch'
import { SPACECRAFT } from '../config/filterPresets'
import { getInitialActiveFilters, getMappedFilter } from '../facets/FacetBuilder'
import { getFilterDisplayGroups } from '../facets/filterDisplayOrder'

export const getPresetFilterKeys = (preset, defaults = getAppConfig().defaultFilters) =>
    [...new Set([...defaults.filter((key) => !preset?.remove.includes(key)), ...(preset?.add || [])])]

export const getPresetFilterSummary = (preset, defaults = getAppConfig().defaultFilters) => {
    const defaultKeys = new Set(defaults)
    const presetKeys = new Set(getPresetFilterKeys(preset, defaults))
    const highlighted = [...new Set(preset.add)]
    return {
        featured: highlighted.filter((key) => defaultKeys.has(key)),
        added: highlighted.filter((key) => !defaultKeys.has(key)),
        hidden: [...defaultKeys].filter((key) => !presetKeys.has(key)),
    }
}

export const makePresetFilters = (mapping, preset, defaultValues = getAppConfig().defaultFilterValues) => {
    const filters = structuredClone(getInitialActiveFilters(mapping, getPresetFilterKeys(preset)))
    Object.entries(defaultValues || {}).forEach(([key, values]) => {
        if (filters[key]?.facets[0]) {
            filters[key].facets[0].state = structuredClone(values)
        }
    })
    return filters
}

export const hasFilterValue = (filter) =>
    filter?.facets.some(({ type, state = {} }) => {
        if (type === 'geo_bounds') {
            return hasGeoBounds(state?.bounds)
        }
        if (type === 'query_string') {
            return typeof state?.input === 'string' && state.input !== ''
        }
        return Object.values(state || {}).some((value) => {
            if (Array.isArray(value)) {
                return value.some((item) => item != null && item !== '')
            }
            if (value && typeof value === 'object') {
                return Object.values(value).some(Boolean)
            }
            return value === true || typeof value === 'number' || (typeof value === 'string' && value !== '')
        })
    }) || false

export const sameFilterLayout = (filters, defaults, retainedKeys = []) => {
    const keys = Object.keys(filters).filter((key) => !retainedKeys.includes(key))
    return keys.length === Object.keys(defaults).length &&
        keys.every((key) => Object.hasOwn(defaults, key))
}

export const planPresetSwitch = (current, defaults, clearKeys = []) => {
    const added = Object.keys(defaults).filter((key) => !current[key])
    const extras = Object.keys(current).filter((key) => !defaults[key])
    const kept = extras.filter((key) => hasFilterValue(current[key]) && !clearKeys.includes(key))
    const removed = extras.filter((key) => !kept.includes(key))
    const filters = Object.fromEntries([
        ...Object.keys(defaults).map((key) => [key, current[key] || defaults[key]]),
        ...kept.map((key) => [key, current[key]]),
    ])
    return { added, removed, kept, filters }
}

export const getPresetPreview = (current, defaults, isActive) => {
    const order = (keys) => getFilterDisplayGroups(keys).flatMap(([, groupedKeys]) => groupedKeys)
    const currentKeys = order(Object.keys(current))
    if (isActive) {
        return {
            isActive,
            rows: currentKeys.map((key) => ({ key, displayName: current[key].display_name, status: 'unchanged' })),
        }
    }

    const { filters, added, kept, removed } = planPresetSwitch(current, defaults)
    const nextKeys = order(ImmutableMap(filters).keySeq().toArray())
    const removedBefore = new Map()
    let nextCurrentKey = null
    for (const key of currentKeys.reverse()) {
        if (Object.hasOwn(filters, key)) {
            nextCurrentKey = key
        } else {
            const keys = removedBefore.get(nextCurrentKey) || []
            keys.unshift(key)
            removedBefore.set(nextCurrentKey, keys)
        }
    }
    const displayKeys = order([
        ...nextKeys.flatMap((key) => [...(removedBefore.get(key) || []), key]),
        ...(removedBefore.get(null) || []),
    ])
    return {
        isActive,
        rows: displayKeys.map((key) => ({
            key,
            displayName: (filters[key] || current[key]).display_name,
            status: removed.includes(key) ? 'removed' : added.includes(key) ? 'added' : kept.includes(key) ? 'kept' : 'unchanged',
        })),
    }
}

export const applyBasicSearchParams = (query, current, mapping) => {
    const filters = { ...current }
    Object.entries(query).forEach(([key, value]) => {
        if (key[0] === '_' && key !== '_text' && key !== `_text${FILENAME_REGEX_PARAM_SUFFIX}`) {
            return
        }
        const isKeywordFilter = key.endsWith('__filter')
        const isRegexFlag = !isKeywordFilter && key.endsWith(FILENAME_REGEX_PARAM_SUFFIX)
        const rawKey = isKeywordFilter
            ? key.slice(0, -'__filter'.length)
            : isRegexFlag
                ? key.slice(0, -FILENAME_REGEX_PARAM_SUFFIX.length)
                : key
        const [, mainKey, facetIndex] = /^(.*?)(?:-(\d+))?$/.exec(rawKey)
        const index = Number(facetIndex || 0)
        const filter = Object.hasOwn(filters, mainKey) ? filters[mainKey] : getMappedFilter(mapping, mainKey)
        const facet = filter?.facets?.[index]
        if (!facet || !value) {
            return
        }
        if (isKeywordFilter) {
            if (facet.type !== 'keyword') {
                return
            }
            const next = structuredClone(filter)
            next.facets[index].state = { ...(facet.state || {}), __filter: value }
            filters[mainKey] = next
            return
        }
        if (isRegexFlag) {
            if (facet.type !== 'query_string') {
                return
            }
            const next = structuredClone(filter)
            next.facets[index].state = {
                ...(facet.state || {}),
                regex: value === true || value === 'true',
            }
            filters[mainKey] = next
            return
        }
        let state
        if (facet.type === 'geo_bounds') {
            state = decodeGeoState(value, facet.geoType)
            if (!state) return
        } else if (['query_string', 'text', 'number'].includes(facet.type)) {
            state = { input: value }
        } else if (['date_range', 'input_range', 'slider_range'].includes(facet.type)) {
            if (!value.includes('_to_')) {
                return
            }
            const [start, end] = value.split('_to_')
            state = facet.type === 'date_range'
                ? { daterange: { start, end } }
                : { range: [start === '' ? null : Number(start), end === '' ? null : Number(end)] }
            if (state.range?.some(Number.isNaN)) {
                return
            }
        } else if (facet.type === 'keyword') {
            state = Object.fromEntries(value.split(',').filter(Boolean).map((item) => [item, true]))
        } else {
            return
        }

        const next = structuredClone(filter)
        next.facets[index].state = {
            ...(facet.state?.exclude ? { exclude: facet.state.exclude } : {}),
            ...(facet.state?.__filter ? { __filter: facet.state.__filter } : {}),
            ...(facet.state?.regex ? { regex: facet.state.regex } : {}),
            ...state,
        }
        filters[mainKey] = next
    })
    return filters
}

export const applyPresetQuery = (preset, filters, mapping) => {
    if (!preset?.query) {
        return filters
    }

    const fixed = applyBasicSearchParams(preset.query, {}, mapping)
    const next = { ...fixed, ...filters, ...fixed }
    if (preset.spacecraft && next[SPACECRAFT]) {
        const spacecraft = structuredClone(next[SPACECRAFT])
        const facet = spacecraft.facets[0]
        if (facet?.state) {
            facet.state = Object.fromEntries(Object.entries(facet.state).filter(([key]) => preset.spacecraft.includes(key)))
        }
        next[SPACECRAFT] = spacecraft
    }
    return next
}
