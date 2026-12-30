import { test, expect } from '@playwright/test'
import {
    buildFilenameQueryClause,
    buildWildcardPattern,
} from '../../src/core/filenameSearch.js'
import { getInitialActiveFilters } from '../../src/facets/FacetBuilder.js'
import { applyBasicSearchParams } from '../../src/core/searchPresetState.js'
import { getActiveFilterChips } from '../../src/pages/Search/Panels/ResultsPanel/subcomponents/ChippedFilters/activeFilterChips.js'

test.describe('filenameSearch query building', () => {
    test('buildWildcardPattern wraps plain substrings and avoids redundant outer stars', () => {
        expect(buildWildcardPattern('NLF_0065')).toBe('*NLF_0065*')
        expect(buildWildcardPattern('.IMG')).toBe('*.IMG*')
        expect(buildWildcardPattern('NLF_0065*.IMG')).toBe('*NLF_0065*.IMG*')
        expect(buildWildcardPattern('*NLF_0065*')).toBe('*NLF_0065*')
        expect(buildWildcardPattern('*')).toBe('*')
        expect(buildWildcardPattern('NLF_006?')).toBe('*NLF_006?*')
    })

    test('buildFilenameQueryClause emits case-insensitive wildcard on uri', () => {
        expect(buildFilenameQueryClause('.IMG')).toEqual({
            wildcard: {
                uri: {
                    value: '*.IMG*',
                    case_insensitive: true,
                },
            },
        })
        expect(buildFilenameQueryClause('NLF_0065*.IMG', { field: 'gather.uri' })).toEqual({
            wildcard: {
                'gather.uri': {
                    value: '*NLF_0065*.IMG*',
                    case_insensitive: true,
                },
            },
        })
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
