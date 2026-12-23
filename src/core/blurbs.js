import instrumentsConfig from '../config/instruments.json'
import missionsConfig from '../config/missions.json'
import spacecraftConfig from '../config/spacecraft.json'
import productTypesConfig from '../config/productTypes.json'
import kindsConfig from '../config/kinds.json'
import objectTypesConfig from '../config/objectTypes.json'
import targetsConfig from '../config/targets.json'

export const SUPPORTED_BLURB_FILTERS = new Set([
    'gather.common.instrument',
    'gather.common.mission',
    'gather.common.spacecraft',
    'gather.common.product_type',
    'gather.common.kind',
    'gather.common.object_type',
    'gather.common.target',
])

const asList = (value) => (value == null ? [] : Array.isArray(value) ? value : [value])
const normalizeKey = (value) => (value == null ? '' : String(value).trim().toUpperCase())

// Pre-index instruments by mission and by raw instrument key (case-insensitive) for O(1) lookups.
const instrumentMissions = instrumentsConfig.missions || {}
const instrumentsByMission = {}
const instrumentsByKey = new Map()

Object.keys(instrumentMissions).forEach((mission) => {
    const map = new Map()
    ;(instrumentMissions[mission] || []).forEach((entry) => {
        const variantMap = new Map()
        if (entry.variantNotes) {
            Object.keys(entry.variantNotes).forEach((key) => {
                variantMap.set(normalizeKey(key), entry.variantNotes[key])
            })
        }
        const variantPdsLidMap = new Map()
        if (entry.variantPdsLids) {
            Object.keys(entry.variantPdsLids).forEach((key) => {
                variantPdsLidMap.set(normalizeKey(key), entry.variantPdsLids[key])
            })
        }
        const indexed = {
            mission,
            ...entry,
            _variantMap: variantMap,
            _variantPdsLidMap: variantPdsLidMap,
        }
        asList(entry.keys).forEach((key) => {
            const upper = normalizeKey(key)
            if (!upper) {
                return
            }
            map.set(upper, indexed)
            if (!instrumentsByKey.has(upper)) {
                instrumentsByKey.set(upper, [])
            }
            instrumentsByKey.get(upper).push(indexed)
        })
        const idUpper = normalizeKey(entry.id)
        if (idUpper && !map.has(idUpper)) {
            map.set(idUpper, indexed)
        }
    })
    instrumentsByMission[mission] = map
})

const materializeInstrument = (entry, rawKey) => {
    if (!entry) {
        return null
    }
    const upper = normalizeKey(rawKey)
    const { _variantMap, _variantPdsLidMap, ...rest } = entry
    return {
        ...rest,
        pdsLid: _variantPdsLidMap.get(upper) || rest.pdsLid || null,
        matchedKey: String(rawKey),
        variantNote: _variantMap.get(upper) || null,
    }
}

/**
 * Look up a single instrument entry when its mission is known.
 * Returns null if the mission or instrument key is unknown.
 */
export const getInstrumentInfo = (mission, instrument) => {
    if (!mission || instrument == null) {
        return null
    }
    const rawKey = Array.isArray(instrument) ? instrument[0] : instrument
    const upper = normalizeKey(rawKey)
    if (!upper) {
        return null
    }
    const missionMap = instrumentsByMission[mission]
    if (!missionMap) {
        return null
    }
    return materializeInstrument(missionMap.get(upper), rawKey)
}

/**
 * Look up all matching instrument entries for a raw instrument key, optionally
 * narrowed to a list of active mission keys (e.g. from the Search Mission filter).
 * Handles cross-mission key collisions such as SSI (Phoenix + Galileo) and NIR
 * (Clementine + LCROSS) without guessing the wrong mission.
 */
export const getInstrumentInfos = (instrument, activeMissions = null) => {
    if (instrument == null) {
        return []
    }
    const rawKey = Array.isArray(instrument) ? instrument[0] : instrument
    const upper = normalizeKey(rawKey)
    if (!upper) {
        return []
    }
    const matches = instrumentsByKey.get(upper) || []
    if (matches.length === 0) {
        return []
    }

    const missionFilter = asList(activeMissions).filter(Boolean)
    if (missionFilter.length > 0) {
        const narrowed = matches.filter((entry) => missionFilter.includes(entry.mission))
        if (narrowed.length > 0) {
            return narrowed.map((entry) => materializeInstrument(entry, rawKey))
        }
    }
    return matches.map((entry) => materializeInstrument(entry, rawKey))
}

