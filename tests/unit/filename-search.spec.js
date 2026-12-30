import { test, expect } from '@playwright/test'
import { fromJS } from 'immutable'
import { buildSearchQuery } from '../../src/core/redux/actions/actions'
import { getInitialActiveFilters } from '../../src/facets/FacetBuilder.js'
import { applyBasicSearchParams } from '../../src/core/searchPresetState.js'
import { getActiveFilterChips } from '../../src/pages/Search/Panels/ResultsPanel/subcomponents/ChippedFilters/activeFilterChips.js'

const state = fromJS({ filterType: 'basic' })
const filenameFilter = (input) => ({
    _text: {
        facets: [{ field: '*', state: { input }, type: 'query_string', component: 'text' }],
    },
})

test.describe('Filename Search query building', () => {
    test('buildSearchQuery emits case-insensitive wildcard on uri without redundant outer stars', () => {
        const cases = [
            ['NLF_0065', '*NLF_0065*'],
            ['.IMG', '*.IMG*'],
            ['NLF_0065*.IMG', '*NLF_0065*.IMG*'],
            ['*NLF_0065*', '*NLF_0065*'],
            ['*', '*'],
            ['NLF_006?', '*NLF_006?*'],
        ]
        for (const [input, expected] of cases) {
            const { query } = buildSearchQuery(state, filenameFilter(input))
            expect(query.bool.must).toContainEqual({
                bool: {
                    should: [
                        {
                            wildcard: {
                                uri: {
                                    value: expected,
                                    case_insensitive: true,
                                },
                            },
                        },
                    ],
                },
            })
        }
    })
})

test.describe('Filename Search filter metadata and URL state', () => {
    const emptyMapping = { groups: {} }

    test('getInitialActiveFilters labels _text as Filename Search', () => {
        const filters = getInitialActiveFilters(emptyMapping, ['_text'])
        expect(filters._text.display_name).toBe('Filename Search')
        expect(filters._text.facets[0].field_name).toBe('Search filenames (wildcards * ?)')
        expect(filters._text.description).toMatch(/wildcard/i)
    })

    test('applyBasicSearchParams restores _text and activeFilterChips labels it Filename Search', () => {
        const defaults = getInitialActiveFilters(emptyMapping, ['_text'])
        const filters = applyBasicSearchParams({ _text: 'NLF_0065*.IMG' }, defaults, emptyMapping)
        expect(filters._text.facets[0].state).toEqual({ input: 'NLF_0065*.IMG' })
        expect(getActiveFilterChips(filters).map((chip) => chip.label)).toEqual([
            'Filename Search: NLF_0065*.IMG',
        ])
    })
})
