import { test, expect } from '@playwright/test'

import { describeSavedSearch, explainSavedRegex } from '../../src/pages/Cart/Content/CartView/itemDetailsModel'

test('summarizes Atlas search conditions including same-field alternatives', () => {
    const { summary, conditions } = describeSavedSearch({ bool: {
        must: [
            { bool: { should: [{ match: { 'gather.common.mission': 'mars_2020' } }] } },
            { bool: { should: [{ term: { target: 'Mars' } }, { term: { target: 'Phobos' } }] } },
            { range: { 'gather.time.start_time': { gte: '2023-06-09', lt: '2023-06-30' } } },
            { regexp: { 'gather.pds_archive.file_name': { value: '.*NAVCAM.*', case_insensitive: true } } },
            { exists: { field: 'gather.uri' } },
        ],
        must_not: [{ wildcard: { 'gather.pds_archive.bundle_id': '*deprecated*' } }],
    } })
    expect(summary).toMatch(/Finds products with mission matching “Mars 2020”/)
    expect(summary).toContain('target matching “Mars” or “Phobos”')
    expect(summary).toContain('start time on or after 2023-06-09 and before 2023-06-30')
    expect(summary).toContain('containing “NAVCAM” (ignoring case)')
    expect(conditions[0]).toMatchObject({ label: 'Mission', value: 'mars_2020' })
})

test('complex, advanced and unknown searches show conditions without inventing logic', () => {
    const complex = describeSavedSearch({ bool: {
        must: [{ match: { 'gather.common.target': 'Mars' } }],
        should: [{ term: { 'unfamiliar.special_field': 'one' } }],
        must_not: [{ match: { 'gather.common.target': 'Phobos' } }],
    } })
    expect(complex.summary).toBeUndefined()
    expect(complex.groups).toEqual([{ label: 'Target', values: ['Mars', 'Phobos'] }, { label: 'Special field', values: ['one'] }])
    expect(describeSavedSearch({ bool: { must: [{ query_string: { query: 'target:Mars AND NOT target:Phobos' } }] } }).groups)
        .toEqual([{ label: 'Advanced search', values: ['target:Mars AND NOT target:Phobos'] }])
    expect(describeSavedSearch({ bool: { must: [{ term: { weird: 'x' } }] } }).summary).toBeUndefined()
    expect(describeSavedSearch({ bool: { must: [{ bool: { should: [{ term: { target: 'Mars' } }], minimum_should_match: 0 } }] } }).summary)
        .toBeUndefined()
    expect(describeSavedSearch({ bool: { must: [null, { script: { script: {} } }] } })).toMatchObject({ groups: [], incomplete: true })
})

function regexQuery(value, extra = []) {
    return { bool: { must: [
        { regexp: { uri: { value, case_insensitive: true } } },
        { match: { 'archive.fs_type': 'file' } },
        ...extra,
    ] } }
}

test('explains a supported whole-URI regex and checks both examples', () => {
    const pattern = 'atlas:pds4:mars_2020:perseverance:/navcam/.*NAVCAM_[0-9]+\\.IMG'
    const result = explainSavedRegex(regexQuery(pattern))
    expect(result.tokens.map(({ token }) => token)).toEqual(['atlas:pds4:mars_2020:perseverance:/navcam/', '.*', 'NAVCAM_', '[0-9]+', '\\.IMG'])
    expect(result).toMatchObject({ caseSensitive: false, includeDirectories: false })
    const regex = new RegExp(`^(?:${pattern})$`, 'i')
    expect(regex.test(result.examples.match)).toBe(true)
    expect(regex.test(result.examples.nonMatch)).toBe(false)
})

test('does not generate examples for unsupported regex features or hidden constraints', () => {
    expect(explainSavedRegex(regexQuery('(NAV|HAZ)CAM.*')).examples).toBeUndefined()
    expect(explainSavedRegex(regexQuery('scene.IMG')).examples).toBeUndefined()
    expect(explainSavedRegex(regexQuery('.*')).examples).toBeNull()
    expect(explainSavedRegex(regexQuery('NAVCAM.*', [{ term: { release_id: 2 } }]))).toEqual({ pattern: 'NAVCAM.*' })
    expect(explainSavedRegex({ bool: { must: [{ regexp: null }] } })).toBeNull()
})
