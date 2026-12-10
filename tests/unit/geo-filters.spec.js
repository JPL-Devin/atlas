import { test, expect } from '@playwright/test'
import {
    buildGeoBoundsQuery,
    decodeGeoState,
    encodeGeoState,
    formatGeoBounds,
    getMapBoundaryFacet,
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
        const state = { bounds, relation, exists: true }
        expect(decodeGeoState(encodeGeoState(state), 'geo_shape')).toEqual(state)
        expect(buildGeoBoundsQuery({ ...footprint, state })).toEqual({
            bool: {
                filter: [
                    {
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
                    },
                    { exists: { field: footprint.field } },
                ],
            },
        })
    })
}

test('a footprint can be required without a box; invalid coordinates are rejected', () => {
    const state = { bounds: {}, exists: true, relation: 'intersects' }
    expect(decodeGeoState(encodeGeoState(state), 'geo_shape')).toEqual(state)
    expect(buildGeoBoundsQuery({ ...footprint, state })).toEqual({
        exists: { field: footprint.field },
    })
    expect(normalizeGeoState({ bounds: { south: 6, north: 4 } }, 'geo_point')).toBeNull()
    expect(decodeGeoState('181,2', 'geo_point')).toBeNull()
})

test('map draw prefers the location and uses the footprint only as a fallback', () => {
    const mapping = (groups) => ({ groups: { common: { groups } } })
    const geo_location = { facets: [location] }
    const geo_footprint = { facets: [footprint] }
    expect(getMapBoundaryFacet(mapping({ geo_location, geo_footprint }))).toBe(location)
    expect(getMapBoundaryFacet(mapping({ geo_footprint }))).toBe(footprint)
})
