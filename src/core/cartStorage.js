import { folderDownloadQuery } from './downloaders/archiveLayout'

const types = new Set(['image', 'file', 'query', 'regex', 'directory'])
const object = (value) => value != null && typeof value === 'object' && !Array.isArray(value)
const string = (value) => typeof value === 'string' && Boolean(value.trim())
const number = (value) => Number.isFinite(value) && value >= 0
const validAddedAt = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15

export function compareCartAddedAt(a, b) {
    const timestamp = ({ addedAt }) => validAddedAt(addedAt) ? addedAt : -1
    return timestamp(a.entry) - timestamp(b.entry) || a.index - b.index
}

const retain = (value, checks) => {
    const result = { ...value }
    for (const [key, check] of Object.entries(checks)) {
        if (!check(result[key])) {delete result[key]}
    }
    return result
}

export function normalizeCartEntry(entry) {
    if (!object(entry) || !types.has(entry.type) || !object(entry.item)) {return null}
    const { type, item } = entry
    if (type === 'query' || type === 'regex') {
        if (!object(item.query)) {return null}
    } else if (!string(item.uri)) {return null}

    const normalized = retain(item, { uri: string, name: string, total: number, size: number, images: Array.isArray, related: object })
    if (type === 'directory') {
        normalized.query = folderDownloadQuery(normalized.uri)
        if (!normalized.query) {return null}
    }
    if (normalized.images) {normalized.images = normalized.images.filter(string)}
    if (normalized.related) {
        normalized.related = Object.fromEntries(Object.entries(normalized.related).flatMap(([key, value]) => {
            if (key === 'uri') {return string(value) ? [[key, value]] : []}
            if (!object(value)) {return []}
            return [[key, retain(value, { uri: string, count: number, size: number, value: number })]]
        }))
    }
    return { ...retain(entry, { addedAt: validAddedAt }), item: normalized }
}

export function readCart(getStorage, key, onDrop) {
    try {
        const raw = getStorage()?.getItem(key)
        if (raw == null) {return []}
        const entries = JSON.parse(raw)
        const cart = Array.isArray(entries) ? entries.map(normalizeCartEntry).filter(Boolean) : []
        if (!Array.isArray(entries) || cart.length !== entries.length) {onDrop?.()}
        return cart
    } catch {
        onDrop?.()
        return []
    }
}
