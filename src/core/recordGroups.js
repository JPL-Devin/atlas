import { ES_PATHS } from './constants'
import { getIn } from './utils'
import mars2020FilenameSpec from '../config/filenames/mars_2020.json'

export const GROUP_FETCH_SIZE = 600

export const SIS_CATEGORY_ORDER = [
    'EDR',
    'FDR',
    'Radiometric',
    'Color',
    'Correlation',
    'XYZ',
    'Range',
    'Surface Normal',
    'Slope',
    'Reachability',
    'Roughness',
    'Goodness',
    'Miscellaneous',
    'Other',
]

export const SIS_CATEGORY_DESCRIPTIONS = {
    EDR: 'Experiment Data Records — raw or decompanded images as downlinked from the spacecraft before radiometric calibration (M20 Camera SIS §17).',
    FDR: 'Full Data Records — reassembled full-frame images combining subframes or tiles prior to higher-level calibration.',
    Radiometric: 'Radiometrically calibrated images corrected for flat-field, dark current, and radiance or I/F reflectance units.',
    Color: 'Color-corrected and white-balanced RGB products derived from Bayer-pattern or multi-filter observations.',
    Correlation: 'Stereo correlation products including disparity maps and sub-pixel match outputs between left and right stereo pairs.',
    XYZ: '3D surface coordinate maps giving X, Y, Z positions in rover or site coordinates for each stereo-matched pixel.',
    Range: 'Distance maps measuring the range from the camera or rover to each point on the Martian surface.',
    'Surface Normal': 'Unit surface normal vector maps (U, V, W) describing local terrain orientation at each pixel.',
    Slope: 'Terrain slope maps derived from 3D surface geometry for rover traversability and science analysis.',
    Reachability: 'Robotic arm reachability maps indicating where the turret instruments can safely contact the surface.',
    Roughness: 'Surface roughness maps quantifying local height variation for mobility and instrument placement.',
    Goodness: 'Goodness-of-fit and quality assessment maps evaluating stereo and robotic-arm placement reliability.',
    Miscellaneous: 'Supporting masks, shadow maps, angle maps, and mosaic bookkeeping products.',
    Other: 'Additional Mars 2020 products outside the primary camera SIS Table 17-2 categories.',
}

export function getSisCategoryDescription(category) {
    return SIS_CATEGORY_DESCRIPTIONS[category] || SIS_CATEGORY_DESCRIPTIONS.Other
}

// Primary end-user products per M2020 Camera Data Products SIS (JPL D-99960, Table 17-1 / 17-2).
export const SIS_PRIMARY_PRODUCT_TYPES = new Set([
    'EDR',
    'EBY',
    'FDR',
    'RAD',
    'RAS',
    'IOF',
    'IOI',
    'CWG',
    'CSG',
    'CPG',
    'DSP',
    'XYZ',
    'XYM',
    'RNG',
    'UVW',
    'SLP',
    'ARM',
    'RUF',
    'GUN',
])

const GEOMETRY_CODES = {
    _: 'raw',
    L: 'linearized',
    T: 'trapezoid',
    U: 'uncorrected',
}

const GEOMETRY_LABELS = {
    raw: 'Raw',
    linearized: 'Linearized',
    trapezoid: 'Trapezoid',
    uncorrected: 'Uncorrected',
}

const M20_SINGLE_FRAME_RE = /^[A-Z0-9_]{54}\.[A-Za-z0-9]{3}$/

const first = (value) => (Array.isArray(value) ? value[0] : value)

function buildProductTypeCatalog() {
    const map = new Map()
    const segment = (mars2020FilenameSpec?.segments || []).find(
        (seg) => String(seg?.label || '').toLowerCase() === 'product type'
    )
    const values = segment?.values || {}
    for (const [code, entry] of Object.entries(values)) {
        const rawMeaning = typeof entry === 'string' ? entry : entry?.meaning || ''
        const description = typeof entry === 'object' ? entry?.description || '' : ''
        const sepIdx = rawMeaning.indexOf(' — ')
        let category = 'Other'
        let shortName = rawMeaning
        if (sepIdx > 0) {
            const candidate = rawMeaning.slice(0, sepIdx).trim()
            if (SIS_CATEGORY_ORDER.includes(candidate)) {
                category = candidate
                shortName = rawMeaning.slice(sepIdx + 3).trim()
            }
        }
        map.set(code.toUpperCase(), {
            code: code.toUpperCase(),
            category,
            shortName: shortName || code.toUpperCase(),
            description,
            isPrimary: SIS_PRIMARY_PRODUCT_TYPES.has(code.toUpperCase()),
        })
    }
    return map
}

