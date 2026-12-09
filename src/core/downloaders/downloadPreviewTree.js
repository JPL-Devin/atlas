import { getFilename, getPDSUrl } from '../utils'
import {
    createArchiveLayout,
    itemProductUri,
    scriptItemDirectory,
    scriptProductKeys,
    zipItemDirectory,
    zipItemPath,
} from './archiveLayout'

const labels = { query: 'Search query', regex: 'Regex', directory: 'Folder' }
const maxRows = 8

const productCount = (item, keys) => {
    const counts = keys.map((key) => item.related?.[key]?.count ?? (key === 'src' ? item.total : null))
    return counts.every(Number.isFinite) ? counts.reduce((total, count) => total + count, 0) : null
}

const examples = (entry, keys) => {
    const { type, item } = entry
    if (!labels[type]) {
        return keys.map((key) => ({ uri: itemProductUri(item, key), releaseId: item.release_id }))
    }
    if (!keys.includes('browse')) {return []}
    // Saved thumbnails are browse URIs, not examples of the source products.
    return (item.images || []).slice(0, 2)
        .filter((uri) => typeof uri === 'string' && !/^(null|undefined)(::|$)/.test(uri))
        .map((value) => {
            const [uri, releaseId] = value.split('::')
            return { uri, releaseId }
        })
}

const matchingProducts = (label, count, shown) => {
    if (count == null) {return shown ? '… more from ' + label : '… matching products from ' + label}
    if (count <= shown) {return null}
    const remaining = (count - shown).toLocaleString('en-US')
    return shown ? `… +${remaining} more files from ${label}` : `… matching products from ${label} (${remaining} files)`
}

export const downloadPreviewTree = ({ method, union, root, items, productKeys }) => {
    const zip = method === 'zip'
    const layout = union ? createArchiveLayout() : null
    const rows = []
    for (const [index, entry] of items.filter(({ checked }) => checked === true).entries()) {
        if (rows.length > maxRows) {break}
        const { item, type } = entry
        const label = labels[type]
        const keys = zip ? productKeys : scriptProductKeys(productKeys, type === 'directory')
        if (!keys.length) {continue}
        const folder = union ? '' : zip ? zipItemDirectory(entry, index) : scriptItemDirectory(type === 'directory' ? item.uri : null)
        const children = []
        let shown = 0
        for (const { uri, releaseId } of examples(entry, keys)) {
            const name = getFilename(uri)
            if (!name) {continue}
            if (layout) {
                const destination = layout(uri, releaseId)
                if (!destination) {continue}
                shown++
                if (!destination.duplicate) {children.push(destination.path)}
            } else {
                const url = getPDSUrl(uri, releaseId)
                const path = zip
                    ? zipItemPath(entry, index, name, url)
                    : label ? scriptItemDirectory(type === 'directory' ? item.uri : null, uri, name) + name
                      : url.split('?')[0].split('/').pop()
                shown++
                children.push(folder && path.startsWith(folder + '/') ? path.slice(folder.length + 1) : path)
            }
        }
        if (label) {
            const remaining = matchingProducts(label, productCount(item, keys), shown)
            if (remaining) {children.push(remaining)}
        }
        if (children.length && folder) {rows.push({ text: folder + '/', children })}
        else {rows.push(...children.map((text) => ({ text })))}
    }

    let remaining = maxRows
    const visibleRows = []
    for (const row of rows) {
        const size = 1 + (row.children?.length || 0)
        if (size > remaining) {
            if (remaining > 1 && row.children) {
                visibleRows.push({ ...row, children: row.children.slice(0, remaining - 1) })
            }
            visibleRows.push({ text: '… more results not shown' })
            break
        }
        visibleRows.push(row)
        remaining -= size
    }
    if (zip) {visibleRows.push({ text: 'metadata.json' })}
    if (!visibleRows.length) {visibleRows.push({ text: 'No example files for the selected products' })}

    const tree = [root + '/']
    visibleRows.forEach(({ text, children }, index) => {
        const last = index === visibleRows.length - 1
        tree.push((last ? '└── ' : '├── ') + text)
        children?.forEach((child, childIndex) => {
            tree.push((last ? '    ' : '│   ') + (childIndex === children.length - 1 ? '└── ' : '├── ') + child)
        })
    })
    return tree.join('\n')
}
