import axios from 'axios'

import { ES_PATHS, IMAGE_EXTENSIONS, domain, endpoints } from './constants'
import { getExtension, getHeader, getIn, getPDSUrl } from './utils'

export const MAX_CACHED_RECORDS = 20

const recordCache = new Map()
const inFlightPrefetches = new Map()
const preloadedImages = new Set()

export const getCachedRecord = (uri) => {
    if (!uri || !recordCache.has(uri)) {
        return null
    }
    const value = recordCache.get(uri)
    // Refresh LRU order.
    recordCache.delete(uri)
    recordCache.set(uri, value)
    return value
}

export const setCachedRecord = (uri, recordData) => {
    if (!uri || !recordData || Object.keys(recordData).length === 0) {
        return
    }
    if (recordCache.has(uri)) {
        recordCache.delete(uri)
    }
    recordCache.set(uri, recordData)
    if (recordCache.size > MAX_CACHED_RECORDS) {
        const oldestKey = recordCache.keys().next().value
        recordCache.delete(oldestKey)
    }
}

export const clearRecordCache = () => {
    recordCache.clear()
    inFlightPrefetches.forEach((controller) => controller.abort())
    inFlightPrefetches.clear()
    preloadedImages.clear()
}

export const preloadRecordBrowseImage = (recordData) => {
    if (typeof Image === 'undefined' || !recordData) {
        return () => {}
    }
    const releaseId = getIn(recordData, ES_PATHS.release_id)
    const browseUri = getIn(recordData, ES_PATHS.browse)
    if (!browseUri) {
        return () => {}
    }
    const url = getPDSUrl(browseUri, releaseId)
    const ext = getExtension(url, true)
    if (!url || !IMAGE_EXTENSIONS.includes(ext) || preloadedImages.has(url)) {
        return () => {}
    }
    preloadedImages.add(url)
    if (preloadedImages.size > MAX_CACHED_RECORDS * 2) {
        const oldest = preloadedImages.values().next().value
        preloadedImages.delete(oldest)
    }
    let finished = false
    const img = new Image()
    img.onload = () => {
        finished = true
    }
    img.onerror = () => {
        finished = true
    }
    img.src = url
    return () => {
        img.onload = null
        img.onerror = null
        if (!finished) {
            img.src = ''
            preloadedImages.delete(url)
        }
    }
}

/**
 * Quietly fetches a neighbor record into the LRU cache and warms its browse image.
 * Returns an abort function so callers can cancel if the user moves on.
 */
export const prefetchRecord = (uri) => {
    if (!uri) {
        return () => {}
    }
    const cached = getCachedRecord(uri)
    if (cached) {
        return preloadRecordBrowseImage(cached)
    }
    if (inFlightPrefetches.has(uri)) {
        return () => {
            const ctrl = inFlightPrefetches.get(uri)
            if (ctrl) {
                ctrl.abort()
                inFlightPrefetches.delete(uri)
            }
        }
    }

    const controller = new AbortController()
    let cancelImage = () => {}
    inFlightPrefetches.set(uri, controller)

    const dsl = {
        query: {
            bool: {
                must: [
                    {
                        match: { [ES_PATHS.uri.join('.')]: uri },
                    },
                ],
            },
        },
        sort: [{ [ES_PATHS.release_id.join('.')]: 'desc' }],
        collapse: {
            field: ES_PATHS.uri.join('.'),
        },
        from: 0,
        size: 1,
    }

    axios
        .post(`${domain}${endpoints.search}`, dsl, { ...getHeader(), signal: controller.signal })
        .then((response) => {
            if (controller.signal.aborted) {
                return
            }
            const data = getIn(response, ['data', 'hits', 'hits', 0, '_source'], null)
            if (data && Object.keys(data).length > 0) {
                setCachedRecord(uri, data)
                cancelImage = preloadRecordBrowseImage(data)
            }
        })
        .catch(() => {
            // Prefetch is best-effort; ignore network/abort errors.
        })
        .finally(() => {
            if (inFlightPrefetches.get(uri) === controller) {
                inFlightPrefetches.delete(uri)
            }
        })

    return () => {
        controller.abort()
        cancelImage()
        if (inFlightPrefetches.get(uri) === controller) {
            inFlightPrefetches.delete(uri)
        }
    }
}
