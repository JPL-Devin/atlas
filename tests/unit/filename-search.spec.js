import { test, expect } from '@playwright/test'
import {
    buildFilenameQueryClause,
    buildWildcardPattern,
} from '../../src/core/filenameSearch.js'
import { getInitialActiveFilters } from '../../src/facets/FacetBuilder.js'
import { applyBasicSearchParams, hasFilterValue } from '../../src/core/searchPresetState.js'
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

    test('buildFilenameQueryClause emits case-insensitive wildcard by default', () => {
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

    test('buildFilenameQueryClause emits case-insensitive regexp when regex is true', () => {
        expect(buildFilenameQueryClause('NLF_0065.*\\.IMG', { regex: true })).toEqual({
            regexp: {
                uri: {
                    value: '.*NLF_0065.*\\.IMG.*',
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
        expect(filters._text.description).toMatch(/regular expression/i)
    })

    test('applyBasicSearchParams restores _text and _text_regex regardless of param order', () => {
        const defaults = getInitialActiveFilters(emptyMapping, ['_text'])

        const wildcardOnly = applyBasicSearchParams({ _text: 'NLF_0065' }, defaults, emptyMapping)
        expect(wildcardOnly._text.facets[0].state).toEqual({ input: 'NLF_0065' })

        const regexAfter = applyBasicSearchParams(
            { _text: 'NLF_0065.*\\.IMG', _text_regex: 'true' },
            defaults,
            emptyMapping
        )
        expect(regexAfter._text.facets[0].state).toEqual({
            input: 'NLF_0065.*\\.IMG',
            regex: true,
        })

        const regexBefore = applyBasicSearchParams(
            { _text_regex: 'true', _text: 'NLF_0065.*\\.IMG' },
            defaults,
            emptyMapping
        )
        expect(regexBefore._text.facets[0].state).toEqual({
            input: 'NLF_0065.*\\.IMG',
            regex: true,
        })
    })

    test('hasFilterValue ignores regex flag when input is empty or false', () => {
        const defaults = getInitialActiveFilters(emptyMapping, ['_text'])
        const regexOnly = applyBasicSearchParams({ _text_regex: 'true' }, defaults, emptyMapping)
        expect(hasFilterValue(regexOnly._text)).toBe(false)

        const clearedWithRegex = structuredClone(defaults._text)
        clearedWithRegex.facets[0].state = { input: false, regex: true }
        expect(hasFilterValue(clearedWithRegex)).toBe(false)

        const withInput = applyBasicSearchParams(
            { _text: '.IMG', _text_regex: 'true' },
            defaults,
            emptyMapping
        )
        expect(hasFilterValue(withInput._text)).toBe(true)
    })

    test('getActiveFilterChips formats wildcard and regex filename chips without a stray regex chip', () => {
        const defaults = getInitialActiveFilters(emptyMapping, ['_text'])

        const wildcardFilters = applyBasicSearchParams({ _text: '.IMG' }, defaults, emptyMapping)
        expect(getActiveFilterChips(wildcardFilters).map((chip) => chip.label)).toEqual([
            'Filename Search: .IMG',
        ])

        const regexFilters = applyBasicSearchParams(
            { _text: 'NLF_0065.*\\.IMG', _text_regex: 'true' },
            defaults,
            emptyMapping
        )
        expect(getActiveFilterChips(regexFilters).map((chip) => chip.label)).toEqual([
            'Filename Search (regex): NLF_0065.*\\.IMG',
        ])

        const regexOnlyFilters = applyBasicSearchParams(
            { _text_regex: 'true' },
            defaults,
            emptyMapping
        )
        expect(getActiveFilterChips(regexOnlyFilters)).toEqual([])
    })
})
