import missionsConfig from '../config/missions.json'
import spacecraftConfig from '../config/spacecraft.json'
import productTypesConfig from '../config/productTypes.json'
import kindsConfig from '../config/kinds.json'
import objectTypesConfig from '../config/objectTypes.json'
import targetsConfig from '../config/targets.json'
import { getInstrumentInfos } from './instruments'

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
        const all = Object.keys(entry.byMission).map((mission) => ({
            id: `${mission}:${entry.id}`,
            mission,
            ...entry.byMission[mission],
            matchedKey: String(productType),
        }))
        const missionFilter = asList(activeMissions).filter(Boolean)
        if (missionFilter.length > 0) {
            const narrowed = all.filter((item) => missionFilter.includes(item.mission))
            if (narrowed.length > 0) {
                return narrowed
            }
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
