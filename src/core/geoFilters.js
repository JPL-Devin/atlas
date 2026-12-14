export const GEO_LIMITS = { west: -180, south: -90, east: 180, north: 90 }
export const GEO_EDGES = Object.keys(GEO_LIMITS)

export const GEO_RELATIONS = {
    intersects: { label: 'Intersects', hint: 'Any part of the footprint touches the box.' },
    within: { label: 'Within', hint: 'The whole footprint is inside the box.' },
    contains: { label: 'Contains', hint: 'The footprint completely covers the box.' },
    disjoint: { label: 'Disjoint', hint: 'The footprint does not touch the box.' },
}

export const hasGeoBounds = (bounds) => GEO_EDGES.some((edge) => Number.isFinite(bounds?.[edge]))

export const getGeoBounds = (bounds) =>
    Object.fromEntries(GEO_EDGES.map((edge) => [edge, bounds?.[edge] ?? GEO_LIMITS[edge]]))

const wrapLongitude = (longitude) => {
    const remainder = longitude % 360
    return remainder < -180 ? remainder + 360 : remainder >= 180 ? remainder - 360 : remainder
}

export const normalizeDrawnLongitudes = (left, right) => {
    if (right - left >= 360) return { west: -180, east: 180 }
    const west = wrapLongitude(left)
    const east = wrapLongitude(right)
    return { west, east: east === -180 && left < right ? 180 : east }
}

export const getLongitudeSpans = (west, east) => {
    if (west <= east) return [[west, east]]
    if (west === 180) return [[-180, east]]
    if (east === -180) return [[west, 180]]
    return [[west, 180], [-180, east]]
}

export const normalizeGeoState = (draft, geoType) => {
    const bounds = {}
    for (const edge of GEO_EDGES) {
        const value = draft.bounds?.[edge]
        if (value == null || value === '') {
            continue
        }
        const number = Number(value)
        if (!Number.isFinite(number) || Math.abs(number) > Math.abs(GEO_LIMITS[edge])) {
            return null
        }
        bounds[edge] = number
    }
    const { south, north } = getGeoBounds(bounds)
    if (south > north) {
        return null
    }
    return {
        bounds,
        ...(geoType === 'geo_shape' && {
            relation: Object.hasOwn(GEO_RELATIONS, draft.relation) ? draft.relation : 'intersects',
        }),
    }
}

export const encodeGeoState = (state) => {
    if (!hasGeoBounds(state?.bounds)) {
        return null
    }
    return [
        ...GEO_EDGES.map((edge) => state.bounds?.[edge] ?? ''),
        state.relation === 'intersects' ? '' : (state.relation ?? ''),
    ]
        .join(',')
        .replace(/,+$/, '')
}

export const decodeGeoState = (value, geoType) => {
    const parts = value.split(',')
    // Older links may include a sixth segment for the removed footprint switch.
    if (parts.length > 6) {
        return null
    }
    const state = normalizeGeoState(
        {
            bounds: Object.fromEntries(GEO_EDGES.map((edge, index) => [edge, parts[index]])),
            relation: parts[4],
        },
        geoType
    )
    return hasGeoBounds(state?.bounds) ? state : null
}

export const getMapBoundaryFilter = (mapping) =>
    ['geo_location', 'geo_footprint']
        .map((field) => mapping?.groups?.common?.groups?.[field])
        .find((filter) => filter?.facets?.[0]?.type === 'geo_bounds')

export const buildGeoBoundsQuery = ({ field, geoType, nestedPath, state }) => {
    if (!hasGeoBounds(state?.bounds)) {
        return null
    }
    const { west, south, east, north } = getGeoBounds(state.bounds)
    const spans = getLongitudeSpans(west, east)
    const [left, right] = spans.length === 1 ? spans[0] : [west, east]
    const query =
        geoType === 'geo_shape'
            ? {
                  geo_shape: {
                      [field]: {
                          shape: spans.length === 1 || south === north ? {
                              type: 'envelope',
                              coordinates: [[left, north], [right, south]],
                          } : {
                              type: 'multipolygon',
                              coordinates: spans.map(([left, right]) => [[
                                  [left, south], [right, south], [right, north], [left, north], [left, south],
                              ]]),
                          },
                          relation: state.relation ?? 'intersects',
                      },
                  },
              }
            : {
                  geo_bounding_box: {
                      [field]: {
                          top_left: { lon: west, lat: north },
                          bottom_right: { lon: east, lat: south },
                      },
                  },
              }
    return nestedPath ? { nested: { path: nestedPath, query } } : query
}

export const formatGeoDegrees = (value, positive, negative, precision = 2) => {
    const degrees = Number(Math.abs(value).toFixed(precision))
    return `${degrees}°${degrees === 0 ? '' : value < 0 ? negative : positive}`
}

const formatSpan = (start, end, positive, negative) => {
    let first = formatGeoDegrees(start, positive, negative)
    const last = formatGeoDegrees(end, positive, negative)
    if (first.at(-1) === last.at(-1) && first.endsWith('°') === false) {
        first = first.slice(0, -1)
    }
    return `${first}–${last}`
}

export const formatGeoBounds = (bounds) => {
    const { west, south, east, north } = getGeoBounds(bounds)
    return `${formatSpan(south, north, 'N', 'S')}, ${formatSpan(west, east, 'E', 'W')}`
}
