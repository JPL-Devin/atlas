import { useEffect, useState } from 'react'
import axios from 'axios'

import { domain, endpoints, ES_PATHS } from '../../core/constants'
import { getHeader } from '../../core/utils'

const releaseField = ES_PATHS.release_id.join('.')
const relatedField = ES_PATHS.related.join('.')

export default function useArchiveRelated(uri, release, indexedRelated) {
    const [result, setResult] = useState(null)

    useEffect(() => {
        if (!uri) {return undefined}
        const controller = new AbortController()
        const stem = uri.replaceAll('/', '\\/').replaceAll(':', '\\:').replace(/\.[^/.]+$/, '')
        const dsl = {
            query: {
                bool: {
                    must: [
                        { query_string: { query: `${stem}.*`, default_field: '*uri' } },
                        { exists: { field: 'gather.common' } },
                    ],
                },
            },
            size: 1,
            _source: ['uri', 'gather.common.instrument', relatedField, releaseField],
            sort: [{ [releaseField]: 'desc' }],
            collapse: { field: 'uri' },
        }

        axios.post(`${domain}${endpoints.search}`, dsl, { ...getHeader(), signal: controller.signal })
            .then(({ data }) => {
                if (!controller.signal.aborted) {
                    setResult({ uri, release, source: data?.hits?.hits?.[0]?._source })
                }
            })
            .catch(() => {})
        return () => controller.abort()
    }, [uri, release])

    if (!uri) {return null}
    const source = result?.uri === uri && result.release === release ? result.source : null
    return source || (indexedRelated ? {
        release_id_num: release,
        gather: { pds_archive: { related: indexedRelated } },
    } : null)
}
