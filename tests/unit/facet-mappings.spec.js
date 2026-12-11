import { test, expect } from '@playwright/test'

import { formatMappings } from '../../src/facets/FacetBuilder'

test.describe('formatMappings', () => {
    test('a mapping without pds4_label or archive (Raws) still formats', () => {
        const schema = {
            mappings: {
                properties: {
                    uri: { type: 'keyword' },
                    gather: {
                        properties: {
                            uri: { type: 'keyword' },
                            common: { properties: { mission: { type: 'keyword' } } },
                        },
                    },
                    raws_label: { properties: { camera_name: { type: 'keyword' } } },
                },
            },
        }
        const facets = formatMappings(schema)
        expect(facets.groups.common.groups.mission).toBeTruthy()
        expect(facets.groups.uri.description).toMatch(/uniform resource identifier/)
    })

    test('mapped geometry fields expose a dedicated compass facet', () => {
        const facets = formatMappings({
            mappings: {
                properties: {
                    gather: {
                        properties: {
                            common: {
                                properties: {
                                    geo_location: { type: 'geo_point' },
                                    geo_footprint: { type: 'geo_shape' },
                                },
                            },
                        },
                    },
                },
            },
        })
        for (const [field, geoType] of [
            ['geo_location', 'geo_point'],
            ['geo_footprint', 'geo_shape'],
        ]) {
            expect(facets.groups.common.groups[field].facets).toMatchObject([
                {
                    field: `gather.common.${field}`,
                    type: 'geo_bounds',
                    component: 'geo_bounds',
                    geoType,
                },
            ])
        }
    })
})
