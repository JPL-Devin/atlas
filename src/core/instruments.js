import instrumentsConfig from '../config/instruments.json'

const missions = instrumentsConfig.missions || {}

const asList = (value) => (value == null ? [] : Array.isArray(value) ? value : [value])

const normalizeKey = (value) => (value == null ? '' : String(value).trim().toUpperCase())

// Pre-index by mission and by raw instrument key (case-insensitive) for O(1) lookups.
const byMission = {}
const byKey = new Map()

Object.keys(missions).forEach((mission) => {
    const map = new Map()
    ;(missions[mission] || []).forEach((entry) => {
        const variantMap = new Map()
        if (entry.variantNotes) {
            Object.keys(entry.variantNotes).forEach((key) => {
                variantMap.set(normalizeKey(key), entry.variantNotes[key])
            })
        }
        const indexed = { mission, ...entry, _variantMap: variantMap }
        asList(entry.keys).forEach((key) => {
            const upper = normalizeKey(key)
            if (!upper) {
                return
            }
            map.set(upper, indexed)
            if (!byKey.has(upper)) {
                byKey.set(upper, [])
            }
            byKey.get(upper).push(indexed)
        })
        const idUpper = normalizeKey(entry.id)
        if (idUpper && !map.has(idUpper)) {
            map.set(idUpper, indexed)
        }
    })
    byMission[mission] = map
})

const materialize = (entry, rawKey) => {
    if (!entry) {
        return null
    }
    const upper = normalizeKey(rawKey)
    const { _variantMap, ...rest } = entry
    return {
        ...rest,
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
    const missionMap = byMission[mission]
    if (!missionMap) {
        return null
    }
    return materialize(missionMap.get(upper), rawKey)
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
    const matches = byKey.get(upper) || []
    if (matches.length === 0) {
        return []
    }

    const missionFilter = asList(activeMissions).filter(Boolean)
    if (missionFilter.length > 0) {
        const narrowed = matches.filter((entry) => missionFilter.includes(entry.mission))
        if (narrowed.length > 0) {
            return narrowed.map((entry) => materialize(entry, rawKey))
        }
    }
    return matches.map((entry) => materialize(entry, rawKey))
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
