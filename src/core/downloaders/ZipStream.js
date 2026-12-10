import axios from 'axios'

import { domain, endpoints, ES_PATHS } from '../constants'
import { getHeader, getRedirectedUrl, getFilename } from '../utils'
import { downloadSearchScope } from './exportSearch'
import { archiveDownloadUrl, createArchiveLayout, downloadFilename, downloadTimestamp, itemProductUri, splitItemDirectory, splitItemPath } from './archiveLayout'
import { recordDownload } from './downloadHistory'
import { zipSearchPage } from './zipSearchPage'

// '@vendor/*' alias — see vite.config.js optimizeDeps
import '@vendor/streamsaver-ponyfill'
// Side-effect only: patches the global Blob/File/FileReader polyfill.
// Has no module.exports (not even an empty one) — the old CommonJS-era
// `import BlobJS from ...` default binding was always unused/undefined.
import '../../external/streamsaver-helpers/Blob'
import streamsaver from 'streamsaver'
import { ZIP } from '../../external/streamsaver-helpers/zip-stream'

streamsaver.mitm = endpoints.mitm
const { createWriteStream } = streamsaver

const querySize = 500
const scrollTimeout = '3h'

export const ZipStreamCart = (
    statusCallback,
    finishCallback,
    getController,
    productKeys,
    errorCallback,
    union = true
) => {
    return (dispatch, getState) => {
        if (productKeys == null || productKeys.length === 0) productKeys = ['src']

        const state = getState()
        const cart = state.get('cart').toJS()
        const checkedCart = cart.filter((v) => v.checked === true)

        ZipStreamDownload(
            downloadFilename('zip', downloadTimestamp()),
            checkedCart,
            statusCallback,
            (downloading, filename, outcome) => {
                if (filename && !recordDownload('zip', filename, checkedCart, productKeys, union, outcome)) {
                    errorCallback?.('Download saved, but it could not be added to history.')
                }
                finishCallback?.(downloading)
            },
            getController,
            productKeys,
            errorCallback,
            union
        )
    }
}

