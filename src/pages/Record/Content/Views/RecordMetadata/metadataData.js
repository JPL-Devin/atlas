import { isObject } from '../../../../../core/utils'
import { withoutLabelBranches } from '../ProductLabel/labelData'

export const sortMetadata = (value) => {
    if (Array.isArray(value)) {
        return value.map(sortMetadata)
    }
    if (!isObject(value)) {
        return value
    }
    return Object.keys(value)
        .sort()
        .reduce((acc, key) => {
            acc[key] = sortMetadata(value[key])
            return acc
        }, {})
}

// All indexed record fields except the raw PDS/Raws label branches, recursively key-sorted.
export const getRecordMetadata = (recordData) => sortMetadata(withoutLabelBranches(recordData))

// Plain objects and arrays of objects expand as tree groups; scalar and coordinate arrays stay leaves.
export const isBranchNode = (value) =>
    isObject(value) || (Array.isArray(value) && value.some((item) => isObject(item)))

export const formatLeafValue = (value) => {
    if (Array.isArray(value)) {
        return value.some((item) => Array.isArray(item))
            ? JSON.stringify(value)
            : value.join(', ')
    }
    return String(value)
}

export const nodeMatchesFilter = (key, value, filterString, forceShown = false) => {
    const query = (filterString || '').toLowerCase()
    if (forceShown || query.length === 0) {
        return { shown: true, fromNesting: false }
    }

    if (String(key).toLowerCase().includes(query)) {
        return { shown: true, fromNesting: false }
    }

    if (!isBranchNode(value)) {
        return {
            shown: formatLeafValue(value).toLowerCase().includes(query),
            fromNesting: false,
        }
    }

    const keys = Object.keys(value)
    for (let i = 0; i < keys.length; i++) {
        const childKey = keys[i]
        if (nodeMatchesFilter(childKey, value[childKey], query).shown) {
            return { shown: true, fromNesting: true }
        }
    }

    return { shown: false, fromNesting: false }
}

export const makeNodeItemId = (parentPath, key) =>
    parentPath ? `${parentPath}/${encodeURIComponent(key)}` : encodeURIComponent(key)

export const getMatchingBranchIds = (data, filterString = '') => {
    const branchIds = []
    const traverse = (node, parentPath = '', forceShown = false) => {
        const keys = Object.keys(node)
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i]
            const value = node[key]
            const match = nodeMatchesFilter(key, value, filterString, forceShown)
            if (!match.shown || !isBranchNode(value)) {
                continue
            }
            const itemId = makeNodeItemId(parentPath, key)
            branchIds.push(itemId)
            traverse(value, itemId, match.shown && !match.fromNesting)
        }
    }
    traverse(data)
    return branchIds
}
