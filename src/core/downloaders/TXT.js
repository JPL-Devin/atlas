// dispatch() these
import { getPDSUrl, getFilename, getIn } from '../utils'

import fileSaver from 'file-saver'
import { downloadFilename } from './archiveLayout'
import { recordDownload } from './downloadHistory'
import { searchExport } from './exportSearch'

// ======================= TXT =======================
const TXT_FILE_MAX_ROWS = 500000

let TXTRows = []

export const TXTCart = (statusCallback, finishCallback, setOnStop, productKeys, datestamp, errorCallback) => {
    return (dispatch, getState) => {
        if (productKeys == null || productKeys.length === 0) productKeys = ['src']

        const state = getState()
        const cart = state.get('cart').toJS()
        const checkedCart = cart.filter((v) => v.checked === true)
        const onFinish = (downloading, filename) => {
            if (filename && !recordDownload('txt', filename, checkedCart, productKeys, false)) {
                errorCallback?.('Download saved, but it could not be added to history.')
            }
            finishCallback?.(downloading)
        }
        const startTime = Date.now()

        const tasks = []
        const abortController = new AbortController()
        let stopped = false

        TXTRows = []

        checkedCart.forEach((d) => {
            tasks.push(async () => {
                d.type === 'query' || d.type === 'directory' || d.type === 'regex'
                    ? await TXTQuery(
                          d.item,
                          productKeys,
                          datestamp,
                          statusCallback,
                          startTime,
                          abortController
                      )
                    : TXTImage(d.item, productKeys, datestamp, statusCallback)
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
            if (!stopped) {createTXTFile(datestamp, onFinish)}
            else if (typeof finishCallback === 'function') finishCallback(false)
        }

        return callTasks().catch(() => {
            finishCallback?.(false)
            errorCallback?.('Could not prepare the download. Please try again.')
        })
    }
}

const TXTQuery = (
    item,
    productKeys,
    datestamp,
    statusCallback,
    startTime,
    abortController
) => searchExport(
    item, productKeys, abortController.signal, '1m', true,
    (path, filename, releaseId) => {
        const url = getPDSUrl(path, releaseId)
        if (!url) return
        TXTRows.push(url + '\n')
    },
    (received, total) => {
        const elapsed = Date.now() - startTime
        sendStatus(statusCallback, null, null, null, null, received / total * 100,
            received, total, total, 0, elapsed, elapsed * (total / received - 1), 0)
        if (TXTRows.length >= TXT_FILE_MAX_ROWS) createTXTFile(datestamp)
    }
)
const TXTImage = (item, productKeys, datestamp, statusCallback) => {
    productKeys.forEach((key, idx) => {
        let path
        if (key === 'src') path = item.uri
        else path = getIn(item.related, [key, 'uri'])
        if (path) {
            const filename = getFilename(path)
            const pdsUri = getPDSUrl(path, item.release_id)
            if (filename && pdsUri) TXTRows.push(`${pdsUri}\n`)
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

const createTXTFile = (datestamp, finishCallback) => {
    if (TXTRows.length == 0) {
        alert('Please select products to download.')
        return
    }

    const TXTStr = TXTRows.join('')
    TXTRows = []

    const blob = new Blob([TXTStr], { type: 'text/plain;charset=utf-8' })
    const filename = downloadFilename('txt', datestamp)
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
