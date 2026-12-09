// dispatch() these
import { getPDSUrl, getFilename, getIn } from '../utils'

import { recordDownload } from './downloadHistory'
import { searchExport } from './exportSearch'
import { createExportFiles } from './exportFiles'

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

        const output = createExportFiles('txt', datestamp)

        checkedCart.forEach((d) => {
            tasks.push(async () => {
                d.type === 'query' || d.type === 'directory' || d.type === 'regex'
                    ? await TXTQuery(
                          d.item,
                          productKeys,
                          output.append,
                          statusCallback,
                          startTime,
                          abortController
                      )
                    : TXTImage(d.item, productKeys, output.append, statusCallback)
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
                finishCallback?.(false)
                return
            }
            const filename = output.finish()
            if (!filename) errorCallback?.('No matching products to download.')
            onFinish(false, filename)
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
    append,
    statusCallback,
    startTime,
    abortController
) => searchExport(
    item, productKeys, abortController.signal, '1m', true,
    (path, filename, releaseId) => {
        const url = getPDSUrl(path, releaseId)
        if (!url) return
        append(url + '\n')
    },
    (received, total) => {
        const elapsed = Date.now() - startTime
        sendStatus(statusCallback, null, null, null, null, received / total * 100,
            received, total, total, 0, elapsed, elapsed * (total / received - 1), 0)
    }
)
const TXTImage = (item, productKeys, append, statusCallback) => {
    productKeys.forEach((key, idx) => {
        let path
        if (key === 'src') path = item.uri
        else path = getIn(item.related, [key, 'uri'])
        if (path) {
            const filename = getFilename(path)
            const pdsUri = getPDSUrl(path, item.release_id)
            if (filename && pdsUri) append(`${pdsUri}\n`)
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