//ZipStreamCart()
const ZipStreamDownload = (
    filename,
    items,
    statusCallback,
    finishCallback,
    getController,
    productKeys,
    errorCallback,
    union
) => {
    const fileStream = createWriteStream(filename)
    const layout = createArchiveLayout({ union, metadata: true })
    const itemPaths = items.map(() => new Set())
    const writtenPaths = new Set()
    let completed = false
    let written = 0
    let savedBytes = 0
    const failedPaths = []

    let currentItemIdx = 0
    let lastQueryResult = null
    let files = []
    let filesIdx = null

    // For metrics
    let totalFiles = 0
    let totalProducts = 0
    let currentFiles = 0
    let failures = 0
    let filesAreFrom = null

    const abortController = new AbortController()
    let stopped = false

    items.forEach((item) => {
        totalFiles += (item?.item?.total || 1) * productKeys.length
        totalProducts += item?.item?.total || 1
    })
    const startTime = Date.now()
    let status = {}
    let paused = false

    const pull = async (ctrl) => {
        // Gets executed every time zip.js asks for more data
        while (!paused && !stopped) {
            // We want to iterate over each cart item
            // If the cart item is an individual image, we can just read its data
            // However, if it's a query, we need to perform an initial ES scroll search
            //  and iterate of it to until we get all results.
            // ...and when we get multiple files, we need one pull per file so that they don't
            //  stack up in memory
            const currentItem = items[currentItemIdx]
            if (currentItem == null) {
                // if (done adding all files)
                ctrl.closeWithMetadata(true)
                return
            } else {
                // If me need the next files
                if (filesIdx == null) {
                    // If we're not in the middle of a scroll query
                    if (lastQueryResult == null || lastQueryResult?.done === true) {
                        if (
                            currentItem.type === 'query' ||
                            currentItem.type === 'directory' ||
                            currentItem.type === 'regex'
                        ) {
                            lastQueryResult = await getQuery(
                                currentItem.item,
                                null,
                                productKeys,
                                abortController.signal,
                                currentItem.type
                            )
                            files = lastQueryResult.files
                            filesAreFrom = lastQueryResult
                        } else {
                            files = getImage(currentItem.item, productKeys)
                            filesAreFrom = 'images'
                        }
                    } else {
                        // We're in the middle of a scroll query
                        lastQueryResult = await getQuery(
                            currentItem.item,
                            lastQueryResult,
                            productKeys,
                            abortController.signal,
                            currentItem.type
                        )
                        files = lastQueryResult.files
                        filesAreFrom = lastQueryResult
                    }
                    // We got next files, so initialize fetching by setting filesIdx from null to 0
                    filesIdx = 0
                    if (stopped) return
                }

                if (files.length === 0) {
                    if (filesAreFrom !== 'images' && !filesAreFrom.done) {
                        filesIdx = null
                        continue
                    }
                    if (filesAreFrom.failed) failures++

                    files = []
                    filesIdx = null
                    currentItemIdx++
                    lastQueryResult = null
                    continue
                }

                let enqueued = false
                // Stream current file to zip
                let url = files[filesIdx].url

                const { path, releaseId } = files[filesIdx]
                const destination = layout(path, releaseId, splitItemPath(currentItem, currentItemIdx, path))
                const failFile = () => {
                    failures++
                    if (failedPaths.length < 25) {failedPaths.push((destination?.path ?? path).slice(0, 512))}
                }
                const alreadyWritten = destination && writtenPaths.has(destination.path)
                if (alreadyWritten) {itemPaths[currentItemIdx].add(destination.path)}
                if (!destination) {failFile()}
                let res = null

                if (destination && !alreadyWritten) {res = await fetch(url, { signal: abortController.signal }).catch((err) => {
                    if (err?.name === 'AbortError') return null
                    failFile()
                })}
                if (stopped) return

                if (res != null) {
                    if (res.ok) {
                        const stream = () => res.body
                        // Main Queueing of next file
                        // Files go under a {index}_{type} directory to avoid issues with duplicates. ex. 1_query/, 2_image/
                        try {
                            const filepath = destination.path
                            // Make sure we're not trying to add folders as files
                            if (filepath) {
                                // Write file
                                ctrl.enqueue({ name: filepath, stream })
                                written++
                                if (union) {
                                    writtenPaths.add(filepath)
                                    itemPaths[currentItemIdx].add(filepath)
                                }
                                enqueued = true
                            }
                        } catch (err) {
                            // Individual failures
                            failFile()
                        }
                    } else {
                        failFile()
                    }
                }

                filesIdx++

                currentFiles++

                // Status
                status = {
                    current: {
                        currentItemIdx: currentItemIdx,
                        percent:
                            lastQueryResult != null
                                ? Math.min(100, (lastQueryResult.previousCompleted + filesIdx) / Math.max(lastQueryResult.total, 1) * 100)
                                : 100,
                        current: lastQueryResult != null ? lastQueryResult.previousCompleted + filesIdx : 1,
                        total: lastQueryResult != null ? lastQueryResult.total : 1,
                    },
                    overall: {
                        percent: (currentFiles / totalFiles) * 100,
                        current: currentFiles,
                        total: totalFiles,
                        totalProducts: totalProducts,
                        buffer: ((currentFiles + files.length - filesIdx) / totalFiles) * 100,
                        elapsedTime: Date.now() - startTime,
                        estimatedTimeRemaining:
                            ((Date.now() - startTime) * totalFiles) / currentFiles -
                            (Date.now() - startTime),
                        failures: failures,
                    },
                }
                if (typeof statusCallback === 'function') {
                    statusCallback(status)
                }

                // Move to next item
                if (filesAreFrom === 'images') {
                    if (filesIdx >= files.length) {
                        // Image finished
                        files = []
                        filesIdx = null
                        lastQueryResult = null
                        currentItemIdx++
                    }
                } else {
                    if (filesAreFrom.done && filesIdx >= files.length) {
                        // Query finished
                        files = []
                        filesIdx = null
                        lastQueryResult = null
                        currentItemIdx++
                    } else if (filesIdx >= files.length) {
                        // We're scrolling
                        // So don't increment currentItemIdx and don't reset lastQueryResults
                        files = []
                        filesIdx = null
                    }
                }

                if (enqueued) return
            }
        }
    }

    const readableZipStream = new ZIP({
        start: (ctrl) => {
            // Add additional functions
            ctrl.pause = () => {
                paused = true
            }
            ctrl.resume = () => {
                if (paused) {
                    paused = false
                    pull(ctrl)
                }
            }
            // Make a metadata files too
            ctrl.closeWithMetadata = (finished = false) => {
                completed = finished === true
                stopped = true
                abortController.abort()
                ctrl.enqueue(getMetadataFile(items, status, failures, productKeys, union ? itemPaths : null, layout.directory))
                ctrl.close()
            }
            if (typeof getController === 'function') {
                getController(ctrl)
            }

            status = {}
        },
        pull: pull,
    })

    const finish = () => {
        if (completed && !written) {errorCallback?.('No products were saved in the ZIP.')}
        finishCallback?.(false, completed && written > 0 ? filename : null, { failures, written, savedBytes, failedPaths })
    }
    if (window.WritableStream && window.TransformStream && readableZipStream.pipeThrough) {
        // more optimized
        return readableZipStream
            .pipeThrough(new window.TransformStream({
                transform(chunk, controller) {
                    savedBytes += chunk.byteLength
                    controller.enqueue(chunk)
                },
            }))
            .pipeTo(fileStream)
            .then(() => {
                try {
                    finish()
                } catch (err) {
                    console.error('Error in finish callback:', err)
                }
            })
            .catch((err) => {
                // Check if this is a user cancellation (AbortError or no error message)
                const isUserCancellation = err?.name === 'AbortError' || !err || !err.message

                if (!isUserCancellation) {
                    console.error('Error in stream pipeline:', err)
                }

                // Stop the downloading state (finishCallback with false stops the download)
                if (typeof finishCallback === 'function') {
                    try {
                        finishCallback(false)
                    } catch (cbErr) {
                        console.error('Error in finish callback:', cbErr)
                    }
                }

                // Only show error message if it's not a user cancellation
                if (!isUserCancellation && typeof errorCallback === 'function') {
                    try {
                        errorCallback('Download failed: ' + (err?.message || 'Unknown error'))
                    } catch (cbErr) {
                        console.error('Error in error callback:', cbErr)
                    }
                }
            })
    } else {
        // less optimized
        const writer = fileStream.getWriter()
        const reader = readableZipStream.getReader()
        const pump = () =>
            reader
                .read()
                .then((res) => {
                    if (res.done) {return writer.close()}
                    savedBytes += res.value.byteLength
                    return writer.write(res.value).then(pump)
                })
        return pump().then(finish)
                .catch((err) => {
                    // Check if this is a user cancellation (AbortError or no error message)
                    const isUserCancellation = err?.name === 'AbortError' || !err || !err.message

                    if (!isUserCancellation) {
                        console.error('Error in stream pump:', err)
                    }

                    // Stop the downloading state (finishCallback with false stops the download)
                    if (typeof finishCallback === 'function') {
                        try {
                            finishCallback(false)
                        } catch (cbErr) {
                            console.error('Error in finish callback:', cbErr)
                        }
                    }

                    // Only show error message if it's not a user cancellation
                    if (!isUserCancellation && typeof errorCallback === 'function') {
                        try {
                            errorCallback('Download failed: ' + (err?.message || 'Unknown error'))
                        } catch (cbErr) {
                            console.error('Error in error callback:', cbErr)
                        }
                    }
                })
    }
}

