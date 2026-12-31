import { test, expect } from '@playwright/test'

import {
    MIN_COLUMN_WIDTH,
    MIN_VOLUME_COLUMN_WIDTH,
    computeColumnWidth,
} from '../../src/pages/FileExplorer/Columns/columnWidth'

// Deterministic 10px/char measurer so tests do not depend on OS font metrics
const fixedMeasurer = (text) => (text ? String(text).length * 10 : 0)

test.describe('Archive Explorer column width calculation', () => {
    test('returns minimum width when content is empty or missing', () => {
        expect(computeColumnWidth({ type: 'directory', content: null })).toBe(MIN_COLUMN_WIDTH)
        expect(computeColumnWidth({ type: 'directory', content: [] })).toBe(MIN_COLUMN_WIDTH)
        expect(computeColumnWidth({ type: 'volume', content: [] })).toBe(MIN_VOLUME_COLUMN_WIDTH)
    })

    test('sizes directory column to fit long file names plus file action buttons and chrome', () => {
        const longName = 'ZLF_0003_0667217739_000MXYLN0010052AUT_04096_034085J02.xmlf.xml'
        const width = computeColumnWidth({
            type: 'directory',
            prevActiveKey: 'sol_0003',
            content: [
                {
                    _source: {
                        archive: {
                            name: longName,
                            fs_type: 'file',
                        },
                    },
                },
            ],
            measureText: fixedMeasurer,
        })

        // 63 chars * 10px = 630px text + 174px file row chrome + 22px checkbox = 826px
        expect(width).toBe(630 + 174 + 22)
    })

    test('allocates more chrome for file rows (2 action buttons) than folder rows (1 action button)', () => {
        const name = 'mars2020_long_product_identifier_0001'
        const fileWidth = computeColumnWidth({
            type: 'directory',
            content: [{ _source: { archive: { name, fs_type: 'file' } } }],
            measureText: fixedMeasurer,
        })
        const folderWidth = computeColumnWidth({
            type: 'directory',
            content: [{ _source: { archive: { name, fs_type: 'directory' } } }],
            measureText: fixedMeasurer,
        })

        expect(fileWidth).toBeGreaterThan(folderWidth)
        expect(fileWidth - folderWidth).toBe(48)
    })

    test('accounts for collapsed single-item prevNames paths in both header and row', () => {
        const prevNames = [
            { title: 'data_calibrated', name: 'sol_00001_very_long_segment' },
            { title: 'cam_left', name: 'nested_directory_name_segment' },
        ]
        const width = computeColumnWidth({
            type: 'directory',
            prevNames,
            content: [{ _source: { archive: { name: 'short', fs_type: 'directory' } } }],
            measureText: fixedMeasurer,
        })

        const joinedName = 'sol_00001_very_long_segment/nested_directory_name_segment'
        expect(width).toBe(joinedName.length * 10 + 126 + 22)
    })

    test('accounts for directory header length when header is wider than rows', () => {
        const header = 'very_long_directory_header_name_that_exceeds_children'
        const width = computeColumnWidth({
            type: 'directory',
            prevActiveKey: header,
            content: [{ _source: { archive: { name: 'a.xml', fs_type: 'file' } } }],
            measureText: fixedMeasurer,
        })

        expect(width).toBe(header.length * 10 + 132)
    })

    test('sizes filter columns using short display names and doc counts', () => {
        const width = computeColumnWidth({
            type: 'filter',
            displayName: 'Missions',
            content: [
                { key: 'very_long_unmapped_mission_name_identifier', doc_count: 1250000 },
            ],
            measureText: fixedMeasurer,
        })

        // text (42 * 10) + docCount ("1.3M" = 4 * 10) + 92 chrome = 552
        expect(width).toBeGreaterThanOrEqual(42 * 10 + 30 + 92)
    })

    test('sizes volume columns using filename of key and volume chrome', () => {
        const bundleKey = 'urn:nasa:pds:mars2020_mastcamz_ops_calibrated_bundle'
        const width = computeColumnWidth({
            type: 'volume',
            content: [{ key: bundleKey, type: 'bundle' }],
            measureText: fixedMeasurer,
        })

        expect(width).toBe(bundleKey.length * 10 + 132 + 22)
    })

    test('widens column when additional longer items are appended (infinite scroll)', () => {
        const page1 = [{ _source: { archive: { name: 'short_01.xml', fs_type: 'file' } } }]
        const page2 = [
            ...page1,
            {
                _source: {
                    archive: {
                        name: 'ZLF_0003_0667217739_000MXYLN0010052AUT_04096_034085J02.xmlf.xml',
                        fs_type: 'file',
                    },
                },
            },
        ]

        const width1 = computeColumnWidth({
            type: 'directory',
            content: page1,
            measureText: fixedMeasurer,
        })
        const width2 = computeColumnWidth({
            type: 'directory',
            content: page2,
            measureText: fixedMeasurer,
        })

        expect(width2).toBeGreaterThan(width1)
    })

    test('handles large lists (>500 items) including shorter wide-letter files vs long narrow folders', () => {
        const items = Array.from({ length: 600 }, (_, i) => ({
            _source: { archive: { name: `file_${i}.img`, fs_type: 'file' } },
        }))
        // 60 narrow characters (folder: 1 action button = 126px chrome + 22px checkbox)
        const longNarrowFolder = 'i'.repeat(60)
        // 25 wide uppercase characters (file: 2 action buttons = 174px chrome + 22px checkbox)
        const shorterWideFile = 'W'.repeat(25)
        items.push({ _source: { archive: { name: longNarrowFolder, fs_type: 'directory' } } })
        items.push({ _source: { archive: { name: shorterWideFile, fs_type: 'file' } } })

        const proportionalMeasurer = (text) =>
            Array.from(String(text || '')).reduce((sum, ch) => sum + (ch === 'W' ? 14 : 4), 0)

        const width = computeColumnWidth({
            type: 'directory',
            content: items,
            measureText: proportionalMeasurer,
        })

        // shorterWideFile: 25 * 14 + 174 + 22 = 546px > longNarrowFolder: 60 * 4 + 126 + 22 = 388px
        expect(width).toBe(25 * 14 + 174 + 22)
    })
})
