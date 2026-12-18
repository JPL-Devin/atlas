import { test, expect } from '@playwright/test'

import { getVisibleViewTabs } from '../../src/pages/Record/viewTabs'
import {
    formatLeafValue,
    getMatchingBranchIds,
    getRecordMetadata,
    isBranchNode,
    nodeMatchesFilter,
} from '../../src/pages/Record/Content/Views/RecordMetadata/metadataData'

test.describe('Record Metadata view tab', () => {
    test('is included in visible record view tabs', () => {
        expect(getVisibleViewTabs({})).toEqual(['overview', 'product label', 'record metadata'])
    })
})

test.describe('getRecordMetadata', () => {
    test('excludes pds3_label, pds4_label, and raws_label while keeping all other fields sorted', () => {
        const record = {
            uri: 'atlas:pds4:mars_2020:perseverance:/bundle/file.img',
            pds4_label: { lidvid: 'urn:nasa:pds:x::1.0' },
            pds3_label: { PRODUCT_ID: 'X' },
            raws_label: { camera: 'NAVCAM' },
            release_id: 12,
            gather: {
                time: { start_time: '2025-01-01T00:00:00Z' },
                common: { mission: 'mars_2020', instrument: ['MCZ_RIGHT'] },
            },
            archive: { size: 1234, md5: 'abc' },
        }

        const result = getRecordMetadata(record)
        expect(Object.keys(result)).toEqual(['archive', 'gather', 'release_id', 'uri'])
        expect(Object.keys(result.archive)).toEqual(['md5', 'size'])
        expect(Object.keys(result.gather)).toEqual(['common', 'time'])
        expect(Object.keys(result.gather.common)).toEqual(['instrument', 'mission'])
        expect(result.pds3_label).toBeUndefined()
        expect(result.pds4_label).toBeUndefined()
        expect(result.raws_label).toBeUndefined()
    })

    test('returns empty object when record only contains label branches or is empty', () => {
        expect(getRecordMetadata({})).toEqual({})
        expect(getRecordMetadata({ pds4_label: { a: 1 }, pds3_label: { b: 2 } })).toEqual({})
    })
})

test.describe('Record Metadata tree helpers', () => {
    test('isBranchNode treats plain objects and arrays of objects as branches, scalar arrays as leaves', () => {
        expect(isBranchNode({ mission: 'mro' })).toBe(true)
        expect(isBranchNode([{ class: 'crater', confidence: 0.9 }])).toBe(true)
        expect(isBranchNode(['HIRISE', 'CTX'])).toBe(false)
        expect(isBranchNode([[[-104.7, 36.1]]])).toBe(false)
        expect(isBranchNode('mars')).toBe(false)
        expect(isBranchNode(null)).toBe(false)
    })

    test('formatLeafValue formats primitive arrays, nested arrays, and scalars cleanly', () => {
        expect(formatLeafValue(['MCZ_RIGHT', 'MCAMZ_BOTH'])).toBe('MCZ_RIGHT, MCAMZ_BOTH')
        expect(formatLeafValue([[[-104.7, 36.1]]])).toBe('[[[-104.7,36.1]]]')
        expect(formatLeafValue(null)).toBe('null')
        expect(formatLeafValue(42)).toBe('42')
    })

    test('nodeMatchesFilter matches nested leaf values and hides non-matching branches', () => {
        const gather = {
            common: { mission: 'mars_2020', target: ['mars'] },
            time: { start_time: '2025-01-01T00:00:00Z' },
        }

        expect(nodeMatchesFilter('gather', gather, 'mars_2020')).toEqual({
            shown: true,
            fromNesting: true,
        })
        expect(nodeMatchesFilter('common', gather.common, 'mars_2020')).toEqual({
            shown: true,
            fromNesting: true,
        })
        expect(nodeMatchesFilter('time', gather.time, 'mars_2020')).toEqual({
            shown: false,
            fromNesting: false,
        })
        expect(nodeMatchesFilter('common', gather.common, 'common')).toEqual({
            shown: true,
            fromNesting: false,
        })
    })

    test('getMatchingBranchIds returns path IDs for all branches or only matching branches', () => {
        const metadata = {
            archive: { md5: 'abc123', size: 10 },
            gather: {
                common: { mission: 'mars_2020' },
                time: { start_time: '2025-01-01T00:00:00Z' },
            },
        }

        expect(getMatchingBranchIds(metadata)).toEqual([
            'archive',
            'gather',
            'gather/common',
            'gather/time',
        ])
        expect(getMatchingBranchIds(metadata, 'abc123')).toEqual(['archive'])
        expect(getMatchingBranchIds(metadata, 'mars_2020')).toEqual(['gather', 'gather/common'])
    })
})
