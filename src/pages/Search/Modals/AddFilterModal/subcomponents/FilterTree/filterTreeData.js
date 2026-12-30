import { isObject } from '../../../../../../core/utils'

const TOP_LEVEL_NON_GATHER_GROUPS = [
    'archive',
    'pds4_label',
    'raws_label',
    'related',
    'groups',
    'facets',
]

// Checks if an element is to be filtered out or not
// Uses recursion to support visibilities where the parent doesn't match but a child does
export const isFilterNodeShown = (key, obj, forceShown, filterString = '') => {
    // fromNesting signifies whether it's only shown because a child is shown
    // it's useful so that we don't assume all children are shown because one is
    let shown = { shown: true, fromNesting: false }

    if (obj.hidden === true) {
        return { shown: false, fromNesting: false }
    }

    // If forcing or not filtering
    // Forcing lets us show ALL children of a matched group
    if (forceShown || filterString == null || filterString.length === 0) {
        return shown
    }
    // check key
    if (key.toLowerCase().includes(filterString)) {
        return shown
    }
    // check display_name
    if (
        obj.display_name &&
        typeof obj.display_name === 'string' &&
        obj.display_name.toLowerCase().includes(filterString)
    ) {
        return shown
    }
    // check display_subname
    if (
        obj.display_subname &&
        typeof obj.display_subname === 'string' &&
        obj.display_subname.toLowerCase().includes(filterString)
    ) {
        return shown
    }
    // check tags
    if (obj.tags && obj.tags.length > 0) {
        for (const tag of obj.tags) {
            if (typeof tag === 'string' && tag.toLowerCase().includes(filterString)) {
                return shown
            }
        }
    }
    // check description
    if (
        obj.description &&
        typeof obj.description === 'string' &&
        obj.description.toLowerCase().includes(filterString)
    ) {
        return shown
    }

    // Let's check the children too
    shown = { shown: false, fromNesting: false }
    const iter = Object.keys(obj)
    for (let i = 0; i < iter.length; i++) {
        if (isObject(obj[iter[i]])) {
            if (isFilterNodeShown(iter[i], obj[iter[i]], false, filterString).shown) {
                shown = { shown: true, fromNesting: true }
            }
        }
    }

    return shown
}

export const buildFilterTreeData = (mapping, filterString = '', excluded = new Set()) => {
    if (mapping?.groups == null) {
        return { nodes: [], expandedIds: [] }
    }

    const normalizedFilter = (filterString || '').toLowerCase()
    const expandedIds = []
    let keyI = 0

    const depthTraversal = (node, type, depth, path, forceShown) => {
        const items = []
        // Sort by type (groups first, then items), then alphabetically within each type
        const iter = Object.keys(node).sort((a, b) => {
            const aIsGroup = node[a].groups != null
            const bIsGroup = node[b].groups != null

            // Groups come before items
            if (aIsGroup && !bIsGroup) {
                return -1
            }
            if (!aIsGroup && bIsGroup) {
                return 1
            }

            // Within same type, sort alphabetically
            return a.localeCompare(b)
        })

        for (let i = 0; i < iter.length; i++) {
            const key = iter[i]
            const childNode = node[key]
            const shown = isFilterNodeShown(key, childNode, forceShown, normalizedFilter)
            let nextPath = `${path}${path.length > 0 ? '.' : ''}${key}`
            nextPath = nextPath.replace(/.groups/g, '')

            // After flattening gather, add 'gather.' prefix to its former children
            // to maintain filter key compatibility (e.g., 'gather.common.mission')
            const pathParts = nextPath.split('.')
            if (pathParts.length > 0 && !TOP_LEVEL_NON_GATHER_GROUPS.includes(pathParts[0])) {
                if (!nextPath.startsWith('gather.')) {
                    nextPath = 'gather.' + nextPath
                }
            }

            if (childNode.facets != null) {
                if (excluded.has(nextPath)) {
                    continue
                }
                const itemId = String(++keyI)
                items.push({
                    type: 'item',
                    itemId,
                    key,
                    filterKey: nextPath,
                    node: childNode,
                    label: childNode.display_name || key,
                    shown: shown.shown,
                })
            } else if (type === 'groups') {
                const itemId = String(++keyI)
                const children = depthTraversal(
                    childNode,
                    'group',
                    depth + 1,
                    nextPath,
                    shown.shown && !shown.fromNesting
                )
                if (!children.length && excluded.size > 0) {
                    continue
                }
                if (shown.shown) {
                    expandedIds.push(itemId)
                }
                items.push({
                    type: 'group',
                    itemId,
                    key,
                    label: String(childNode.display_name || key),
                    shown: shown.shown,
                    children,
                })
            } else if (type === 'group') {
                if (key === 'groups') {
                    items.push(
                        ...depthTraversal(childNode, 'groups', depth + 1, nextPath, forceShown)
                    )
                } else if (key === 'filters') {
                    items.push(
                        ...depthTraversal(childNode, 'filters', depth + 1, nextPath, forceShown)
                    )
                }
            }
        }
        return items
    }

    const nodes = depthTraversal(mapping.groups, 'groups', 0, '', false)
    return { nodes, expandedIds }
}
