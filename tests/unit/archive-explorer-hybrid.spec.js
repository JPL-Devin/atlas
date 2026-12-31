import { test, expect } from '@playwright/test'

import {
    hybridStandards,
    mergeHybridBuckets,
    normalizeHybridHits,
    swapStandard,
} from '../../src/pages/FileExplorer/hybrid'
import { addSelectedItemsToCart } from '../../src/pages/FileExplorer/selection'

test.describe('Archive Explorer hybrid helpers', () => {
    test('merges exact matching volume and bundle keys and sorts all buckets', () => {
        expect(
            mergeHybridBuckets(
                [
                    { key: 'MSGRMDS_4001', doc_count: 12 },
                    { key: 'MESSDEM_1001', doc_count: 3 },
                ],
                [
                    { key: 'MSGRMDS_4001', doc_count: 5 },
                    { key: 'mess_bundle', doc_count: 8 },
                ]
            )
        ).toEqual([
            { key: 'mess_bundle', doc_count: 8, type: 'bundle' },
            { key: 'MESSDEM_1001', doc_count: 3, type: 'volume' },
            { key: 'MSGRMDS_4001', doc_count: 17, type: 'hybrid' },
        ])
    })

    test('only exact case-sensitive keys are treated as hybrid', () => {
        expect(
            mergeHybridBuckets(
                [{ key: 'MSGRMDS_4001', doc_count: 1 }],
                [{ key: 'msgrmds_4001', doc_count: 2 }]
            )
        ).toEqual([
            { key: 'MSGRMDS_4001', doc_count: 1, type: 'volume' },
            { key: 'msgrmds_4001', doc_count: 2, type: 'bundle' },
        ])
    })

    test('normalizes collapsed hits with PDS4 as the representative copy', () => {
        const pds3 = {
            uri: 'atlas:pds3:mess:messenger:/MSGRMDS_4001/file.IMG',
            archive: { name: 'file.IMG', pds_standard: 'pds3' },
        }
        const pds4 = {
            uri: 'atlas:pds4:mess:messenger:/MSGRMDS_4001/file.IMG',
            archive: { name: 'file.IMG', pds_standard: 'pds4' },
        }
        const [hit] = normalizeHybridHits([
            {
                _source: pds3,
                inner_hits: {
                    copies: { hits: { hits: [{ _source: pds3 }, { _source: pds4 }] } },
                },
            },
        ])

        expect(hit._source.uri).toBe(pds4.uri)
        expect(hit._source.hybridCopies).toEqual({ pds3, pds4 })
        expect(hybridStandards(hit._source)).toEqual(['pds3', 'pds4'])
        expect(hybridStandards({ hybridCopies: { pds3 } })).toEqual(['pds3'])
        expect(hybridStandards({ archive: { name: 'ordinary' } })).toBeNull()
    })

    test('swaps only the Atlas PDS standard prefix', () => {
        expect(swapStandard('atlas:pds4:mess:messenger:/MSGRMDS_4001', 'pds3')).toBe(
            'atlas:pds3:mess:messenger:/MSGRMDS_4001'
        )
        expect(swapStandard('/not-an-atlas-uri', 'pds3')).toBe('/not-an-atlas-uri')
    })

    test('adds the selected standard URI while leaving non-hybrid selections unchanged', async () => {
        const dispatched = []
        const dispatch = (action) => {
            if (typeof action === 'function') {
                return action(dispatch, () => null)
            }
            dispatched.push(action)
            return action
        }

        await addSelectedItemsToCart(
            dispatch,
            [
                {
                    type: 'file',
                    uri: 'atlas:pds4:mess:messenger:/both.IMG',
                    hybridUris: {
                        pds3: 'atlas:pds3:mess:messenger:/both.IMG',
                        pds4: 'atlas:pds4:mess:messenger:/both.IMG',
                    },
                    related: { src: { uri: 'atlas:pds4:mess:messenger:/both.IMG' } },
                },
                { type: 'file', uri: 'atlas:pds4:mess:messenger:/plain.IMG' },
            ],
            'pds3'
        )

        const added = dispatched.filter((action) => action.payload?.item?.uri)
        expect(added.map((action) => action.payload.item.uri)).toEqual([
            'atlas:pds3:mess:messenger:/both.IMG',
            'atlas:pds4:mess:messenger:/plain.IMG',
        ])
        expect(added[0].payload.item.related.src.uri).toBe(
            'atlas:pds3:mess:messenger:/both.IMG'
        )
    })
})
