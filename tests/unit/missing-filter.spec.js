import { test, expect } from '@playwright/test'
import { fromJS } from 'immutable'
import {
    buildMissingAgg,
    buildMissingQuery,
    buildSearchQuery,
} from '../../src/core/redux/actions/actions'
import { MISSING_FILTER_KEY, MISSING_AGG_SUFFIX } from '../../src/core/constants'
import { mergeKeywordValues } from '../../src/core/utils'
import {
    applyBasicSearchParams,
    applyPresetQuery,
    hasFilterValue,
} from '../../src/core/searchPresetState'
import { getActiveFilterChips } from '../../src/pages/Search/Panels/ResultsPanel/subcomponents/ChippedFilters/activeFilterChips'
import { basicToAdvancedFilters } from '../../src/pages/Search/Panels/FiltersPanel/subcomponents/AdvancedFilter/AutocompleteMapping'
import { formatMappings } from '../../src/facets/FacetBuilder'

const state = fromJS({ filterType: 'basic' })
const mapping = formatMappings({
    mappings: {
        properties: {
            gather: {
                properties: {
                    common: {
                        properties: {
                            mission: { type: 'keyword' },
                            spacecraft: { type: 'keyword' },
                            target: { type: 'keyword' },
                        },
                    },
                    time: { properties: { start_time: { type: 'date' } } },
                    archive: { properties: { size: { type: 'long' } } },
                },
            },
        },
    },
})

const keyword = (field, selection, nestedPath = false) => ({
    display_name: field,
    facets: [{ field, state: selection, type: 'keyword', component: 'list', nestedPath }],
})

const rangeFilter = (field, type, selection, nestedPath = false) => ({
    display_name: field,
    facets: [{ field, state: selection, type, component: type === 'date_range' ? 'date_range' : 'slider_range', nestedPath }],
})

test('buildMissingAgg and buildMissingQuery handle flat and nested fields', () => {
    expect(buildMissingAgg('gather.common.target', false)).toEqual({
        missing: { field: 'gather.common.target' },
    })
    expect(buildMissingAgg('items.name', 'items')).toEqual({
        filter: {
            bool: {
                must_not: [
                    {
                        nested: {
                            path: 'items',
                            query: { exists: { field: 'items.name' } },
                        },
                    },
                ],
            },
        },
    })
    expect(buildMissingQuery('gather.common.target', false)).toEqual({
        bool: { must_not: [{ exists: { field: 'gather.common.target' } }] },
    })
    expect(buildMissingQuery('items.name', 'items')).toEqual({
        bool: {
            must_not: [
                {
                    nested: {
                        path: 'items',
                        query: { exists: { field: 'items.name' } },
                    },
                },
            ],
        },
    })
})

test('buildSearchQuery attaches missing aggs for basic keyword and range filters', () => {
    const filters = {
        target: keyword('gather.common.target', {}),
        nested_kw: keyword('items.name', {}, 'items'),
        sol: rangeFilter('gather.pds3.sol', 'input_range', {}),
        start_time: rangeFilter('gather.time.start_time', 'date_range', {}),
    }
    const { aggs } = buildSearchQuery(state, filters)
    expect(aggs[`target${MISSING_AGG_SUFFIX}`]).toEqual({ missing: { field: 'gather.common.target' } })
    expect(aggs[`nested_kw${MISSING_AGG_SUFFIX}`]).toEqual(buildMissingAgg('items.name', 'items'))
    expect(aggs[`sol${MISSING_AGG_SUFFIX}`]).toEqual({ missing: { field: 'gather.pds3.sol' } })
    expect(aggs[`start_time${MISSING_AGG_SUFFIX}`]).toEqual({ missing: { field: 'gather.time.start_time' } })
})

test('keyword missing filter composes with checked values via bool.should and is omitted by skipCheckedFilter', () => {
    const filters = {
        target: keyword('gather.common.target', { mars: true, [MISSING_FILTER_KEY]: true }),
    }
    const { query } = buildSearchQuery(state, filters)
    expect(query.bool.must[0]).toEqual({
        bool: {
            should: [
                { match: { 'gather.common.target': 'mars' } },
                { bool: { must_not: [{ exists: { field: 'gather.common.target' } }] } },
            ],
        },
    })

    const skipped = buildSearchQuery(state, filters, { skipCheckedFilter: 'target' }).query
    expect(skipped.bool.must).toEqual([{ exists: { field: 'gather.uri' } }])
})

