import { ES_PATHS } from '../constants'
import { getFilename, getIn } from '../utils'
import { isSearchFile, searchPageHits } from './exportSearch'
import { archiveDownloadUrl, inArchiveDirectory } from './archiveLayout'

export const zipSearchPage = (data, productKeys, seen, directoryUri) => {
    const hits = searchPageHits(data)
    if (!hits) {return { files: [], done: true, failed: true }}
    const files = []
    for (const { _source: source } of hits) {
        for (const key of productKeys) {
            const path = getIn(source, key === 'src' ? ES_PATHS.source : ES_PATHS.related.concat([key, 'uri']))
            if (typeof path !== 'string' || seen?.has(path)) {continue}
            const releaseId = getIn(source, ES_PATHS.release_id)
            const name = getFilename(path)
            const url = archiveDownloadUrl(path, releaseId)
            if (!isSearchFile(source, name) || !url || (directoryUri && !inArchiveDirectory(directoryUri, path))) {continue}
            seen?.add(path)
            files.push({ name, url, path, releaseId })
        }
    }
    return { files, scrollId: data._scroll_id, done: !data._scroll_id || !hits.length }
}
