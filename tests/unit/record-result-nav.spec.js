import { test, expect } from '@playwright/test'

import {
    RECORD_SOURCES,
    resolveRecordSource,
    getBackLinkConfig,
    computeResultNavState,
    shouldIgnoreArrowKey,
} from '../../src/core/recordResultNav'
import {
    MAX_CACHED_RECORDS,
    clearRecordCache,
    getCachedRecord,
    setCachedRecord,
} from '../../src/core/recordCache'

const makeHit = (index) => ({
    result_key: index,
    _source: {
        uri: `atlas:pds4:m20:navcam:/img_${index}.IMG`,
        gather: {
            pds_archive: {
                uri: `atlas:pds4:m20:navcam:/img_${index}.IMG`,
                file_name: `img_${index}.IMG`,
            },
        },
    },
})

test('resolveRecordSource maps search, archive-explorer, cart, back=page, and direct links', () => {
    expect(
        resolveRecordSource({
            locationState: { recordSource: 'search' },
            searchParams: new URLSearchParams('uri=abc'),
            historyIdx: 1,
        })
    ).toBe(RECORD_SOURCES.SEARCH)

    expect(
        resolveRecordSource({
            locationState: { recordSource: 'archive-explorer' },
            searchParams: new URLSearchParams('uri=abc&back=page'),
            historyIdx: 2,
        })
    ).toBe(RECORD_SOURCES.ARCHIVE_EXPLORER)

    expect(
        resolveRecordSource({
            locationState: { recordSource: 'cart' },
            searchParams: new URLSearchParams('uri=abc'),
            historyIdx: 2,
        })
    ).toBe(RECORD_SOURCES.CART)

    // Fresh tab (historyIdx = 0) with back=page or cart state falls back to direct link
    expect(
        resolveRecordSource({
            locationState: null,
            searchParams: new URLSearchParams('uri=abc&back=page'),
            historyIdx: 0,
        })
    ).toBe(RECORD_SOURCES.DIRECT)

    expect(
        resolveRecordSource({
            locationState: { recordSource: 'cart' },
            searchParams: new URLSearchParams('uri=abc'),
            historyIdx: 0,
        })
    ).toBe(RECORD_SOURCES.DIRECT)

    // Legacy back=page in same tab resolves to archive-explorer
    expect(
        resolveRecordSource({
            locationState: null,
            searchParams: new URLSearchParams('uri=abc&back=page'),
            historyIdx: 1,
        })
    ).toBe(RECORD_SOURCES.ARCHIVE_EXPLORER)
})

test('getBackLinkConfig returns source-specific labels and null for direct links', () => {
    expect(getBackLinkConfig(RECORD_SOURCES.SEARCH)).toEqual({
        label: 'Back to results',
        ariaLabel: 'back to results',
        target: 'search',
    })
    expect(getBackLinkConfig(RECORD_SOURCES.ARCHIVE_EXPLORER)).toEqual({
        label: 'Back to Archive Explorer',
        ariaLabel: 'back to archive explorer',
        target: 'history',
    })
    expect(getBackLinkConfig(RECORD_SOURCES.CART)).toEqual({
        label: 'Back to Cart',
        ariaLabel: 'back to cart',
        target: 'history',
    })
    expect(getBackLinkConfig(RECORD_SOURCES.DIRECT)).toBeNull()
})

test('computeResultNavState handles first, middle, and page-boundary next-page loading', () => {
    const results = [makeHit(0), makeHit(1), makeHit(2)]
    const paging = { activePages: [0], resultsPerPage: 3, total: 10 }

    const first = computeResultNavState({
        source: RECORD_SOURCES.SEARCH,
        uri: results[0]._source.uri,
        results,
        paging,
    })
    expect(first.canPrev).toBe(false)
    expect(first.canNext).toBe(true)
    expect(first.next.uri).toBe(results[1]._source.uri)
    expect(first.globalIndex).toBe(0)
    expect(first.total).toBe(10)

    const middle = computeResultNavState({
        source: RECORD_SOURCES.SEARCH,
        uri: results[1]._source.uri,
        results,
        paging,
    })
    expect(middle.canPrev).toBe(true)
    expect(middle.canNext).toBe(true)
    expect(middle.prev.title).toBe('img_0.IMG')
    expect(middle.next.title).toBe('img_2.IMG')

    const lastLoaded = computeResultNavState({
        source: RECORD_SOURCES.SEARCH,
        uri: results[2]._source.uri,
        results,
        paging,
    })
    expect(lastLoaded.canPrev).toBe(true)
    expect(lastLoaded.canNext).toBe(true)
    expect(lastLoaded.next).toBeNull()
    expect(lastLoaded.needsNextPage).toBe(true)
    expect(lastLoaded.nextPage).toBe(1)

    const loadingNext = computeResultNavState({
        source: RECORD_SOURCES.SEARCH,
        uri: results[2]._source.uri,
        results,
        paging,
        pendingDirection: 'next',
    })
    expect(loadingNext.loadingNext).toBe(true)
    expect(loadingNext.canNext).toBe(false)
    expect(loadingNext.canPrev).toBe(false)
})