test('numeric and date range filters emit must_not exists when __missing is true', () => {
    const filters = {
        sol: rangeFilter('gather.pds3.sol', 'input_range', { [MISSING_FILTER_KEY]: true, range: [1, 10] }),
        start_time: rangeFilter('gather.time.start_time', 'date_range', { [MISSING_FILTER_KEY]: true }),
        nested_num: rangeFilter('items.score', 'slider_range', { [MISSING_FILTER_KEY]: true }, 'items'),
    }
    const { query } = buildSearchQuery(state, filters)
    expect(query.bool.must).toContainEqual({
        bool: { should: [{ bool: { must_not: [{ exists: { field: 'gather.pds3.sol' } }] } }] },
    })
    expect(query.bool.must).toContainEqual({
        bool: { should: [{ bool: { must_not: [{ exists: { field: 'gather.time.start_time' } }] } }] },
    })
    expect(query.bool.must).toContainEqual({
        bool: {
            should: [
                {
                    bool: {
                        must_not: [
                            { nested: { path: 'items', query: { exists: { field: 'items.score' } } } },
                        ],
                    },
                },
            ],
        },
    })

    // skipCheckedFilter omits the range/date filter's own active clause so its missing agg count stays accurate
    const activeRangeFilters = {
        size: rangeFilter('archive.size', 'slider_range', { range: [10, 50] }),
        start_time: rangeFilter('gather.time.start_time', 'date_range', {
            daterange: { start: '2020-01-01T00:00:00.000Z', end: '2021-01-01T00:00:00.000Z' },
        }),
    }
    const skippedSize = buildSearchQuery(state, activeRangeFilters, { skipCheckedFilter: 'size' }).query
    expect(JSON.stringify(skippedSize)).not.toContain('archive.size')
    expect(JSON.stringify(skippedSize)).toContain('gather.time.start_time')

    const skippedDate = buildSearchQuery(state, activeRangeFilters, { skipCheckedFilter: 'start_time' }).query
    expect(JSON.stringify(skippedDate)).not.toContain('gather.time.start_time')
    expect(JSON.stringify(skippedDate)).toContain('archive.size')
})

test('mergeKeywordValues does not inject __missing as a regular term row', () => {
    const merged = mergeKeywordValues(
        [{ key: 'mars', doc_count: 5 }],
        [{ key: 'mars', doc_count: 2 }],
        { mars: true, [MISSING_FILTER_KEY]: true }
    )
    expect(merged).toEqual([{ key: 'mars', doc_count: 2 }])
})

test('applyBasicSearchParams and hasFilterValue handle __missing for keyword, numeric, and date filters', () => {
    const parsed = applyBasicSearchParams(
        {
            'gather.common.target': `mars,${MISSING_FILTER_KEY}`,
            'gather.time.start_time': MISSING_FILTER_KEY,
            'gather.archive.size': MISSING_FILTER_KEY,
        },
        {},
        mapping
    )

    expect(parsed['gather.common.target'].facets[0].state).toEqual({
        mars: true,
        [MISSING_FILTER_KEY]: true,
    })
    expect(parsed['gather.time.start_time'].facets[0].state).toEqual({
        [MISSING_FILTER_KEY]: true,
    })
    expect(parsed['gather.archive.size'].facets[0].state).toEqual({
        [MISSING_FILTER_KEY]: true,
    })

    expect(hasFilterValue(parsed['gather.common.target'])).toBe(true)
    expect(hasFilterValue(parsed['gather.time.start_time'])).toBe(true)
    expect(hasFilterValue(parsed['gather.archive.size'])).toBe(true)
    expect(
        hasFilterValue({ facets: [{ type: 'date_range', state: { [MISSING_FILTER_KEY]: false } }] })
    ).toBe(false)
})

test('getActiveFilterChips displays Missing / null label for __missing state', () => {
    const chips = getActiveFilterChips({
        'gather.common.target': {
            display_name: 'target',
            facets: [{ type: 'keyword', state: { mars: true, [MISSING_FILTER_KEY]: true } }],
        },
        'gather.time.start_time': {
            display_name: 'start time',
            facets: [{ type: 'date_range', state: { [MISSING_FILTER_KEY]: true, daterange: false } }],
        },
    })
    expect(chips.map((c) => c.label)).toEqual([
        'Target: mars',
        'Target: Missing / null',
        'Start time: Missing / null',
    ])
})

test('applyPresetQuery preserves spacecraft __missing selection alongside preset spacecraft allowlist', () => {
    const parsed = applyBasicSearchParams(
        {
            'gather.common.spacecraft': `perseverance,other_craft,${MISSING_FILTER_KEY}`,
        },
        {},
        mapping
    )
    const preset = {
        query: { 'gather.common.mission': 'mars_2020' },
        spacecraft: ['perseverance', 'ingenuity'],
    }
    const result = applyPresetQuery(preset, parsed, mapping)
    expect(result['gather.common.spacecraft'].facets[0].state).toEqual({
        perseverance: true,
        [MISSING_FILTER_KEY]: true,
    })
})

test('basicToAdvancedFilters translates __missing to Lucene NOT _exists_ syntax', () => {
    expect(
        basicToAdvancedFilters({
            target: keyword('gather.common.target', {
                '1985U1': true,
                [MISSING_FILTER_KEY]: true,
            }),
            size: rangeFilter('archive.size', 'slider_range', {
                [MISSING_FILTER_KEY]: true,
                range: false,
            }),
        })
    ).toBe(
        '(gather.common.target:1985U1 OR (NOT _exists_:gather.common.target)) AND (NOT _exists_:archive.size)'
    )
})
