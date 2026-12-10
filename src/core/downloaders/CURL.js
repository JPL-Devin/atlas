// dispatch() these
import { getFilename } from '../utils'
import { archiveDownloadUrl, archiveScriptLine, createArchiveLayout, itemProductUri, scriptExtension, splitItemPath } from './archiveLayout'
import { recordDownload } from './downloadHistory'
import { searchExport } from './exportSearch'
import { createExportFiles } from './exportFiles'

const addRow = (append, stamp, path, url, layout, releaseId, destination, batch) => {
    const result = layout(path, releaseId, destination)
    if (!result || result.duplicate) return
    const line = archiveScriptLine('curl', stamp, result.path, url, { batch })
    if (line) append(line)
}

export const CURLCart = (statusCallback, finishCallback, setOnStop, productKeys, datestamp, union = true, errorCallback) => {
    return (dispatch, getState) => {
        if (productKeys == null || productKeys.length === 0) productKeys = ['src']

        const state = getState()
        const cart = state.get('cart').toJS()
        const checkedCart = cart.filter((v) => v.checked === true)
        const onFinish = (downloading, filename, partial = false) => {
            if (filename && !recordDownload('curl', filename, checkedCart, productKeys, union, { partial, ...output.stats() })) {
                errorCallback?.('Download saved, but it could not be added to history.')
            }
            finishCallback?.(downloading, filename)
        }
        const startTime = Date.now()

        const tasks = []
        const abortController = new AbortController()
        let stopped = false

        const extension = scriptExtension('curl', window.navigator.userAgent)
        const batch = extension === 'bat'
        const layout = createArchiveLayout({ union, batch })
        const output = createExportFiles('curl', datestamp, extension, batch ? '@echo off\r\nsetlocal DisableDelayedExpansion\r\n' : '')

        checkedCart.forEach((d, index) => {
            const destinationFor = (path) => splitItemPath(d, index, path)
            tasks.push(async () => {
                d.type === 'query' || d.type === 'directory' || d.type === 'regex'
                    ? await CURLQuery(
                          d.item,
                          productKeys,
                          d.type,
                          datestamp,
                          output.append,
                          batch,
                          statusCallback,
                          startTime,
                          abortController,
                          layout,
                          destinationFor
                      )
                    : CURLImage(d.item, productKeys, datestamp, output.append, statusCallback, layout, batch, destinationFor)
            })
        })

        setOnStop(() => () => {
            stopped = true
            abortController.abort()
        })

        const callTasks = async () => {
            for (const task of tasks) {
                if (stopped) break
                await task()
            }
            if (stopped) {
                onFinish(false, output.savedFilename(), true)
                return
            }
            const filename = output.finish()
            if (!filename) errorCallback?.('No matching products to download.')
            onFinish(false, filename)
        }

        return callTasks().catch(() => {
            onFinish(false, output.savedFilename(), true)
            errorCallback?.('Could not prepare the download. Please try again.')
        })
    }
}

const CURLQuery = (
    item,
    productKeys,
    type,
    datestamp,
    append,
    batch,
    statusCallback,
    startTime,
    abortController,
    layout,
    destinationFor
) => searchExport(
    item, productKeys, abortController.signal, '1m', false,
    (path, _filename, releaseId) => {
        const url = archiveDownloadUrl(path, releaseId)
        if (!url) return
        const destination = destinationFor(path)
        addRow(append, datestamp, path, url, layout, releaseId, destination, batch)
    },
    (received, total) => {
        const elapsed = Date.now() - startTime
        sendStatus(statusCallback, null, null, null, null, received / total * 100,
            received, total, total, 0, elapsed, elapsed * (total / received - 1), 0)
    },
    type
)
const CURLImage = (item, productKeys, datestamp, append, statusCallback, layout, batch, destinationFor) => {
    productKeys.forEach((key, idx) => {
        const path = itemProductUri(item, key)
        if (path) {
            const filename = getFilename(path)
            const pdsUri = archiveDownloadUrl(path, item.release_id)
            if (filename && pdsUri) addRow(append, datestamp, path, pdsUri, layout, item.release_id, destinationFor(path), batch)
        }

        sendStatus(
            statusCallback,
            idx,
            (idx / productKeys.length) * 100,
            idx,
            productKeys.length,
            (idx / productKeys.length) * 100,
            idx,
            productKeys.length,
            productKeys.length
        )
    })
    return
}

const sendStatus = (cb, ccii, cp, cc, ct, op, oc, ot, otp, ob, oet, oetr, of1) => {
    // Status
    const status = {
        current: {
            currentItemIdx: ccii != null ? ccii : 0,
            percent: cp != null ? cp : 100,
            current: cc != null ? cc : 0,
            total: ct != null ? ct : 1,
        },
        overall: {
            percent: op != null ? op : 100,
            current: oc != null ? oc : 0,
            total: ot != null ? ot : 1,
            totalProducts: otp != null ? otp : 1,
            buffer: ob != null ? ob : 0,
            elapsedTime: oet != null ? oet : 0,
            estimatedTimeRemaining: oetr != null ? oetr : 0,
            failures: of1 != null ? of1 : 0,
        },
    }
    if (typeof cb === 'function') {
        cb(status)
    }
}