test('computeResultNavState supports previous-page boundary when starting on a later page', () => {
    const results = [makeHit(100), makeHit(101)]
    const paging = { activePages: [1], resultsPerPage: 100, total: 250 }

    const state = computeResultNavState({
        source: RECORD_SOURCES.SEARCH,
        uri: results[0]._source.uri,
        results,
        paging,
    })
    expect(state.canPrev).toBe(true)
    expect(state.prev).toBeNull()
    expect(state.needsPrevPage).toBe(true)
    expect(state.prevPage).toBe(0)
})

test('computeResultNavState disables prev/next for non-search sources', () => {
    const results = [makeHit(0), makeHit(1)]
    const paging = { activePages: [0], resultsPerPage: 100, total: 2 }

    for (const source of [
        RECORD_SOURCES.ARCHIVE_EXPLORER,
        RECORD_SOURCES.CART,
        RECORD_SOURCES.DIRECT,
    ]) {
        const state = computeResultNavState({
            source,
            uri: results[0]._source.uri,
            results,
            paging,
        })
        expect(state.canPrev).toBe(false)
        expect(state.canNext).toBe(false)
    }
})

test('shouldIgnoreArrowKey ignores modifier keys and editable targets', () => {
    expect(shouldIgnoreArrowKey({ key: 'ArrowRight', target: { tagName: 'BODY' } })).toBe(false)
    expect(shouldIgnoreArrowKey({ key: 'ArrowRight', altKey: true, target: { tagName: 'BODY' } })).toBe(true)
    expect(shouldIgnoreArrowKey({ key: 'ArrowRight', ctrlKey: true, target: { tagName: 'BODY' } })).toBe(true)
    expect(shouldIgnoreArrowKey({ key: 'ArrowRight', target: { tagName: 'INPUT' } })).toBe(true)
    expect(shouldIgnoreArrowKey({ key: 'ArrowRight', target: { tagName: 'TEXTAREA' } })).toBe(true)
    expect(shouldIgnoreArrowKey({ key: 'ArrowRight', target: { tagName: 'DIV', isContentEditable: true } })).toBe(true)
    expect(
        shouldIgnoreArrowKey({
            key: 'ArrowRight',
            target: {
                tagName: 'BUTTON',
                closest: (sel) => (sel.includes('[role="tab"]') ? {} : null),
            },
        })
    ).toBe(true)
    expect(
        shouldIgnoreArrowKey({
            key: 'ArrowLeft',
            target: {
                tagName: 'LI',
                closest: (sel) => (sel.includes('[role="treeitem"]') ? {} : null),
            },
        })
    ).toBe(true)
})

test('recordCache stores, promotes on read, and evicts least-recently-used records', () => {
    clearRecordCache()
    for (let i = 0; i < MAX_CACHED_RECORDS; i++) {
        setCachedRecord(`uri:${i}`, { uri: `uri:${i}` })
    }
    // Promote uri:0 so uri:1 becomes the oldest entry.
    expect(getCachedRecord('uri:0')).toEqual({ uri: 'uri:0' })
    setCachedRecord('uri:overflow', { uri: 'uri:overflow' })

    expect(getCachedRecord('uri:0')).toEqual({ uri: 'uri:0' })
    expect(getCachedRecord('uri:1')).toBeNull()
    expect(getCachedRecord('uri:overflow')).toEqual({ uri: 'uri:overflow' })
    clearRecordCache()
})
