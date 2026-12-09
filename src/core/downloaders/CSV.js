// dispatch() these
import { getIn } from '../utils'

import { archiveDownloadUrl, createArchiveLayout, scriptItemPath } from './archiveLayout'
import { csvRow } from './csvFormat'
import { recordDownload } from './downloadHistory'
import { searchExport } from './exportSearch'
import { createExportFiles } from './exportFiles'

export const CSVCart = (statusCallback, finishCallback, setOnStop, productKeys, datestamp, errorCallback) => {
    return (dispatch, getState) => {
        if (productKeys == null || productKeys.length === 0) productKeys = ['src']

        const state = getState()
        const cart = state.get('cart').toJS()
        const checkedCart = cart.filter((v) => v.checked === true)
        const onFinish = (downloading, filename, partial = false) => {
            if (filename && !recordDownload('csv', filename, checkedCart, productKeys, false, { partial, ...output.stats() })) {
                errorCallback?.('Download saved, but it could not be added to history.')
            }
            finishCallback?.(downloading)
        }
        const startTime = Date.now()

        const tasks = []
        const abortController = new AbortController()
        let stopped = false

        const output = createExportFiles('csv', datestamp, 'csv', csvRow('filename', 'size', 'uri', 'download_url'))
        const layout = createArchiveLayout({ union: false })
        const append = (path, releaseId, size) => {
            const url = archiveDownloadUrl(path, releaseId)
            const destination = layout(path, releaseId, scriptItemPath(null, path))
            if (url && destination) {output.append(csvRow(destination.path, size, path, url))}
        }

        checkedCart.forEach((d) => {
            tasks.push(async () => {
                d.type === 'query' || d.type === 'directory' || d.type === 'regex'
                    ? await CSVQuery(
                          d.item,
                          productKeys,
                          append,
                          statusCallback,
                          startTime,
                          abortController,
                          d.type
                      )
                    : CSVImage(d.item, productKeys, append, statusCallback)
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

const CSVQuery = (
    item,
    productKeys,
    append,
    statusCallback,
    startTime,
    abortController,
    type
) => searchExport(
    item, productKeys, abortController.signal, '1m', false,
    (path, _filename, releaseId, size) => append(path, releaseId, size),
    (received, total) => {
        const elapsed = Date.now() - startTime
        sendStatus(statusCallback, null, null, null, null, received / total * 100,
            received, total, total, 0, elapsed, elapsed * (total / received - 1), 0)
    },
    type
)
const CSVImage = (item, productKeys, append, statusCallback) => {
    productKeys.forEach((key, idx) => {
        let path
        if (key === 'src') path = item.uri
        else path = getIn(item.related, [key, 'uri'])
        const size = getIn(item.related, [key, 'size']) ?? (key === 'src' ? item.size : undefined)

        if (path) {append(path, item.release_id, size)}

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
