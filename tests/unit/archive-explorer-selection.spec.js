import { test, expect } from '@playwright/test'

import {
    EMPTY_SELECTION,
    setSelectionAnchor,
    toggleSelectionItem,
    selectSelectionRange,
    toggleSelectAllVisible,
    pruneSelectionForColumns,
    getColumnSelectionStats,
} from '../../src/pages/FileExplorer/selection'

const makeItems = (prefix, count, type = 'file') =>
    Array.from({ length: count }, (_, i) => ({
        uri: `atlas:pds4:m20:${prefix}:item_${i}`,
        type,
        name: `item_${i}`,
        size: type === 'file' ? 1024 * (i + 1) : 0,
    }))

test.describe('Archive Explorer selection state', () => {
    test('toggles individual items and clears columnId when last item is unchecked', () => {
        const items = makeItems('dir', 3)
        let state = toggleSelectionItem(EMPTY_SELECTION, 2, items[0])
        expect(state.columnId).toBe(2)
        expect(Object.keys(state.items)).toEqual([items[0].uri])
        expect(state.anchor).toEqual({ columnId: 2, uri: items[0].uri })

        state = toggleSelectionItem(state, 2, items[1])
        expect(Object.keys(state.items)).toEqual([items[0].uri, items[1].uri])

        state = toggleSelectionItem(state, 2, items[0])
        state = toggleSelectionItem(state, 2, items[1])
        expect(state.columnId).toBe(null)
        expect(Object.keys(state.items)).toEqual([])
    })

    test('enforces single-column selection by clearing previous column on switch', () => {
        const bundleItems = makeItems('bundles', 3, 'directory')
        const dirItems = makeItems('dir', 4, 'file')

        let state = toggleSelectionItem(EMPTY_SELECTION, 2, dirItems[0])
        state = toggleSelectionItem(state, 2, dirItems[1])
        expect(state.columnId).toBe(2)
        expect(Object.keys(state.items)).toHaveLength(2)

        state = toggleSelectionItem(state, 1, bundleItems[0])
        expect(state.columnId).toBe(1)
        expect(Object.keys(state.items)).toEqual([bundleItems[0].uri])
    })

    test('selects contiguous ranges via Shift-click forward and backward from anchor', () => {
        const items = makeItems('dir', 6)
        let state = setSelectionAnchor(EMPTY_SELECTION, 2, items[1].uri)

        state = selectSelectionRange(state, 2, items, 4)
        expect(state.columnId).toBe(2)
        expect(Object.keys(state.items)).toEqual([
            items[1].uri,
            items[2].uri,
            items[3].uri,
            items[4].uri,
        ])

        // Shift-click backwards from the same anchor
        state = selectSelectionRange(state, 2, items, 0)
        expect(Object.keys(state.items)).toContain(items[0].uri)
        expect(Object.keys(state.items)).toContain(items[1].uri)
    })

    test('respects filtered visible items for Shift-click and Select All', () => {
        const allItems = makeItems('dir', 5)
        const filtered = [allItems[0], allItems[2], allItems[4]]

        let state = toggleSelectionItem(EMPTY_SELECTION, 2, filtered[0])
        state = selectSelectionRange(state, 2, filtered, 2)
        expect(Object.keys(state.items)).toEqual([allItems[0].uri, allItems[2].uri, allItems[4].uri])
        expect(state.items[allItems[1].uri]).toBeUndefined()

        const stats = getColumnSelectionStats(state, 2, filtered)
        expect(stats).toEqual({
            selectedCount: 3,
            visibleSelectedCount: 3,
            allVisibleSelected: true,
            someVisibleSelected: false,
        })

        // Toggling Select All when all visible are selected deselects them
        state = toggleSelectAllVisible(state, 2, filtered)
        expect(state.columnId).toBe(null)
        expect(Object.keys(state.items)).toEqual([])
    })

    test('computes indeterminate state and prunes when columns shrink', () => {
        const items = makeItems('dir', 4)
        let state = toggleSelectionItem(EMPTY_SELECTION, 2, items[1])

        expect(getColumnSelectionStats(state, 2, items)).toEqual({
            selectedCount: 1,
            visibleSelectedCount: 1,
            allVisibleSelected: false,
            someVisibleSelected: true,
        })
        expect(getColumnSelectionStats(state, 1, items)).toEqual({
            selectedCount: 0,
            visibleSelectedCount: 0,
            allVisibleSelected: false,
            someVisibleSelected: false,
        })

        state = pruneSelectionForColumns(state, 2)
        expect(state).toEqual(EMPTY_SELECTION)
    })
})