/**
 * Resolve one or more instrument keys on a record or archive preview,
 * deduplicating multiple keys that belong to the same physical instrument.
 */
export const getInstrumentsForRecord = (mission, instruments) => {
    if (!mission) {
        return []
    }
    const seen = new Set()
    const resolved = []
    asList(instruments).forEach((rawKey) => {
        const info = getInstrumentInfo(mission, rawKey)
        if (info && !seen.has(info.id)) {
            seen.add(info.id)
            resolved.push(info)
        }
    })
    return resolved
}

// Pre-index flat filter blurb configs (case-insensitive).
const indexSection = (section) => {
    const map = new Map()
    Object.keys(section || {}).forEach((key) => {
        map.set(normalizeKey(key), { id: key, ...section[key] })
    })
    return map
}

const missionMap = indexSection(missionsConfig)
const spacecraftMap = indexSection(spacecraftConfig)
const productTypeMap = indexSection(productTypesConfig)
const kindMap = indexSection(kindsConfig)
const objectTypeMap = indexSection(objectTypesConfig)
const targetMap = indexSection(targetsConfig)

const lookupSimple = (map, rawKey) => {
    const upper = normalizeKey(rawKey)
    if (!upper) {
        return null
    }
    const entry = map.get(upper)
    return entry ? { ...entry, matchedKey: String(rawKey) } : null
}

export const getMissionBlurb = (mission) => lookupSimple(missionMap, mission)
export const getSpacecraftBlurb = (spacecraft) => lookupSimple(spacecraftMap, spacecraft)
export const getKindBlurb = (kind) => lookupSimple(kindMap, kind)
export const getObjectTypeBlurb = (objectType) => lookupSimple(objectTypeMap, objectType)
export const getTargetBlurb = (target) => lookupSimple(targetMap, target)

export const getTargetBlurbs = (target) => {
    if (target == null) {
        return []
    }
    if (!Array.isArray(target)) {
        const direct = getTargetBlurb(target)
        if (direct) {
            return [direct]
        }
    }
    const items = Array.isArray(target)
        ? target
        : String(target)
              .split(',')
              .map((part) => part.trim())
              .filter(Boolean)
    const seen = new Set()
    const resolved = []
    items.forEach((item) => {
        const info = getTargetBlurb(item)
        if (info && !seen.has(info.id)) {
            seen.add(info.id)
            resolved.push(info)
        }
    })
    return resolved
}

export const getProductTypeBlurbs = (productType, activeMissions = null) => {
    const upper = normalizeKey(productType)
    if (!upper) {
        return []
    }
    const entry = productTypeMap.get(upper)
    if (!entry) {
        return []
    }
    if (entry.byMission) {
        const missionFilter = asList(activeMissions).filter(Boolean)
        const all = Object.keys(entry.byMission).map((mission) => ({
            id: `${mission}:${entry.id}`,
            mission,
            ...entry.byMission[mission],
            matchedKey: String(productType),
        }))
        if (missionFilter.length > 0) {
            const narrowed = all.filter((item) => missionFilter.includes(item.mission))
            if (narrowed.length > 0) {
                return narrowed
            }
        }
        if (entry.default) {
            return [{ id: entry.id, ...entry.default, matchedKey: String(productType) }]
        }
        return all
    }
    return [{ ...entry, matchedKey: String(productType) }]
}

/**
 * Resolve tooltip blurb entries for a Search ListFilter row.
 * Returns an array of blurb objects (0 if unknown, 1 for unique match, >1 for
 * cross-mission collisions when no Mission filter narrows them).
 */
export const getFilterBlurbInfos = (filterKey, rawKey, activeMissions = null) => {
    if (filterKey === 'gather.common.instrument') {
        return getInstrumentInfos(rawKey, activeMissions)
    }
    if (filterKey === 'gather.common.mission') {
        const info = getMissionBlurb(rawKey)
        return info ? [info] : []
    }
    if (filterKey === 'gather.common.spacecraft') {
        const info = getSpacecraftBlurb(rawKey)
        return info ? [info] : []
    }
    if (filterKey === 'gather.common.product_type') {
        return getProductTypeBlurbs(rawKey, activeMissions)
    }
    if (filterKey === 'gather.common.kind') {
        const info = getKindBlurb(rawKey)
        return info ? [info] : []
    }
    if (filterKey === 'gather.common.object_type') {
        const info = getObjectTypeBlurb(rawKey)
        return info ? [info] : []
    }
    if (filterKey === 'gather.common.target') {
        const info = getTargetBlurb(rawKey)
        return info ? [info] : []
    }
    return []
}
