import filterBlurbsConfig from '../config/filterBlurbs.json'
import { getInstrumentInfos } from './instruments'

export const SUPPORTED_BLURB_FILTERS = new Set([
    'gather.common.instrument',
    'gather.common.mission',
    'gather.common.spacecraft',
    'gather.common.product_type',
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

const missionMap = indexSection(filterBlurbsConfig.missions)
const spacecraftMap = indexSection(filterBlurbsConfig.spacecraft)
const productTypeMap = indexSection(filterBlurbsConfig.productTypes)

export const getMissionBlurb = (mission) => {
    const upper = normalizeKey(mission)
    if (!upper) {
        return null
    }
    const entry = missionMap.get(upper)
    return entry ? { ...entry, matchedKey: String(mission) } : null
}

export const getSpacecraftBlurb = (spacecraft) => {
    const upper = normalizeKey(spacecraft)
    if (!upper) {
        return null
    }
    const entry = spacecraftMap.get(upper)
    return entry ? { ...entry, matchedKey: String(spacecraft) } : null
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
    return []
}
