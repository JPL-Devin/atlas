import axios from 'axios'
import { domain, endpoints, ES_PATHS } from '../constants'
import { getFilename, getHeader, getIn } from '../utils'
import { folderDownloadQuery, inArchiveDirectory } from './archiveLayout'

export const isSearchFile = (source, filename) => {
    const fsType = getIn(source, ES_PATHS.archive.fs_type)
    return Boolean(filename && (fsType ? fsType !== 'directory' : filename.includes('.')))
}

export const downloadSearchScope = (item, type) => {
    const query = type === 'directory' ? folderDownloadQuery(item.uri) : item.query
    if (!query || typeof query !== 'object' || Array.isArray(query) || !Object.keys(query).length) {
        throw new Error('Missing download search scope')
    }
    return query
}

export const downloadSearchFilter = 'filter_path=hits.hits._source,hits.total,_scroll_id,timed_out,_shards.failed,_shards.failures'

export const searchPageHits = (data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.error != null ||
        data.timed_out === true || data._shards?.failed > 0 || data._shards?.failures?.length > 0) {return null}
    const hits = data.hits?.hits
    if (hits === undefined) {return []}
    return Array.isArray(hits) ? hits : null
}

export async function scrollExportPages(firstPage, nextPage, onPage, signal) {
    try {
        let page = await firstPage()
        while (!signal.aborted) {
            const hits = searchPageHits(page?.data)
            if (!hits) {throw new Error('Unexpected search response')}
            if (!hits.length) {return}
            onPage(hits, page.data.hits.total)
            if (signal.aborted || !page.data._scroll_id) {return}
            page = await nextPage(page.data._scroll_id)
        }
    } catch (error) {
        if (!signal.aborted) {throw error}
    }
}

export const searchExport = async (item, productKeys, signal, timeout, dedupe, onProduct, onProgress, type) => {
    const query = {
        query: downloadSearchScope(item, type),
        size: 5000,
        sort: [{ uri: 'desc', [ES_PATHS.release_id.join('.')]: 'desc' }],
        _source: ['uri', ES_PATHS.release_id.join('.'), ES_PATHS.related.join('.'), ES_PATHS.archive.fs_type.join('.'), ES_PATHS.archive.size.join('.')],
    }
    const options = { ...getHeader(), signal, validateStatus: (status) => status >= 200 && status < 300 }
    const seen = new Set()
    let received = 0
    return scrollExportPages(
        () => axios.post(`${domain}${endpoints.search}?scroll=${timeout}&${downloadSearchFilter}`, query, options),
        (scrollId) => axios.post(`${domain}${endpoints.scroll}?${downloadSearchFilter}`, { scroll: timeout, scroll_id: scrollId }, options),
        (hits, reportedTotal) => {
            received += hits.length
            for (const { _source: source } of hits) {
                for (const key of productKeys) {
                    const path = getIn(source, key === 'src' ? ES_PATHS.source : ES_PATHS.related.concat([key, 'uri']))
                    if (typeof path !== 'string') {continue}
                    const filename = getFilename(path)
                    if (!isSearchFile(source, filename) ||
                        (type === 'directory' && !inArchiveDirectory(item.uri, path)) ||
                        (dedupe && seen.has(path))) {continue}
                    if (dedupe) {seen.add(path)}
                    const size = getIn(source, ES_PATHS.related.concat([key, 'size'])) ??
                        (key === 'src' ? getIn(source, ES_PATHS.archive.size) : undefined)
                    onProduct(path, filename, getIn(source, ES_PATHS.release_id), size)
                }
            }
            onProgress(received, Math.max(received, reportedTotal?.value ?? reportedTotal ?? item.total ?? 0))
        },
        signal
    )
}
