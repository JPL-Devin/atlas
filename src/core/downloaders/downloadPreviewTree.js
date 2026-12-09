import { getFilename } from '../utils'
import {
    archiveDownloadUrl,
    createArchiveLayout,
    itemProductUri,
    scriptItemDirectory,
    scriptItemPath,
    zipItemDirectory,
    zipItemPath,
} from './archiveLayout'

const labels = { query: 'Search query', regex: 'Regex', directory: 'Folder' }
const maxRows = 8

const productCount = (item, keys) => {
    const counts = keys.map((key) => item.related?.[key]?.count
        ?? (key === 'src' ? item.total : item.related?.[key] ? null : 0))
    return counts.every(Number.isFinite) ? counts.reduce((total, count) => total + count, 0) : null
}

const examples = (entry, keys) => {
    const { type, item } = entry
    if (!labels[type]) {
        return keys.map((key) => ({
            uri: itemProductUri(item, key),
            releaseId: item.release_id,
            size: item.related?.[key]?.value ?? item.related?.[key]?.size ?? (key === 'src' ? item.size : undefined),
            kind: type === 'image' ? 'image' : 'file',
        }))
    }
    if (!keys.includes('browse')) {return []}
    // Saved thumbnails are browse URIs, not examples of the source products.
    return (item.images || []).slice(0, 2)
        .filter((uri) => typeof uri === 'string' && !/^(null|undefined)(::|$)/.test(uri))
        .map((value) => {
            const [uri, releaseId] = value.split('::')
            return { uri, releaseId, kind: 'image' }
        })
}

export const uniqueProductCount = (items, productKeys) => {
    const layout = createArchiveLayout()
    let count = 0
    for (const entry of items) {
        if (!entry.checked) {continue}
        if (labels[entry.type]) {return null}
        for (const { uri, releaseId } of examples(entry, productKeys)) {
            if (!getFilename(uri) || !archiveDownloadUrl(uri, releaseId)) {continue}
            const destination = layout(uri, releaseId)
            if (destination && !destination.duplicate) {count++}
        }
    }
    return count
}

const addFolder = (rows, name) => {
    const existing = rows.find((row) => row.kind === 'folder' && row.name === name)
    if (existing) {return existing}
    const folder = { kind: 'folder', name, children: [] }
    rows.push(folder)
    return folder
}

const addPath = (rows, path, file) => {
    const parts = path.split('/').filter(Boolean)
    const name = parts.pop()
    const parent = parts.reduce((children, part) => addFolder(children, part).children, rows)
    const row = { ...file, name }
    parent.push(row)
    return row
}

export const downloadPreviewTree = ({ method, union, batch, root, items, productKeys }) => {
    const zip = method === 'zip'
    const layout = createArchiveLayout({ union, batch, metadata: zip || union })
    const rows = []
    const pending = []
    const known = new Map()
    let remaining = maxRows
    let truncated = false
    const reserve = (size) => {
        if (size > remaining) {
            truncated = true
            return false
        }
        remaining -= size
        return true
    }
    const checked = items.filter(({ checked }) => checked === true)
    for (const [index, entry] of checked.entries()) {
        if (!remaining) {
            truncated = true
            break
        }
        const { item, type } = entry
        const label = labels[type]
        const keys = productKeys
        if (!keys.length) {continue}
        const folder = union ? '' : zip ? zipItemDirectory(entry, index) : scriptItemDirectory(type === 'directory' ? item.uri : null)
        let parent = rows
        const count = label ? productCount(item, keys) : null
        const products = examples(entry, keys)
        const pickFolder = () => {
            if (folder && parent === rows) {
                if (!reserve(2)) {return false}
                const node = addFolder(rows, layout.directory(folder))
                const entryCount = label ? count : products.filter(({ uri }) => getFilename(uri)).length
                node.count = node.count === undefined ? entryCount
                    : node.count == null || entryCount == null ? null : node.count + entryCount
                parent = node.children
                return true
            }
            return reserve(1)
        }
        let shown = 0
        for (const { uri, releaseId, size, kind } of products) {
            const name = getFilename(uri)
            if (!name) {continue}
            if (union) {
                const destination = layout(uri, releaseId)
                if (!destination) {continue}
                if (destination.duplicate) {
                    const row = known.get(destination.path)
                    if (row && row.size == null) {row.size = size}
                    shown++
                } else if (reserve(1)) {
                    known.set(destination.path, addPath(rows, destination.path, { kind, size }))
                    shown++
                }
            } else {
                const localPath = zip
                    ? zipItemPath(entry, index, uri)
                    : scriptItemPath(type === 'directory' ? item.uri : null, uri)
                const destination = layout(uri, releaseId, localPath)
                if (destination && pickFolder()) {
                    const path = destination.path
                    addPath(parent, folder ? path.slice(path.indexOf('/') + 1) : path, { kind, size })
                    shown++
                }
            }
        }
        if (label && (count == null || count > shown)) {
            const match = { kind: 'pending', name: label, count: count == null ? null : count - shown, more: shown > 0 }
            if (union || (!zip && !folder)) {
                if (reserve(1)) {pending.push(match)}
            } else if (pickFolder()) {
                parent.push(match)
            }
        }
    }
    if (zip) {rows.push({ kind: 'metadata', name: 'metadata.json' })}
    return { root, rows, pending, truncated }
}
