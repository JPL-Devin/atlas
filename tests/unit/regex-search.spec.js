import { expect, test } from '@playwright/test'
import axios from 'axios'
import {
    atlasRegexPattern, composeRegexSuffix, parseRegexDraft, readRegexSearch, regexSearchPath,
    scopedRegexSearchPath, validateRegexDraft,
} from '../../src/core/regexSearch'
import { queryAtlasRegex } from '../../src/core/redux/actions/actions'

const pattern = String.raw`ATLAS\:pds4\:nsyt\:insight_lander\:\/insight_cameras\/browse`
const emptyResult = { timed_out: false, _shards: { failed: 0 }, hits: { total: { value: 0, relation: 'eq' } } }

test.beforeEach(() => { global.window = {} })
test.afterEach(() => { delete global.window })

async function searchWithResponse(status, data) {
    const originalAdapter = axios.defaults.adapter
    axios.defaults.adapter = async () => ({ status, data })
    try {
        return await queryAtlasRegex(pattern, 0)()
    } finally {
        axios.defaults.adapter = originalAdapter
    }
}

test('Regex search accepts a filtered zero-hit response without hits.hits', async () => {
    await expect(searchWithResponse(200, emptyResult)).resolves.toMatchObject({ hits: [], total: 0 })
})

test('Regex links round-trip editable suffixes and normalize legacy Atlas prefixes', () => {
    const suffix = String.raw`pds4\:nsyt\:insight_lander\:\/insight_cameras\/browse`
    for (const fullPattern of [suffix, 'atlas:' + suffix, 'ATLAS\\:' + suffix, 'atlas:ATLAS:' + suffix]) {
        const url = new URL(regexSearchPath({ pattern: fullPattern, fromCart: true }), 'https://example.com')
        expect(url.searchParams.get('pattern')).toBe('atlas:' + suffix)
        expect(readRegexSearch(url.search)).toMatchObject({ pattern: suffix, fromCart: true })
    }
    const legacyUrl = new URLSearchParams({ pattern })
    expect(readRegexSearch(legacyUrl.toString()).pattern).toBe(suffix)
    expect(atlasRegexPattern('ATLAS:')).toBe('')
    const scope = 'atlas:pds4:mission:spacecraft:/bundle'
    const scoped = new URL(scopedRegexSearchPath(scope), 'https://example.com')
    expect(scoped.searchParams.get('pattern')).toBe(scope + '.*')
    expect(readRegexSearch(scoped.search)).toMatchObject({
        segments: [
            { mode: 'exact', value: 'pds4' }, { mode: 'exact', value: 'mission' },
            { mode: 'exact', value: 'spacecraft' }, { mode: 'exact', value: 'bundle' },
        ],
        remainder: '.*',
    })
})

test('Atlas URI fields escape literals, group custom segments and round-trip through URL state', () => {
    const segments = [
        { mode: 'exact', value: 'pds4' }, { mode: 'exact', value: 'mars.2020' },
        { mode: 'custom', value: 'perseverance|curiosity' }, { mode: 'any' },
    ]
    const remainder = '/browse/.*[.]xml'
    const pattern = composeRegexSuffix(segments, remainder)
    expect(pattern).toBe(String.raw`pds4:mars\.2020:(perseverance|curiosity):/.*/browse/.*[.]xml`)
    expect(validateRegexDraft(segments, remainder)).toBe('')
    const url = new URL(regexSearchPath({ pattern, segments, remainder }), 'https://example.com')
    expect(Object.fromEntries(url.searchParams)).toEqual({
        pattern: 'atlas:' + pattern, case: '0', dirs: '0', page: '1',
    })
    expect(readRegexSearch(url.search)).toMatchObject({ pattern, segments, remainder })
    expect(validateRegexDraft(segments, '/first|/second')).toMatch(/Group path alternatives/)
    expect(validateRegexDraft(segments, '*')).toMatch(/before repeating/)
    expect(validateRegexDraft(segments.with(2, { mode: 'custom', value: '(curiosity' }), remainder)).toMatch(/Close the group/)
    expect(validateRegexDraft(segments.with(2, { mode: 'custom', value: 'foo/bar' }), remainder)).toMatch(/URI separators/)
})

test('Regex links prefer complete valid cell params and fall back to older link formats', () => {
    const segments = [
        { mode: 'exact', value: 'pds4' }, { mode: 'any' },
        { mode: 'custom', value: 'persev.*' }, { mode: 'omit' },
    ]
    const remainder = '/browse/.*[.]xml'
    const pattern = composeRegexSuffix(segments, remainder)
    const legacy = { segments: JSON.stringify(segments), remainder }
    const cells = { std: 'pds4', mission: '*', sc: '~persev.*', bundle: '-', path: '' }
    const read = params => readRegexSearch(new URLSearchParams(params))
    expect(read({ ...legacy, ...cells, pattern: 'atlas:other' })).toMatchObject({
        segments, remainder: '', pattern: composeRegexSuffix(segments, ''),
    })
    for (const invalid of [{ std: '-' }, { sc: '~(' }, { mission: '' }, { path: '[' }]) {
        expect(read({ ...legacy, ...cells, ...invalid })).toMatchObject({ segments, remainder, pattern })
    }
    const fallback = { ...cells, pattern: 'atlas:other' }
    delete fallback.path
    expect(read({ ...legacy, ...fallback })).toMatchObject({ segments, remainder, pattern })
    expect(read(fallback)).toMatchObject({ segments: null, remainder: 'other', pattern: 'other' })
})

