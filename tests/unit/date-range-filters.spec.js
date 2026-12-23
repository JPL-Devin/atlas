import { test, expect } from '@playwright/test'
import { fromJS } from 'immutable'
import { buildSearchQuery, extractDateRangeBounds } from '../../src/core/redux/actions/actions'

const state = fromJS({ filterType: 'basic' })
const dateRange = (field, facetState = {}, nestedPath = false) => ({
    facets: [
        {
            field,
            state: facetState,
            type: 'date_range',
            field_format: 'ISO',
            component: 'date_range',
            nestedPath,
        },
    ],
})

test('date_range buildSearchQuery emits exact min/max metric aggregations instead of date_histogram', () => {
    const filters = {
        'gather.time.start_time': dateRange('gather.time.start_time'),
    }
    const { aggs } = buildSearchQuery(state, filters)
    expect(aggs['gather.time.start_time']).toEqual({
        filter: { match_all: {} },
        aggs: {
            min: { min: { field: 'gather.time.start_time' } },
            max: { max: { field: 'gather.time.start_time' } },
        },
    })
})

test('date_range buildSearchQuery supports nested date fields with min/max metric aggregations', () => {
    const filters = {
        'items.captured_at': dateRange('items.captured_at', {}, 'items'),
    }
    const { aggs } = buildSearchQuery(state, filters)
    expect(aggs['items.captured_at']).toEqual({
        nested: { path: 'items' },
        aggs: {
            min: { min: { field: 'items.captured_at' } },
            max: { max: { field: 'items.captured_at' } },
        },
    })
})

test('extractDateRangeBounds parses valid min/max bounds and returns null when empty or malformed', () => {
    expect(
        extractDateRangeBounds({
            doc_count: 42,
            min: { value: 1775088060000, value_as_string: '2026-04-02T00:01:00.000Z' },
            max: { value: 1775174280000, value_as_string: '2026-04-02T23:58:00.000Z' },
        })
    ).toEqual({
        min: 1775088060000,
        max: 1775174280000,
    })

    // Single matching timestamp
    expect(
        extractDateRangeBounds({
            doc_count: 1,
            min: { value: 1775088060000 },
            max: { value: 1775088060000 },
        })
    ).toEqual({
        min: 1775088060000,
        max: 1775088060000,
    })

    // Zero matching documents
    expect(
        extractDateRangeBounds({
            doc_count: 0,
            min: { value: null },
            max: { value: null },
        })
    ).toBeNull()

    expect(extractDateRangeBounds(null)).toBeNull()
    expect(extractDateRangeBounds({})).toBeNull()
    expect(extractDateRangeBounds({ min: { value: NaN }, max: { value: 1 } })).toBeNull()
})