const PRODUCT_TYPE_CATALOG = buildProductTypeCatalog()

function buildGeometryDescriptionMap() {
    const map = {}
    const segment = (mars2020FilenameSpec?.segments || []).find(
        (seg) => String(seg?.label || '').toLowerCase() === 'geometry'
    )
    const values = segment?.values || {}
    for (const [code, key] of Object.entries(GEOMETRY_CODES)) {
        if (values[code]) {
            map[key] = values[code]
        }
    }
    return map
}

const GEOMETRY_DESCRIPTIONS = buildGeometryDescriptionMap()

export function getGeometryDescription(geometry) {
    return GEOMETRY_DESCRIPTIONS[geometry] || ''
}

export function getProductTypeMeta(productType) {
    const code = String(productType || '').trim().toUpperCase()
    if (!code) {
        return {
            code: 'UNKNOWN',
            category: 'Other',
            shortName: 'Unknown product type',
            description: '',
            isPrimary: false,
        }
    }
    return (
        PRODUCT_TYPE_CATALOG.get(code) || {
            code,
            category: 'Other',
            shortName: code,
            description: '',
            isPrimary: SIS_PRIMARY_PRODUCT_TYPES.has(code),
        }
    )
}

export function getGeometryLabel(geometry) {
    return GEOMETRY_LABELS[geometry] || geometry || 'Raw'
}

// Parse geometry, thumbnail flag, and SIS §19.3 last-8-char sort key from M20 single-frame filenames.
export function parseM20FilenameTraits(filename) {
    const name = String(filename || '').trim()
    if (!M20_SINGLE_FRAME_RE.test(name)) {
        return {
            geometry: 'raw',
            isThumbnailFromName: false,
            sortKey: name.slice(-12),
        }
    }
    const stem = name.slice(0, 54)
    const geomChar = stem.charAt(26)
    const thumbChar = stem.charAt(27)
    return {
        geometry: GEOMETRY_CODES[geomChar] || 'raw',
        isThumbnailFromName: thumbChar === 'T',
        sortKey: stem.slice(-8),
    }
}

// Split an M20 single-frame filename so product type (pos 24-26) and geometry (pos 27) can be highlighted.
export function splitM20FilenameHighlight(filename) {
    const name = String(filename || '').trim()
    if (!M20_SINGLE_FRAME_RE.test(name)) {
        return null
    }
    return {
        prefix: name.slice(0, 23),
        productType: name.slice(23, 26),
        geometry: name.slice(26, 27),
        thumbnail: name.slice(27, 28),
        suffix: name.slice(28),
    }
}

export function isMars2020Record(recordData) {
    const mission = first(getIn(recordData, ES_PATHS.mission))
    return String(mission || '').toLowerCase() === 'mars_2020'
}

export function getRecordGroupId(recordData) {
    if (!isMars2020Record(recordData)) {
        return null
    }
    const groupId = first(getIn(recordData, ES_PATHS.group_id))
    return typeof groupId === 'string' && groupId.trim() ? groupId.trim() : null
}

export function getGroupQuery(groupId) {
    if (!groupId || typeof groupId !== 'string') {
        return null
    }
    return {
        size: GROUP_FETCH_SIZE,
        track_total_hits: true,
        sort: [{ [ES_PATHS.release_id.join('.')]: 'desc' }],
        collapse: {
            field: ES_PATHS.uri.join('.'),
        },
        query: {
            bool: {
                filter: [
                    { term: { 'gather.common.mission': 'mars_2020' } },
                    { term: { 'gather.ancillary.group_id': groupId } },
                ],
            },
        },
        _source: [
            'uri',
            'release_id_num',
            'archive.size',
            'gather.common.mission',
            'gather.common.product_type',
            'gather.common.instrument',
            'gather.common.kind',
            'gather.pds_archive.file_name',
            'gather.pds_archive.bundle_id',
            'gather.pds_archive.related',
            'gather.ancillary.group_id',
            'gather.ancillary.eye_type',
            'gather.ancillary.color_filter',
            'gather.ancillary.downsample',
            'gather.ancillary.producer',
        ],
    }
}