test('legacy URI patterns are parsed only where safe; full expressions are preserved', () => {
    expect(parseRegexDraft(String.raw`ATLAS\:pds4\:mars\.2020\:perseverance\:\/bundle\[test\]\/browse.*`)).toEqual({
        segments: [
            { mode: 'exact', value: 'pds4' }, { mode: 'exact', value: 'mars.2020' },
            { mode: 'exact', value: 'perseverance' }, { mode: 'exact', value: 'bundle[test]' },
        ],
        remainder: '/browse.*',
    })
    expect(parseRegexDraft('atlas:pds4:msl:curiosity:/')).toMatchObject({ segments: [
        { mode: 'exact', value: 'pds4' }, { mode: 'exact', value: 'msl' },
        { mode: 'exact', value: 'curiosity' }, { mode: 'omit' },
    ], remainder: '' })
    for (const pattern of ['.*example.*', '(pds3:.*|pds4:.*)', 'pds4:msl:curiosity:/bundle/a|other', 'pds4:a|b:curiosity:/x']) {
        expect(parseRegexDraft('atlas:' + pattern)).toEqual({ segments: null, remainder: pattern })
    }
})

test('composed patterns with Any, custom and skipped fields split back into the same fields', () => {
    const exact = value => ({ mode: 'exact', value })
    for (const draft of [
        { segments: [exact('pds4'), { mode: 'any' }, { mode: 'custom', value: 'perseverance|curiosity' }, { mode: 'any' }],
            remainder: '/browse/.*[.]xml' },
        { segments: [exact('pds4'), exact('msl'), exact('curiosity'), exact('bundle')], remainder: '.*' },
        { segments: [exact('pds4'), exact('msl'), exact('curiosity'), { mode: 'omit' }], remainder: 'bundle[.]xml' },
    ]) {
        expect(parseRegexDraft(composeRegexSuffix(draft.segments, draft.remainder))).toEqual(draft)
    }
    expect(parseRegexDraft('atlas:pds4:.*:.*:/m2020_edlcam_raw.*')).toEqual({
        segments: [exact('pds4'), { mode: 'any' }, { mode: 'any' }, exact('m2020_edlcam_raw')], remainder: '.*',
    })
    expect(atlasRegexPattern('atlas.*example.*')).toBe('atlas:.*example.*')
})

test('collapses adjacent Any fields and a leading path wildcard without losing the URL draft', () => {
    const defaults = readRegexSearch('')
    const any = { mode: 'any' }
    const exact = value => ({ mode: 'exact', value })
    const pds4 = exact('pds4')
    expect(defaults).toMatchObject({ pattern: '.*', remainder: '.*', segments: [any, any, any, any] })
    expect(readRegexSearch('?pattern=').pattern).toBe('')
    for (const [segments, remainder, suffix, uncollapsed] of [
        [[any, any, any, any], '.*', '.*', '.*:.*:.*:/.*.*'],
        [[pds4, any, any, any], '/browse/.*', 'pds4:.*/browse/.*', 'pds4:.*:.*:/.*/browse/.*'],
        [[pds4, any, exact('perseverance'), any], '.*', 'pds4:.*:perseverance:/.*', 'pds4:.*:perseverance:/.*.*'],
        [[pds4, any, any, { mode: 'omit' }], '/browse/.*', 'pds4:.*://browse/.*', 'pds4:.*:.*://browse/.*'],
        [[pds4, any, any, { mode: 'custom', value: '.*' }], '.*', 'pds4:.*:/(.*).*', 'pds4:.*:.*:/(.*).*'],
        [[pds4, any, any, any], String.raw`\.*/browse/.*`, String.raw`pds4:.*\.*/browse/.*`,
            String.raw`pds4:.*:.*:/.*\.*/browse/.*`],
    ]) {
        expect(composeRegexSuffix(segments, remainder)).toBe(suffix)
        const url = new URL(regexSearchPath({ segments, remainder, pattern: suffix }), 'https://example.com')
        expect(url.searchParams.get('pattern')).toBe('atlas:' + uncollapsed)
        expect(readRegexSearch(url.search)).toMatchObject({ segments, remainder, pattern: suffix })
    }
    const legacy = '.*:.*:.*:/(a.*)'
    expect(parseRegexDraft(legacy)).toEqual({ segments: [any, any, any, { mode: 'custom', value: 'a.*' }], remainder: '' })
    expect(readRegexSearch('?pattern=' + encodeURIComponent(legacy)).pattern).toBe('.*:/(a.*)')
})

test('Regex search accepts a filtered page with no rows even with indexed matches', async () => {
    const page = { ...emptyResult, hits: { total: { value: 12, relation: 'eq' } } }
    await expect(searchWithResponse(200, page)).resolves.toMatchObject({ hits: [], total: 12 })
})

test('Regex search rejects failed responses and partial results even with a valid total', async () => {
    await expect(searchWithResponse(500, emptyResult)).rejects.toMatchObject({ timedOut: false })
    await expect(searchWithResponse(200, { ...emptyResult, timed_out: true })).rejects.toMatchObject({ timedOut: true })
    await expect(searchWithResponse(200, { ...emptyResult, _shards: { failed: 1 } })).rejects.toMatchObject({ timedOut: false })
    await expect(searchWithResponse(200, { ...emptyResult, error: { type: 'search_phase_execution_exception' } })).rejects.toMatchObject({ timedOut: false })
})
