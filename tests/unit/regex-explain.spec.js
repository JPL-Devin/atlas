import { expect, test } from '@playwright/test'
import { ATLAS_URI_PREFIX, composeRegexSuffix } from '../../src/core/regexSearch'
import { explainRegex } from '../../src/pages/RegexSearch/explainRegex'

const exact = value => ({ mode: 'exact', value })
const segments = [exact('pds4'), exact('mars.2020'), { mode: 'any' }, { mode: 'custom', value: 'a|b' }]
const textOf = sections => sections.map(({ text }) => text).join('')

test('explains structured fields using the exact composed and escaped text', () => {
    const remainder = '/browse/(xml|lbl)[0-9]{3}.*[.]'
    const sections = explainRegex({ segments, remainder })
    expect(textOf(sections)).toBe(ATLAS_URI_PREFIX + composeRegexSuffix(segments, remainder))
    expect(sections.filter(({ label }) => label).map(({ text, label }) => [text, label])).toEqual([
        ['atlas:', 'Fixed prefix'], ['pds4', 'Standard · Exact'], ['mars\\.2020', 'Mission · Exact'],
        ['.*', 'Spacecraft · Any'], ['(a|b)', 'Bundle / volume · Custom regex'], ['/browse/', 'Literal text'],
        ['(xml|lbl)', 'Alternation'], ['[0-9]', 'Character class'], ['{3}', 'Quantifier'],
        ['.*', 'Wildcard'], ['[.]', 'Literal dot'],
    ])
    expect(sections.find(({ label }) => label === 'Spacecraft · Any').description).toContain('cross URI separators')
})

test('handles omitted bundles and full regex without changing characters', () => {
    const remainder = String.raw`/browse/.*\.xml`
    const withSkip = [...segments.slice(0, 3), { mode: 'omit' }]
    const skipped = explainRegex({ segments: withSkip, remainder })
    expect(skipped.some(({ label }) => label?.startsWith('Bundle'))).toBe(false)
    expect(textOf(skipped)).toBe(ATLAS_URI_PREFIX + composeRegexSuffix(withSkip, remainder))

    for (const input of [remainder, 'pds4:mars_2020:perseverance:/bundle' + remainder, String.raw`pds4\:mars_2020\:perseverance\:\/bundle` + remainder]) {
        const full = explainRegex({ segments: null, remainder: input })
        expect(textOf(full)).toBe(ATLAS_URI_PREFIX + input)
        expect(full).toContainEqual(expect.objectContaining({ text: '\\.', label: 'Escape' }))
    }
    expect(explainRegex({ segments: null, remainder: '' })).toHaveLength(1)
})

test('understands nested groups, character ranges and bounded repeats without claiming a partial parse', () => {
    const remainder = '(a(b|c))?[^0-9]x{2,4}y{2,}z+'
    const sections = explainRegex({ segments: null, remainder })
    expect(textOf(sections)).toBe(ATLAS_URI_PREFIX + remainder)
    expect(sections.map(({ label }) => label)).toEqual([
        'Fixed prefix', 'Group', 'Quantifier', 'Negated character class', 'Literal text',
        'Quantifier', 'Literal text', 'Quantifier', 'Literal text', 'Quantifier',
    ])
})

test('falls back on ambiguous, invalid or unsupported Lucene syntax', () => {
    for (const remainder of ['a|b', '(a|)', '(a', '[a-', '[z-a]', 'a{4,2}', 'a++', '.*?', 'a{', 'abc\\', '\\d+', '~(pds3:.*)', 'abc&def', '<12-34>', '"literal"']) {
        const sections = explainRegex({ segments: null, remainder })
        expect(textOf(sections)).toBe(ATLAS_URI_PREFIX + remainder)
        expect(sections.slice(1)).toEqual([expect.objectContaining({ text: remainder, label: 'Custom regex' })])
    }
})
