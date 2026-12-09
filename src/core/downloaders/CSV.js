// dispatch() these
import { getPDSUrl, getFilename, getIn } from '../utils'

import fileSaver from 'file-saver'
import { downloadFilename } from './archiveLayout'
import { csvRow } from './csvFormat'
import { recordDownload } from './downloadHistory'
import { searchExport } from './exportSearch'

// ======================= CSV =======================
const CSV_FILE_MAX_ROWS = 500000

let CSVRows = []

export const CSVCart = (statusCallback, finishCallback, setOnStop, productKeys, datestamp, errorCallback) => {
    return (dispatch, getState) => {
        if (productKeys == null || productKeys.length === 0) productKeys = ['src']

        const state = getState()
        const cart = state.get('cart').toJS()
        const checkedCart = cart.filter((v) => v.checked === true)
        const onFinish = (downloading, filename) => {
            if (filename && !recordDownload('csv', filename, checkedCart, productKeys, false)) {
                errorCallback?.('Download saved, but it could not be added to history.')
            }
            finishCallback?.(downloading)
        }
        const startTime = Date.now()

        const tasks = []
        const abortController = new AbortController()
        let stopped = false

        CSVRows = [csvRow('filename', 'size', 'uri', 'download_url')]

        checkedCart.forEach((d) => {
            tasks.push(async () => {
                d.type === 'query' || d.type === 'directory' || d.type === 'regex'
                    ? await CSVQuery(
                          d.item,
                          productKeys,
                          datestamp,
                          statusCallback,
                          startTime,
                          abortController
                      )
                    : CSVImage(d.item, productKeys, datestamp, statusCallback)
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
            if (!stopped) {createCSVFile(datestamp, onFinish)}
            else if (typeof finishCallback === 'function') finishCallback(false)
        }

        return callTasks().catch(() => {
            finishCallback?.(false)
            errorCallback?.('Could not prepare the download. Please try again.')
        })
    }
}

const CSVQuery = (
    item,
    productKeys,
    datestamp,
    statusCallback,
    startTime,
    abortController
) => searchExport(
    item, productKeys, abortController.signal, '1m', true,
    (path, filename, releaseId, size) => {
        const url = getPDSUrl(path, releaseId)
        if (!url) return
        CSVRows.push(csvRow(filename, size, path, url))
    },
    (received, total) => {
        const elapsed = Date.now() - startTime
        sendStatus(statusCallback, null, null, null, null, received / total * 100,
            received, total, total, 0, elapsed, elapsed * (total / received - 1), 0)
        if (CSVRows.length >= CSV_FILE_MAX_ROWS) createCSVFile(datestamp)
    }
)
const CSVImage = (item, productKeys, datestamp, statusCallback) => {
    productKeys.forEach((key, idx) => {
        let path
        if (key === 'src') path = item.uri
        else path = getIn(item.related, [key, 'uri'])
        const size = getIn(item.related, [key, 'size'], null)

        if (path) {
            const filename = getFilename(path)
            const pdsUri = getPDSUrl(path, item.release_id)
            if (filename && pdsUri) CSVRows.push(csvRow(filename, size, path, pdsUri))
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

const createCSVFile = (datestamp, finishCallback) => {
    if (CSVRows.length == 0) {
        alert('Please select products to download.')
        return
    }

    const CSVStr = CSVRows.join('')
    CSVRows = []

    const blob = new Blob([CSVStr], { type: 'text/plain;charset=utf-8' })
    const filename = downloadFilename('csv', datestamp)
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
