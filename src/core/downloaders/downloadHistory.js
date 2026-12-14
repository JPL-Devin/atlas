import { normalizeCartEntry } from '../cartStorage'

export const historyStorageKey = 'atlas-download-history'
export const historyLimit = 30
const methods = ['zip', 'wget', 'curl', 'csv', 'txt']
const statuses = ['Completed', 'Partial download', 'Script saved', 'Export saved', 'Partial export']
const listeners = new Set()

const defaultStorage = () => (typeof window === 'undefined' ? undefined : window.localStorage)

export function readHistory(storage, onDrop) {
    try {
        const raw = (storage ?? defaultStorage())?.getItem(historyStorageKey)
        if (raw == null) {return []}
        const history = JSON.parse(raw)
        const valid = Array.isArray(history)
            ? history
                  .filter(
                      (entry) =>
                          entry &&
                          typeof entry.id === 'string' &&
                          typeof entry.name === 'string' &&
                          typeof entry.filename === 'string' &&
                          methods.includes(entry.method) &&
                          Array.isArray(entry.items) &&
                          Array.isArray(entry.productKeys) &&
                          Number.isFinite(Date.parse(entry.date))
                  )
                  .map((entry) => {
                      const normalized = { ...entry, items: entry.items.map(normalizeCartEntry) }
                      normalized.productKeys = entry.productKeys.filter((key) => typeof key === 'string' && key.length > 0)
                      for (const key of ['count', 'size', 'failures', 'written', 'savedBytes']) {
                          if (!Number.isFinite(normalized[key]) || normalized[key] < 0) {delete normalized[key]}
                      }
                      if (entry.failedPaths != null) {normalized.failedPaths = boundedPaths(entry.failedPaths)}
                      if (!statuses.includes(normalized.status)) {delete normalized.status}
                      return normalized
                  })
                  .filter((entry) => entry.items.length > 0 && entry.items.every(Boolean))
            : []
        if (!Array.isArray(history) || valid.length !== history.length) {onDrop?.()}
        return valid.slice(0, historyLimit)
    } catch {
        onDrop?.()
        return []
    }
}

export function writeHistory(entries, storage) {
    const bounded = entries.slice(0, historyLimit)
    try {
        const target = storage ?? defaultStorage()
        if (!target) {
            return false
        }
        for (;;) {
            try {
                target.setItem(historyStorageKey, JSON.stringify(bounded))
                break
            } catch (error) {
                let oldest = bounded.length - 1
                while (oldest >= 0 && bounded[oldest].pinned) {oldest--}
                const newest = bounded.findIndex((entry) => !entry.pinned)
                if (error?.name !== 'QuotaExceededError' || oldest === newest) {return false}
                bounded.splice(oldest, 1)
            }
        }
    } catch {
        return false
    }
    listeners.forEach((listener) => listener(bounded))
    return true
}

export function subscribeHistory(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

export function cartEntryIdentity({ type, item }) {
    if (item?.uri) {
        return JSON.stringify([type, item.uri, item.release_id ?? null])
    }
    return JSON.stringify([type, item?.query])
}

const boundedPaths = (paths) => Array.isArray(paths) ? paths
    .filter((path) => typeof path === 'string' && path.length > 0).slice(0, 25)
    .map((path) => path.slice(0, 512)) : []

export function recordDownload(method, filename, items, productKeys, union, {
    failures = 0, written, partial = false, savedBytes, failedPaths,
} = {}) {
    if (!filename || !items.length) {
        return false
    }
    let count = 0
    let size = 0
    items.forEach(({ type, item }) =>
        productKeys.forEach((key) => {
            const product = item.related?.[key]
            if (!product && key !== 'src') {
                return
            }
            count += product?.count ?? (type === 'image' || type === 'file' ? Number(Boolean(product?.uri || (key === 'src' && item.uri))) : key === 'src' ? item.total ?? 0 : 0)
            size += product?.value ?? product?.size ?? (key === 'src' ? item.size : 0) ?? 0
        })
    )
    const date = new Date().toISOString()
    const entry = {
        id: filename + ':' + date,
        name: filename,
        filename,
        method,
        date,
        items,
        productKeys,
        union,
        count,
        size,
        status:
            method === 'zip'
                ? failures ? 'Partial download' : 'Completed'
                : partial ? 'Partial export' : ['wget', 'curl'].includes(method)
                  ? 'Script saved'
                  : 'Export saved',
    }
    if (failures) {entry.failures = failures}
    if (written != null) {entry.written = written}
    if (savedBytes != null) {entry.savedBytes = savedBytes}
    if (failedPaths?.length) {entry.failedPaths = boundedPaths(failedPaths)}
    const previous = readHistory()
    const pinned = previous.filter((item) => item.pinned)
    return writeHistory([
        ...pinned.slice(0, historyLimit - 1),
        entry,
        ...previous.filter((item) => !item.pinned),
    ])
}
