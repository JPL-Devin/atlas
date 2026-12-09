import axios from 'axios'
import { domain, endpoints, ES_PATHS } from '../constants'
import { getFilename, getHeader, getIn } from '../utils'

export async function scrollExportPages(firstPage, nextPage, onPage, signal) {
    try {
        let page = await firstPage()
        while (!signal.aborted) {
            const hits = page?.data?.hits?.hits
            if (!Array.isArray(hits)) {throw new Error('Unexpected search response')}
            if (!hits.length) {return}
            onPage(hits, page.data.hits.total)
            if (signal.aborted || !page.data._scroll_id) {return}
            page = await nextPage(page.data._scroll_id)
        }
    } catch (error) {
        if (!signal.aborted) {throw error}
    }
}

export const searchExport = (item, productKeys, signal, timeout, dedupe, onProduct, onProgress) => {
    const query = {
        query: item.query,
        size: 5000,
        sort: [{ uri: 'desc', [ES_PATHS.release_id.join('.')]: 'desc' }],
        _source: ['uri', ES_PATHS.release_id.join('.'), ES_PATHS.related.join('.'), ES_PATHS.archive.fs_type.join('.')],
    }
    const filter = 'filter_path=hits.hits._source,hits.total,_scroll_id'
    const options = { ...getHeader(), signal, validateStatus: (status) => status >= 200 && status < 300 }
    const seen = new Set()
    let received = 0
    return scrollExportPages(
        () => axios.post(`${domain}${endpoints.search}?scroll=${timeout}&${filter}`, query, options),
        (scrollId) => axios.post(`${domain}${endpoints.scroll}?${filter}`, { scroll: timeout, scroll_id: scrollId }, options),
        (hits, reportedTotal) => {
            received += hits.length
            for (const { _source: source } of hits) {
                const fsType = getIn(source, ES_PATHS.archive.fs_type)
                if (fsType === 'directory') {continue}
                for (const key of productKeys) {
                    const path = getIn(source, key === 'src' ? ES_PATHS.source : ES_PATHS.related.concat([key, 'uri']))
                    if (typeof path !== 'string') {continue}
                    const filename = getFilename(path)
                    if (!filename || (!fsType && !filename.includes('.')) || (dedupe && seen.has(path))) {continue}
                    if (dedupe) {seen.add(path)}
                    onProduct(path, filename, getIn(source, ES_PATHS.release_id), getIn(source, ES_PATHS.related.concat([key, 'size'])))
                }
            }
            onProgress(received, Math.max(received, reportedTotal?.value ?? reportedTotal ?? item.total ?? 0))
        },
        signal
    )
}
