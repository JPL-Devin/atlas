import { addToCart, setSnackBarText } from '../../core/redux/actions/actions'

export const EMPTY_SELECTION = {
    columnId: null,
    items: {},
    anchor: null,
}

export function setSelectionAnchor(state, columnId, uri) {
    if (columnId == null || !uri) {
        return state
    }
    if (state.anchor && state.anchor.columnId === columnId && state.anchor.uri === uri) {
        return state
    }
    return {
        ...state,
        anchor: { columnId, uri },
    }
}

export function toggleSelectionItem(state, columnId, item) {
    if (columnId == null || !item || !item.uri) {
        return state
    }
    const baseItems = state.columnId === columnId ? { ...state.items } : {}
    if (baseItems[item.uri]) {
        delete baseItems[item.uri]
    } else {
        baseItems[item.uri] = item
    }
    const hasItems = Object.keys(baseItems).length > 0
    return {
        columnId: hasItems ? columnId : null,
        items: baseItems,
        anchor: { columnId, uri: item.uri },
    }
}

export function selectSelectionRange(state, columnId, visibleItems, targetIndex) {
    if (
        columnId == null ||
        !Array.isArray(visibleItems) ||
        targetIndex < 0 ||
        targetIndex >= visibleItems.length
    ) {
        return state
    }

    const targetItem = visibleItems[targetIndex]
    if (!targetItem || !targetItem.uri) {
        return state
    }

    let anchorIndex = -1
    if (state.anchor && state.anchor.columnId === columnId && state.anchor.uri) {
        anchorIndex = visibleItems.findIndex((it) => it.uri === state.anchor.uri)
    }

    const baseItems = state.columnId === columnId ? { ...state.items } : {}

    if (anchorIndex === -1) {
        baseItems[targetItem.uri] = targetItem
        return {
            columnId,
            items: baseItems,
            anchor: { columnId, uri: targetItem.uri },
        }
    }

    const start = Math.min(anchorIndex, targetIndex)
    const end = Math.max(anchorIndex, targetIndex)
    for (let i = start; i <= end; i++) {
        const it = visibleItems[i]
        if (it && it.uri) {
            baseItems[it.uri] = it
        }
    }

    return {
        columnId,
        items: baseItems,
        anchor: state.anchor,
    }
}

export function toggleSelectAllVisible(state, columnId, visibleItems) {
    if (columnId == null || !Array.isArray(visibleItems) || visibleItems.length === 0) {
        return state
    }

    const validItems = visibleItems.filter((it) => it && it.uri)
    if (validItems.length === 0) {
        return state
    }

    const isSameCol = state.columnId === columnId
    const allSelected = isSameCol && validItems.every((it) => Boolean(state.items[it.uri]))

    if (allSelected) {
        const nextItems = { ...state.items }
        validItems.forEach((it) => {
            delete nextItems[it.uri]
        })
        const hasRemaining = Object.keys(nextItems).length > 0
        return {
            columnId: hasRemaining ? columnId : null,
            items: nextItems,
            anchor: state.anchor,
        }
    }

    const nextItems = isSameCol ? { ...state.items } : {}
    validItems.forEach((it) => {
        nextItems[it.uri] = it
    })

    return {
        columnId,
        items: nextItems,
        anchor: { columnId, uri: validItems[0].uri },
    }
}

export function pruneSelectionForColumns(state, columnsLength) {
    const nextAnchor =
        state.anchor && state.anchor.columnId >= columnsLength ? null : state.anchor
    if (state.columnId != null && state.columnId >= columnsLength) {
        return {
            columnId: null,
            items: {},
            anchor: nextAnchor,
        }
    }
    if (nextAnchor !== state.anchor) {
        return {
            ...state,
            anchor: nextAnchor,
        }
    }
    return state
}

export function getColumnSelectionStats(state, columnId, visibleItems) {
    const isSameCol = state.columnId === columnId
    const selectedCount = isSameCol ? Object.keys(state.items).length : 0
    if (!Array.isArray(visibleItems) || visibleItems.length === 0) {
        return {
            selectedCount,
            visibleSelectedCount: 0,
            allVisibleSelected: false,
            someVisibleSelected: false,
        }
    }

    let visibleSelectedCount = 0
    if (isSameCol) {
        for (let i = 0; i < visibleItems.length; i++) {
            const it = visibleItems[i]
            if (it && it.uri && state.items[it.uri]) {
                visibleSelectedCount++
            }
        }
    }

    return {
        selectedCount,
        visibleSelectedCount,
        allVisibleSelected: visibleSelectedCount > 0 && visibleSelectedCount === visibleItems.length,
        someVisibleSelected: visibleSelectedCount > 0 && visibleSelectedCount < visibleItems.length,
    }
}

export async function addSelectedItemsToCart(dispatch, selectedItems, standard) {
    if (!Array.isArray(selectedItems) || selectedItems.length === 0) {
        return 0
    }

    for (const entry of selectedItems) {
        if (!entry || !entry.uri) {
            continue
        }
        const copyFields = entry.hybridCopyFields?.[standard]
        const uri = copyFields?.uri || entry.hybridUris?.[standard] || entry.uri
        if (entry.type === 'directory') {
            const related =
                uri === entry.uri || !entry.related
                    ? entry.related || { src: { uri } }
                    : {
                          ...entry.related,
                          src: { ...(entry.related.src || {}), uri },
                      }
            await dispatch(
                addToCart('directory', {
                    uri,
                    related,
                    release_id: copyFields ? copyFields.release_id : entry.release_id,
                    size: copyFields ? copyFields.size || 0 : entry.size || 0,
                })
            )
        } else {
            const related =
                uri === entry.uri || !entry.related
                    ? entry.related
                    : {
                          ...entry.related,
                          src: { ...(entry.related.src || {}), uri },
                      }
            dispatch(
                addToCart('file', {
                    uri,
                    related,
                    release_id: copyFields ? copyFields.release_id : entry.release_id,
                    size: copyFields ? copyFields.size : entry.size,
                })
            )
        }
    }

    dispatch(
        setSnackBarText(
            `Added ${selectedItems.length} item${selectedItems.length === 1 ? '' : 's'} to Cart!`,
            'success'
        )
    )
    return selectedItems.length
}