const getQuery = async (item, previousResult, productKeys, signal, type) => {
    const total = productKeys.reduce((sum, key) => sum + (item.related?.[key]?.count ?? (key === 'src' ? item.total ?? 0 : 0)), 0)
    const query = {
        size: querySize,
        sort: [{ uri: 'desc', [ES_PATHS.release_id.join('.')]: 'desc' }],
        _source: ['uri', ES_PATHS.release_id.join('.'), ES_PATHS.related.join('.'), ES_PATHS.archive.fs_type.join('.')],
    }
    const filter = 'filter_path=hits.hits._source,hits.total,_scroll_id'
    const options = { ...getHeader(), signal, validateStatus: (status) => status >= 200 && status < 300 }
    try {
        const response = previousResult
            ? await axios.post(`${domain}${endpoints.scroll}?${filter}`, { scroll: scrollTimeout, scroll_id: previousResult.scrollId }, options)
            : await axios.post(`${domain}${endpoints.search}?scroll=${scrollTimeout}&${filter}`, { ...query, query: downloadSearchScope(item, type) }, options)
        const page = zipSearchPage(response.data, productKeys, null, type === 'directory' ? item.uri : null)
        const previousCompleted = previousResult?.completed ?? 0
        return { ...page, previousCompleted, completed: previousCompleted + page.files.length, total }
    } catch {
        return { files: [], done: true, failed: !signal.aborted }
    }
}
const getImage = (item, productKeys) => {
    const images = []
    productKeys.forEach((key) => {
        const path = itemProductUri(item, key)
        if (path) {
            const name = getFilename(path)
            const url = archiveDownloadUrl(path, item.release_id)
            if (name && url) {images.push({ name, url, path, releaseId: item.release_id })}
        }
    })
    return images
}

