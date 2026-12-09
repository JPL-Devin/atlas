// dispatch() these
import axios from 'axios'

import { domain, endpoints, ES_PATHS } from '../constants'
import { getHeader, getPDSUrl, getFilename, getIn } from '../utils'
import { archiveScriptLine, createArchiveLayout, downloadFilename, itemProductUri, scriptExtension, scriptItemDirectory, scriptProductKeys } from './archiveLayout'
import { recordDownload } from './downloadHistory'

import fileSaver from 'file-saver'

// ======================= CURL =======================
const CURL_FILE_MAX_ROWS = 500000

let CURLRows = []

const addRow = (stamp, path, url, layout, releaseId, destination) => {
    const result = layout ? layout(path, releaseId) : { path: destination }
    if (!result || result.duplicate) return
    const batch = scriptExtension('curl', Boolean(layout), window.navigator.userAgent) === 'bat'
    const line = archiveScriptLine('curl', stamp, result.path, url, { batch })
    if (line) CURLRows.push(line)
}

export const CURLCart = (statusCallback, finishCallback, setOnStop, productKeys, datestamp, union = false) => {
    return (dispatch, getState) => {
        if (productKeys == null || productKeys.length === 0) productKeys = ['src']

        const state = getState()
        const cart = state.get('cart').toJS()
        const checkedCart = cart.filter((v) => v.checked === true)
        const onFinish = (downloading, filename) => {
            recordDownload('curl', filename, checkedCart, productKeys, union)
            finishCallback?.(downloading)
        }
        const startTime = Date.now()

        const tasks = []
        const abortController = new AbortController()
        let stopped = false
        const layout = union ? createArchiveLayout() : null

        CURLRows = []

        checkedCart.forEach((d) => {
            tasks.push(async () => {
                d.type === 'query' || d.type === 'directory' || d.type === 'regex'
                    ? await CURLQuery(
                          d.item,
                          productKeys,
                          d.type === 'directory',
                          datestamp,
                          statusCallback,
                          finishCallback,
                          setOnStop,
                          startTime,
                          abortController,
                          layout
                      )
                    : CURLImage(d.item, productKeys, datestamp, statusCallback, layout)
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
            if (!stopped) {createCURLFile(datestamp, onFinish, union)}
            else if (typeof finishCallback === 'function') finishCallback(false)
        }

        callTasks().catch(() => finishCallback?.(false))
    }
}

const CURLQuery = (
    item,
    productKeys,
    keepFolderStructure,
    datestamp,
    statusCallback,
    finishCallback,
    setOnStop,
    startTime,
    abortController,
    layout
) => {
    return new Promise((resolve, reject) => {
        let totalReceived = 0
        let dsl = {
            query: item.query,
            size: 5000,
            sort: [{ ['uri']: 'desc', [ES_PATHS.release_id.join('.')]: 'desc' }],
            _source: [
                'uri',
                ES_PATHS.release_id.join('.'),
                ES_PATHS.related.join('.'),
                ES_PATHS.archive.fs_type.join('.'),
            ],
        }
        const stopped = () => abortController.signal.aborted

        sendStatus(
            statusCallback,
            null,
            null,
            null,
            null,
            (totalReceived / item.total) * 100,
            totalReceived,
            item.total,
            item.total,
            0,
            Date.now() - startTime,
            ((Date.now() - startTime) * item.total) / totalReceived - (Date.now() - startTime),
            0
        )

        productKeys = scriptProductKeys(productKeys, keepFolderStructure)

        const filter_path = 'filter_path=hits.hits._source,hits.total,_scroll_id'

        axios
            .post(`${domain}${endpoints.search}?scroll=1m&${filter_path}`, dsl, {
                ...getHeader(),
                signal: abortController.signal,
            })
            .then((res) => scroll(res))
            .then((s) => {
                resolve()
            })
            .catch((err) => {
                if (axios.isCancel(err) || err?.name === 'CanceledError' || err?.name === 'AbortError') {
                    resolve()
                    return
                }
                console.error('ES Download Error')
                console.dir(err)
            })

        const scroll = (res) => {
            if (stopped() || !res?.data?.hits) {
                if (!stopped() && typeof finishCallback === 'function') {
                    finishCallback(false)
                }
                resolve()
                return
            }

            totalReceived += res.data.hits.hits.length
            sendStatus(
                statusCallback,
                null,
                null,
                null,
                null,
                (totalReceived / item.total) * 100,
                totalReceived,
                item.total,
                item.total,
                0,
                Date.now() - startTime,
                ((Date.now() - startTime) * item.total) / totalReceived - (Date.now() - startTime),
                0
            )
            res.data.hits.hits.forEach((r) => {
                productKeys.forEach((key) => {
                    let path
                    if (key === 'src') path = getIn(r._source, ES_PATHS.source)
                    else path = getIn(r._source, ES_PATHS.related.concat([key, 'uri']))
                    if (path) {
                        // Do no try downloading dirs
                        // Make sure a . exists in the final part
                        const fs_type = getIn(r._source, ES_PATHS.archive.fs_type)
                        if (fs_type == null) {
                            const pathSplit = path.split('/')
                            if (pathSplit[pathSplit.length - 1].indexOf('.') == null) return
                        } else if (fs_type === 'directory') return

                        const release_id = getIn(r._source, ES_PATHS.release_id)
                        let filename = getFilename(path)

                        const filepath = scriptItemDirectory(keepFolderStructure ? item.uri : null, path, filename)

                        const pdsUri = getPDSUrl(path, release_id)
                        if (filename && pdsUri) addRow(datestamp, path, pdsUri, layout, release_id, filepath + filename)
                    }
                })
            })
            if (CURLRows.length >= CURL_FILE_MAX_ROWS) {createCURLFile(datestamp, undefined, Boolean(layout))}

            if (totalReceived < item.total) {
                return axios
                    .post(
                        `${domain}${endpoints.scroll}?&${filter_path}`,
                        {
                            scroll: '1m',
                            scroll_id: res.data._scroll_id,
                        },
                        {
                            ...getHeader(),
                            signal: abortController.signal,
                        }
                    )
                    .then((response) => {
                        return scroll(response)
                    })
                    .catch((err) => {
                        if (axios.isCancel(err) || err?.name === 'CanceledError' || err?.name === 'AbortError') {
                            resolve()
                            return
                        }
                        console.log(err)
                        reject(err)
                    })
            }
        }
    })
}
const CURLImage = (item, productKeys, datestamp, statusCallback, layout) => {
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

const createCURLFile = (datestamp, finishCallback, union) => {
    if (CURLRows.length == 0) {
        alert('Please select products to download.')
        finishCallback?.(false)
        return
    }

    const fileExtension = scriptExtension('curl', union, window.navigator.userAgent)
    const header = fileExtension === 'bat' ? '@echo off\r\nsetlocal DisableDelayedExpansion\r\n' : ''
    const CURLStr = header + CURLRows.join('')
    CURLRows = []

    const blob = new Blob([CURLStr], { type: 'text/plain;charset=utf-8' })
    const filename = downloadFilename('curl', datestamp, fileExtension)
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