export function normalizeGroupSource(source) {
    if (!source || typeof source !== 'object') {
        return null
    }
    const uri = getIn(source, ES_PATHS.uri)
    if (!uri) {
        return null
    }
    const filename = first(getIn(source, ES_PATHS.file_name)) || uri.split('/').pop() || ''
    const rawProductType = first(getIn(source, ES_PATHS.product_type))
    const meta = getProductTypeMeta(rawProductType)
    const traits = parseM20FilenameTraits(filename)
    const kind = String(first(getIn(source, ['gather', 'common', 'kind'])) || '').toLowerCase()
    const rawEye = String(first(getIn(source, ES_PATHS.eye_type)) || '').toLowerCase()
    const eye = rawEye || 'mono'
    const colorFilter = first(getIn(source, ['gather', 'ancillary', 'color_filter'])) || null
    const downsample = first(getIn(source, ['gather', 'ancillary', 'downsample']))
    const bundleId = first(getIn(source, ES_PATHS.pds_archive.bundle_id)) || null
    const size = getIn(source, ES_PATHS.archive.size)
    const releaseId = getIn(source, ES_PATHS.release_id)
    const related = getIn(source, ES_PATHS.related) || null

    return {
        uri,
        filename,
        productType: meta.code,
        category: meta.category,
        shortName: meta.shortName,
        description: meta.description,
        isPrimary: meta.isPrimary,
        eye,
        geometry: traits.geometry,
        isThumbnail: kind === 'thumbnail' || traits.isThumbnailFromName,
        colorFilter,
        downsample: downsample != null ? Number(downsample) : null,
        bundleId,
        size: typeof size === 'number' ? size : null,
        releaseId,
        related,
        sortKey: traits.sortKey,
    }
}

function toReleaseOrder(releaseId) {
    const num = Number(releaseId)
    return Number.isFinite(num) ? num : -Infinity
}

export function normalizeGroupHits(hits, currentRecordData) {
    const byUri = new Map()
    const sources = [
        ...(currentRecordData ? [currentRecordData] : []),
        ...(hits || []).map((h) => h?._source),
    ]
    for (const source of sources) {
        const item = normalizeGroupSource(source)
        if (!item) {
            continue
        }
        const existing = byUri.get(item.uri)
        if (!existing || toReleaseOrder(item.releaseId) > toReleaseOrder(existing.releaseId)) {
            byUri.set(item.uri, item)
        }
    }
    return [...byUri.values()]
}

export function compareGroupItems(a, b) {
    const catA = SIS_CATEGORY_ORDER.indexOf(a.category)
    const catB = SIS_CATEGORY_ORDER.indexOf(b.category)
    const normCatA = catA === -1 ? SIS_CATEGORY_ORDER.length : catA
    const normCatB = catB === -1 ? SIS_CATEGORY_ORDER.length : catB
    if (normCatA !== normCatB) {
        return normCatA - normCatB
    }
    if (a.isPrimary !== b.isPrimary) {
        return a.isPrimary ? -1 : 1
    }
    if (a.productType !== b.productType) {
        return a.productType.localeCompare(b.productType)
    }
    if (a.eye !== b.eye) {
        return a.eye.localeCompare(b.eye)
    }
    if (a.geometry !== b.geometry) {
        // SIS §19.2: Raw geometry is preferred over linearized when both exist.
        if (a.geometry === 'raw') {
            return -1
        }
        if (b.geometry === 'raw') {
            return 1
        }
        return a.geometry.localeCompare(b.geometry)
    }
    return b.sortKey.localeCompare(a.sortKey)
}

export function getAvailableEyes(items) {
    const eyes = new Set()
    for (const item of items || []) {
        if (item?.eye && item.eye !== 'mono') {
            eyes.add(item.eye)
        }
    }
    const order = ['left', 'right', 'anaglyph', 'colorglyph']
    return [...eyes].sort((a, b) => {
        const ia = order.indexOf(a)
        const ib = order.indexOf(b)
        if (ia !== -1 && ib !== -1) {
            return ia - ib
        }
        if (ia !== -1) {
            return -1
        }
        if (ib !== -1) {
            return 1
        }
        return a.localeCompare(b)
    })
}

export function getAvailableGeometries(items) {
    const geoms = new Set()
    for (const item of items || []) {
        if (item?.geometry) {
            geoms.add(item.geometry)
        }
    }
    const order = ['raw', 'linearized', 'trapezoid', 'uncorrected']
    return [...geoms].sort((a, b) => {
        const ia = order.indexOf(a)
        const ib = order.indexOf(b)
        if (ia !== -1 && ib !== -1) {
            return ia - ib
        }
        if (ia !== -1) {
            return -1
        }
        if (ib !== -1) {
            return 1
        }
        return a.localeCompare(b)
    })
}