const getMetadataFile = (items, status, failures, productKeys, itemPaths, resolveDirectory) => {
    return {
        name: 'metadata.json',
        stream() {
            const formattedItems = {}
            items.forEach((item, idx) => {
                const formattedItem = JSON.parse(JSON.stringify(item))
                formattedItem.index = idx
                if (itemPaths) {formattedItem.paths = [...itemPaths[idx]]}
                else {formattedItem.directory = resolveDirectory(splitItemDirectory(item, idx))}
                if (formattedItem.item.images) {
                    formattedItem.item.previewImages = formattedItem.item.images
                    delete formattedItem.item.images
                }
                if (formattedItem.item.related) {
                    const relatedKeys = Object.keys(formattedItem.item.related)
                    relatedKeys.forEach((key) => {
                        if (!productKeys.includes(key)) delete formattedItem.item.related[key]
                    })
                }
                delete formattedItem.checked
                delete formattedItem.time
                delete formattedItem.addedAt
                formattedItems[`${idx}_${formattedItem.type}`] = formattedItem
            })

            const formattedStatus = {
                percentComplete: status?.overall?.percent,
                filesDownloaded: status?.overall?.current,
                totalFiles: status?.overall?.total,
                totalProducts: status?.overall?.totalProducts,
                failures,
                elapsedTimeMs: status?.overall?.elapsedTime,
                finishDate: new Date(),
                filesChosen: productKeys,
            }

            return new ReadableStream({
                start(ctrl) {
                    ctrl.enqueue(
                        new TextEncoder().encode(
                            JSON.stringify(
                                {
                                    app: {
                                        name: 'Atlas 4',
                                        page: 'Cart',
                                        owner: 'PDS-IMG',
                                    },
                                    license: {},
                                    status: formattedStatus,
                                    downloads: {
                                        description: itemPaths
                                            ? 'Items downloaded from PDS-IMG Atlas 4. Each item lists its files at archive-relative paths.'
                                            : "Items downloaded from PDS-IMG Atlas 4. Adjacent directory names correspond to 'items' indices.",
                                        items: formattedItems,
                                    },
                                },
                                null,
                                2
                            )
                        )
                    )
                    ctrl.close()
                },
            })
        },
    }
}

export const streamDownloadFile = async (url, filename) => {
    const fileStream = createWriteStream(filename)

    url = await getRedirectedUrl(url).catch((err) => {})

    fetch(url)
        .then((res) => {
            const readableStream = res.body

            // more optimized
            if (window.WritableStream && readableStream.pipeTo) {
                return readableStream
                    .pipeTo(fileStream)
                    .then(() => {
                        /*done*/
                    })
                    .catch((err) => {})
            }

            window.writer = fileStream.getWriter()

            const reader = res.body.getReader()
            const pump = () =>
                reader
                    .read()
                    .then((res) => (res.done ? writer.close() : writer.write(res.value).then(pump)))

            pump()
        })
        .catch((err) => {})
}
