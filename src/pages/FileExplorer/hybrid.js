import { ES_PATHS } from '../../core/constants'
import { getIn } from '../../core/utils'

export const mergeHybridBuckets = (volumeBuckets = [], bundleBuckets = []) => {
    const bundlesByKey = new Map(bundleBuckets.map((bucket) => [bucket.key, bucket]))
    const matchedBundleKeys = new Set()
    const merged = volumeBuckets.map((bucket) => {
        const bundle = bundlesByKey.get(bucket.key)
        if (!bundle) {
            return { ...bucket, type: 'volume' }
        }
        matchedBundleKeys.add(bucket.key)
        return {
            key: bucket.key,
            doc_count: bucket.doc_count + bundle.doc_count,
            type: 'hybrid',
        }
    })

    bundleBuckets.forEach((bucket) => {
        if (!matchedBundleKeys.has(bucket.key)) {
            merged.push({ ...bucket, type: 'bundle' })
        }
    })

    return merged.sort((a, b) =>
        String(a.key).localeCompare(String(b.key), undefined, { sensitivity: 'base' })
    )
}

export const normalizeHybridHits = (hits = []) =>
    hits.map((hit) => {
        const copies = {}
        const copyHits = hit?.inner_hits?.copies?.hits?.hits || []
        copyHits.forEach(({ _source: source }) => {
            const standard = source?.archive?.pds_standard
            if (standard === 'pds3' || standard === 'pds4') {
                copies[standard] = source
            }
        })

        if (!copies.pds3 && !copies.pds4) {
            return hit
        }

        return {
            ...hit,
            _source: {
                ...(copies.pds4 || copies.pds3),
                hybridCopies: copies,
            },
        }
    })

export const hybridStandards = (source) => {
    const copies = source?.hybridCopies
    if (!copies || typeof copies !== 'object') {
        return null
    }
    const standards = ['pds3', 'pds4'].filter((standard) => copies[standard])
    return standards.length > 0 ? standards : null
}

export const hybridCopyFields = (copies, standard) => {
    const copy = copies?.[standard]
    return {
        uri: copy?.uri,
        release_id: getIn(copy, ES_PATHS.archive.release_id) ?? undefined,
        size: getIn(copy, ES_PATHS.archive.size) ?? undefined,
    }
}

export const swapStandard = (uri, standard) =>
    typeof uri === 'string' ? uri.replace(/^atlas:pds[34]:/, `atlas:${standard}:`) : uri

export const buildFileExplorerPreview = (source, selectionItem, key) => ({
    ...(source?.archive || {}),
    ...(source?.pds4_label || {}),
    uri: selectionItem.uri,
    related: selectionItem.related,
    release_id: selectionItem.release_id,
    size: selectionItem.size,
    fs_type: selectionItem.type,
    hybridCopies: source?.hybridCopies,
    ...(selectionItem.hybridUris ? { hybridUris: selectionItem.hybridUris } : {}),
    ...(selectionItem.hybridCopyFields
        ? { hybridCopyFields: selectionItem.hybridCopyFields }
        : {}),
    key,
})
