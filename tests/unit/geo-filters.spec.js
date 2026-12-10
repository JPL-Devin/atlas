import { test, expect } from '@playwright/test'
import {
    buildGeoBoundsQuery,
    decodeGeoState,
    encodeGeoState,
    formatGeoBounds,
    getMapBoundaryFilter,
    normalizeDrawnLongitudes,
    normalizeGeoState,
} from '../../src/core/geoFilters'

const bounds = { west: -78, south: 0, east: -76, north: 2 }
const location = { field: 'gather.common.geo_location', geoType: 'geo_point', type: 'geo_bounds' }
const footprint = { field: 'gather.common.geo_footprint', geoType: 'geo_shape', type: 'geo_bounds' }

test('point bounds serialize and use both axes', () => {
    const state = { bounds }
    expect(decodeGeoState(encodeGeoState(state), 'geo_point')).toEqual(state)
    expect(buildGeoBoundsQuery({ ...location, state })).toEqual({
        geo_bounding_box: {
            [location.field]: {
                top_left: { lon: -78, lat: 2 },
                bottom_right: { lon: -76, lat: 0 },
            },
        },
    })
    expect(formatGeoBounds(bounds)).toBe('0°–2°N, 78°–76°W')
})

for (const relation of ['intersects', 'within', 'contains', 'disjoint']) {
    test(`footprint ${relation} persists and builds a matching envelope`, () => {
        const state = { bounds, relation }
        expect(decodeGeoState(encodeGeoState(state), 'geo_shape')).toEqual(state)
        expect(buildGeoBoundsQuery({ ...footprint, state })).toEqual({
            geo_shape: {
                [footprint.field]: {
                    shape: {
                        type: 'envelope',
                        coordinates: [
                            [-78, 2],
                            [-76, 0],
                        ],
                    },
                    relation,
                },
            },
        })
    })
}

test('legacy footprint links keep their bounds but drop the existence flag', () => {
    const state = decodeGeoState('-78,0,-76,2,disjoint,1', 'geo_shape')
    expect(state).toEqual({ bounds, relation: 'disjoint' })
    expect(encodeGeoState(state)).toBe('-78,0,-76,2,disjoint')
    expect(decodeGeoState('-78,0,-76,2,,1', 'geo_shape')).toEqual({
        bounds,
        relation: 'intersects',
    })
    expect(decodeGeoState(',,,,,1', 'geo_shape')).toBeNull()
    expect(buildGeoBoundsQuery({ ...footprint, state: { bounds: {} } })).toBeNull()
})

test('invalid coordinates are rejected', () => {
    expect(normalizeGeoState({ bounds: { south: 6, north: 4 } }, 'geo_point')).toBeNull()
    expect(decodeGeoState('181,2', 'geo_point')).toBeNull()
})

test('map draw prefers the location and uses the footprint only as a fallback', () => {
    const mapping = (groups) => ({ groups: { common: { groups } } })
    const geo_location = { facets: [location] }
    const geo_footprint = { facets: [footprint] }
    expect(getMapBoundaryFilter(mapping({ geo_location, geo_footprint }))).toBe(geo_location)
    expect(getMapBoundaryFilter(mapping({ geo_footprint }))).toBe(geo_footprint)
})

test('drawn longitude intervals wrap without losing the original span', () => {
    expect(normalizeDrawnLongitudes(170, 190)).toEqual({ west: 170, east: -170 })
    expect(normalizeDrawnLongitudes(200, 210)).toEqual({ west: -160, east: -150 })
    expect(normalizeDrawnLongitudes(-190, -170)).toEqual({ west: 170, east: -170 })
    expect(normalizeDrawnLongitudes(165, 180)).toEqual({ west: 165, east: 180 })
    expect(normalizeDrawnLongitudes(180, 195)).toEqual({ west: -180, east: -165 })
    expect(normalizeDrawnLongitudes(200, 560)).toEqual({ west: -180, east: 180 })
    expect(normalizeDrawnLongitudes(-200, 200)).toEqual({ west: -180, east: 180 })
})

test('wrapped footprint bounds query both sides as one shape for each relation', () => {
    for (const relation of ['intersects', 'within', 'contains', 'disjoint']) {
        const state = { bounds: { west: 170, east: -170, south: 0, north: 2 }, relation }
        expect(buildGeoBoundsQuery({ ...footprint, state })).toEqual({
            geo_shape: {
                [footprint.field]: {
                    relation,
                    shape: {
                        type: 'multipolygon',
                        coordinates: [
                            [[[170, 0], [180, 0], [180, 2], [170, 2], [170, 0]]],
                            [[[-180, 0], [-170, 0], [-170, 2], [-180, 2], [-180, 0]]],
                        ],
                    },
                },
            },
        })
    }
})

test('zero-height footprint bounds use an envelope whether or not they wrap', () => {
    for (const east of [-170, 175]) {
        const state = { bounds: { west: 170, east, south: 0, north: 0 }, relation: 'intersects' }
        expect(buildGeoBoundsQuery({ ...footprint, state })).toEqual({
            geo_shape: {
                [footprint.field]: {
                    relation: 'intersects',
                    shape: { type: 'envelope', coordinates: [[170, 0], [east, 0]] },
                },
            },
        })
    }
})