function getFilenameEyeRank(item) {
    if (item?.eye === 'left') {
        return 0
    }
    if (item?.eye === 'right') {
        return 1
    }
    const name = String(item?.filename || '')
    if (M20_SINGLE_FRAME_RE.test(name)) {
        const ch = name[1]
        if (ch === 'L') {
            return 0
        }
        if (ch === 'R') {
            return 1
        }
    }
    return 2
}

function compareBucketInstances(a, b) {
    const sortDiff = b.sortKey.localeCompare(a.sortKey)
    if (sortDiff !== 0) {
        return sortDiff
    }
    const eyeDiff = getFilenameEyeRank(a) - getFilenameEyeRank(b)
    if (eyeDiff !== 0) {
        return eyeDiff
    }
    return a.filename.localeCompare(b.filename)
}

// Filter and deduplicate by (productType, eye, geometry, isThumbnail), keeping the best SIS §19.3 instance.
export function groupAndDeduplicateProducts(
    items,
    { eye = 'all', geometry = 'all', includeThumbnails = false, currentUri = null, search = '' } = {}
) {
    const q = String(search || '').trim().toLowerCase()
    const buckets = new Map()

    for (const item of items || []) {
        if (!includeThumbnails && item.isThumbnail && item.uri !== currentUri) {
            continue
        }
        if (eye !== 'all' && item.eye !== eye) {
            continue
        }
        if (geometry !== 'all' && item.geometry !== geometry) {
            continue
        }
        if (q) {
            const haystack = `${item.productType} ${item.shortName} ${item.category} ${item.filename}`.toLowerCase()
            if (!haystack.includes(q)) {
                continue
            }
        }
        const key = `${item.productType}|${item.eye}|${item.geometry}|${item.isThumbnail ? 'T' : 'N'}`
        const existing = buckets.get(key)
        if (!existing) {
            buckets.set(key, { best: item, instances: [item] })
        } else {
            existing.instances.push(item)
            if (item.uri === currentUri) {
                existing.best = item
            } else if (
                existing.best.uri !== currentUri &&
                compareBucketInstances(item, existing.best) < 0
            ) {
                existing.best = item
            }
        }
    }

    const result = [...buckets.entries()].map(([bucketKey, { best, instances }]) => {
        const sortedInstances = [...instances].sort(compareBucketInstances)
        return {
            ...best,
            bucketKey,
            instanceCount: sortedInstances.length,
            instances: sortedInstances,
        }
    })

    return result.sort(compareGroupItems)
}

// Split a filename into contiguous runs marking characters that differ from peer filenames.
export function splitFilenameByDiff(filename, peerFilenames) {
    const name = String(filename || '')
    const peers = (peerFilenames || []).map((p) => String(p || '')).filter(Boolean)
    if (!name || peers.length <= 1) {
        return name ? [{ text: name, diff: false }] : []
    }
    const runs = []
    for (let i = 0; i < name.length; i += 1) {
        const ch = name[i]
        const differs = peers.some((peer) => peer[i] !== ch)
        const last = runs[runs.length - 1]
        if (last && last.diff === differs) {
            last.text += ch
        } else {
            runs.push({ text: ch, diff: differs })
        }
    }
    return runs
}

// Find the closest matching product in the target eye (same productType & geometry if possible).
export function findBestProductForEye(items, currentItem, targetEye) {
    if (!currentItem || !targetEye || !items?.length) {
        return null
    }
    const candidates = items.filter(
        (item) => item.eye === targetEye && item.isThumbnail === currentItem.isThumbnail
    )
    if (candidates.length === 0) {
        return null
    }
    const exactTypeAndGeom = candidates.filter(
        (item) =>
            item.productType === currentItem.productType &&
            item.geometry === currentItem.geometry
    )
    if (exactTypeAndGeom.length > 0) {
        return exactTypeAndGeom.sort((a, b) => b.sortKey.localeCompare(a.sortKey))[0]
    }
    const sameType = candidates.filter((item) => item.productType === currentItem.productType)
    if (sameType.length > 0) {
        return sameType.sort(compareGroupItems)[0]
    }
    return candidates.sort(compareGroupItems)[0]
}

export function buildCartPayload(item) {
    const related = item?.related ? { ...item.related } : {}
    if (!related.src && item?.uri) {
        related.src = {
            uri: item.uri,
            ...(item.size != null ? { size: item.size } : {}),
        }
    }
    return {
        uri: item.uri,
        related,
        release_id: item.releaseId,
    }
}
