// dispatch() these
import { getPDSUrl, getFilename } from '../utils'
import { archiveScriptLine, createArchiveLayout, downloadFilename, itemProductUri, scriptItemPath } from './archiveLayout'
import { recordDownload } from './downloadHistory'
import { searchExport } from './exportSearch'

import fileSaver from 'file-saver'

// ======================= WGET =======================
const WGET_FILE_MAX_ROWS = 500000

let WGETRows = []

const addRow = (stamp, path, url, layout, releaseId, destination) => {
    const result = layout ? layout(path, releaseId) : { path: destination }
    if (!result || result.duplicate) return
    const line = archiveScriptLine('wget', stamp, result.path, url, { noClobber: !layout })
    if (line) WGETRows.push(line)
}

export const WGETCart = (statusCallback, finishCallback, setOnStop, productKeys, datestamp, union = false, errorCallback) => {
    return (dispatch, getState) => {
        if (productKeys == null || productKeys.length === 0) productKeys = ['src']

        const state = getState()
        const cart = state.get('cart').toJS()
        const checkedCart = cart.filter((v) => v.checked === true)
        const onFinish = (downloading, filename) => {
            if (filename && !recordDownload('wget', filename, checkedCart, productKeys, union)) {
                errorCallback?.('Download saved, but it could not be added to history.')
            }
            finishCallback?.(downloading)
        }
        const startTime = Date.now()

        const tasks = []
        const abortController = new AbortController()
        let stopped = false
        const layout = union ? createArchiveLayout() : null

        WGETRows = []

        checkedCart.forEach((d) => {
            tasks.push(async () => {
                d.type === 'query' || d.type === 'directory' || d.type === 'regex'
                    ? await WGETQuery(
                          d.item,
                          productKeys,
                          d.type === 'directory',
                          datestamp,
                          statusCallback,
                          startTime,
                          abortController,
                          layout
                      )
                    : WGETImage(d.item, productKeys, datestamp, statusCallback, layout)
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
            if (!stopped) {createWGETFile(datestamp, onFinish)}
            else if (typeof finishCallback === 'function') finishCallback(false)
        }

        return callTasks().catch(() => {
            finishCallback?.(false)
            errorCallback?.('Could not prepare the download. Please try again.')
        })
    }
}

const WGETQuery = (
    item,
    productKeys,
    keepFolderStructure,
    datestamp,
    statusCallback,
    startTime,
    abortController,
    layout
) => searchExport(
    item, productKeys, abortController.signal, '10m', !layout,
    (path, filename, releaseId) => {
        const url = getPDSUrl(path, releaseId)
        if (!url) return
        const destination = scriptItemPath(keepFolderStructure ? item.uri : null, path, filename)
        addRow(datestamp, path, url, layout, releaseId, destination)
    },
    (received, total) => {
        const elapsed = Date.now() - startTime
        sendStatus(statusCallback, null, null, null, null, received / total * 100,
            received, total, total, 0, elapsed, elapsed * (total / received - 1), 0)
        if (WGETRows.length >= WGET_FILE_MAX_ROWS) createWGETFile(datestamp)
    }
)
const WGETImage = (item, productKeys, datestamp, statusCallback, layout) => {
    productKeys.forEach((key, idx) => {
        const path = itemProductUri(item, key)
        if (path) {
            const filename = getFilename(path)
            const pdsUri = getPDSUrl(path, item.release_id)
            if (filename && pdsUri) addRow(datestamp, path, pdsUri, layout, item.release_id, filename)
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

const createWGETFile = (datestamp, finishCallback) => {
    if (WGETRows.length == 0) {
        alert('Please select products to download.')
        finishCallback?.(false)
        return
    }

    const WGETStr = WGETRows.join('')
    WGETRows = []

    const blob = new Blob([WGETStr], { type: 'text/plain;charset=utf-8' })
    const filename = downloadFilename('wget', datestamp, 'sh')
    fileSaver.saveAs(blob, filename, { autoBom: false })

    if (typeof finishCallback === 'function') {
        finishCallback(false, filename)
    }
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
