import { ES_PATHS } from '../constants'
import { getFilename, getIn, getPDSUrl } from '../utils'

export const zipSearchPage = (data, productKeys, seen) => {
    const hits = data?.hits?.hits
    if (!Array.isArray(hits)) {return { files: [], done: true, failed: true }}
    const files = []
    for (const { _source: source } of hits) {
        for (const key of productKeys) {
            const path = getIn(source, key === 'src' ? ES_PATHS.source : ES_PATHS.related.concat([key, 'uri']))
            if (typeof path !== 'string' || seen?.has(path)) {continue}
            const releaseId = getIn(source, ES_PATHS.release_id)
            const name = getFilename(path)
            const url = getPDSUrl(path, releaseId)
            if (!name || !url) {continue}
            seen?.add(path)
            files.push({ name, url, path, releaseId })
        }
    }
    return { files, scrollId: data._scroll_id, done: !data._scroll_id || !hits.length }
}
