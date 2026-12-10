export const MAP_BOUNDARY_FILTER_KEY = 'bounding_box'

export const GEO_LIMITS = { west: -180, south: -90, east: 180, north: 90 }
export const GEO_EDGES = Object.keys(GEO_LIMITS)

export const GEO_RELATIONS = {
    intersects: { label: 'Overlap', hint: 'Any part of the footprint touches the box.' },
    within: { label: 'Be inside', hint: 'The whole footprint is inside the box.' },
    contains: { label: 'Cover', hint: 'The footprint completely covers the box.' },
    disjoint: { label: 'Miss', hint: 'The footprint does not touch the box.' },
}

export const hasGeoBounds = (bounds) => GEO_EDGES.some((edge) => Number.isFinite(bounds?.[edge]))

export const getGeoBounds = (bounds) =>
    Object.fromEntries(GEO_EDGES.map((edge) => [edge, bounds?.[edge] ?? GEO_LIMITS[edge]]))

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
            exists: draft.exists === true,
        }),
    }
}

export const encodeGeoState = (state) => {
    if (!hasGeoBounds(state?.bounds) && !state?.exists) {
        return null
    }
    return [
        ...GEO_EDGES.map((edge) => state.bounds?.[edge] ?? ''),
        state.relation === 'intersects' ? '' : (state.relation ?? ''),
        state.exists ? '1' : '',
    ]
        .join(',')
        .replace(/,+$/, '')
}

export const decodeGeoState = (value, geoType) => {
    const parts = value.split(',')
    if (parts.length > 6) {
        return null
    }
    const state = normalizeGeoState(
        {
            bounds: Object.fromEntries(GEO_EDGES.map((edge, index) => [edge, parts[index]])),
            relation: parts[4],
            exists: parts[5] === '1',
        },
        geoType
    )
    return encodeGeoState(state) ? state : null
}

export const getMapBoundaryFacet = (mapping) =>
    ['geo_location', 'geo_footprint']
        .map((field) => mapping?.groups?.common?.groups?.[field]?.facets?.[0])
        .find((facet) => facet?.type === 'geo_bounds')

export const buildGeoBoundsQuery = ({ field, geoType, nestedPath, state }) => {
    const clauses = []
    if (hasGeoBounds(state?.bounds)) {
        const { west, south, east, north } = getGeoBounds(state.bounds)
        clauses.push(
            geoType === 'geo_shape'
                ? {
                      geo_shape: {
                          [field]: {
                              shape: {
                                  type: 'envelope',
                                  coordinates: [
                                      [west, north],
                                      [east, south],
                                  ],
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
        )
    }
    if (geoType === 'geo_shape' && state?.exists) {
        clauses.push({ exists: { field } })
    }
    if (clauses.length === 0) {
        return null
    }
    const query = clauses.length === 1 ? clauses[0] : { bool: { filter: clauses } }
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
