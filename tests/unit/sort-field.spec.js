import { test, expect } from '@playwright/test'

import { getSortField, buildSearchSortSpec } from '../../src/core/sortFields'

const mapping = {
    mappings: {
        properties: {
            archive: { properties: { name: { type: 'keyword' } } },
            gather: {
                properties: {
                    pds_archive: {
                        properties: {
                            file_name: { type: 'text' },
                            product_id: { type: 'text' },
                        },
                    },
                    time: { properties: { start_time: { type: 'date' } } },
                },
            },
            pds3_label: {
                properties: {
                    FILTER_NAME: {
                        type: 'text',
                        fields: { keyword: { type: 'keyword', ignore_above: 256 } },
                    },
                    DATA_NOTE: { type: 'text', fielddata: true },
                },
            },
        },
    },
}

test.describe('getSortField', () => {
    test('keeps non-text fields as-is', () => {
        expect(getSortField(mapping, 'gather.time.start_time')).toBe('gather.time.start_time')
        expect(getSortField(mapping, 'archive.name')).toBe('archive.name')
    })

    test('sorts text fields on their keyword sub-field', () => {
        expect(getSortField(mapping, 'pds3_label.FILTER_NAME')).toBe(
            'pds3_label.FILTER_NAME.keyword'
        )
    })

    test('keeps text fields with fielddata enabled', () => {
        expect(getSortField(mapping, 'pds3_label.DATA_NOTE')).toBe('pds3_label.DATA_NOTE')
    })

    test('uses the keyword fallback for text-only file_name', () => {
        expect(getSortField(mapping, 'gather.pds_archive.file_name')).toBe('archive.name')
    })

    test('returns null for text-only fields without a fallback', () => {
        expect(getSortField(mapping, 'gather.pds_archive.product_id')).toBeNull()
    })

    test('passes through unmapped fields and unloaded mappings', () => {
        expect(getSortField(mapping, 'pds3_label.NOT_MAPPED')).toBe('pds3_label.NOT_MAPPED')
        expect(getSortField(false, 'gather.pds_archive.file_name')).toBe(
            'gather.pds_archive.file_name'
        )
        expect(getSortField(mapping, null)).toBeNull()
    })
})

const sortFields = {
    noveltyField: 'gather.machine_learning.novelty.score',
    startTimeField: 'gather.time.start_time',
    uriField: 'uri',
    releaseIdField: 'release_id_num',
}

test.describe('buildSearchSortSpec', () => {
    test('adds start_time secondary sort when sorting by novelty', () => {
        const spec = buildSearchSortSpec(
            mapping,
            {
                field: sortFields.noveltyField,
                defaultField: sortFields.noveltyField,
                direction: 'desc',
            },
            sortFields
        )
        expect(Object.keys(spec)).toEqual([
            sortFields.noveltyField,
            sortFields.startTimeField,
            'uri',
            'release_id_num',
        ])
        expect(spec[sortFields.noveltyField]).toEqual({
            order: 'desc',
            missing: '_last',
            unmapped_type: 'keyword',
        })
        expect(spec[sortFields.startTimeField]).toEqual({
            order: 'desc',
            missing: '_last',
            unmapped_type: 'date',
        })
    })

    test('matches ascending direction on start_time fallback', () => {
        const spec = buildSearchSortSpec(
            mapping,
            {
                field: sortFields.noveltyField,
                defaultField: sortFields.noveltyField,
                direction: 'asc',
            },
            sortFields
        )
        expect(spec[sortFields.startTimeField].order).toBe('asc')
    })

    test('does not add start_time secondary sort for other fields', () => {
        const spec = buildSearchSortSpec(
            mapping,
            {
                field: 'pds3_label.FILTER_NAME',
                defaultField: sortFields.noveltyField,
                direction: 'asc',
            },
            sortFields
        )
        expect(Object.keys(spec)).toEqual(['pds3_label.FILTER_NAME.keyword', 'uri', 'release_id_num'])
    })

    test('adds start_time fallback when an unsortable field falls back to novelty default', () => {
        const spec = buildSearchSortSpec(
            mapping,
            {
                field: 'gather.pds_archive.product_id',
                defaultField: sortFields.noveltyField,
                direction: 'desc',
            },
            sortFields
        )
        expect(Object.keys(spec)).toEqual([
            sortFields.noveltyField,
            sortFields.startTimeField,
            'uri',
            'release_id_num',
        ])
    })

    test('does not overwrite primary sort on uri or release_id_num with fixed tie-breakers', () => {
        const uriSpec = buildSearchSortSpec(
            mapping,
            { field: 'uri', defaultField: sortFields.noveltyField, direction: 'desc' },
            sortFields
        )
        expect(uriSpec.uri).toEqual({
            order: 'desc',
            missing: '_last',
            unmapped_type: 'keyword',
        })
        expect(uriSpec.release_id_num).toBe('desc')

        const releaseSpec = buildSearchSortSpec(
            mapping,
            { field: 'release_id_num', defaultField: sortFields.noveltyField, direction: 'asc' },
            sortFields
        )
        expect(releaseSpec.release_id_num).toEqual({
            order: 'asc',
            missing: '_last',
            unmapped_type: 'keyword',
        })
        expect(releaseSpec.uri).toBe('asc')
    })
})
