import { test, expect } from '@playwright/test'

const locationField = 'gather.common.geo_location'
const footprintField = 'gather.common.geo_footprint'

const mockRawsSearch = async (page) => {
    await page.addInitScript(() => {
        let config = {}
        Object.defineProperty(window, 'APP_CONFIG', {
            get: () => ({ ...config, APP_INSTANCE: 'raws', DOMAIN: location.origin + '/mock' }),
            set: (value) => {
                config = value
            },
        })
    })
    await page.route('**/search/raws-test/_mapping', (route) => route.fulfill({
        json: {
            'raws-test': {
                mappings: {
                    properties: {
                        gather: {
                            properties: {
                                uri: { type: 'keyword' },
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
            },
        },
    }))
    const resultQueries = []
    await page.route('**/search/raws-test/_search', (route) => {
        const request = route.request().postDataJSON()
        if (request.size > 0) resultQueries.push(request.query)
        return route.fulfill({
            json: {
                hits: { total: { value: 0, relation: 'eq' }, hits: [] },
                aggregations: Object.fromEntries(
                    Object.keys(request.aggs || {}).map((key) => [key, { buckets: [] }])
                ),
            },
        })
    })
    await page.goto('/search')
    await expect.poll(() => resultQueries.length).toBeGreaterThan(0)
    return resultQueries
}

test('Raws map drawing submits a bounding box with both axes', async ({ page }) => {
    const queries = await mockRawsSearch(page)
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    await page.getByRole('combobox').first().click()
    await page.getByRole('option', { name: 'Mars', exact: true }).click()
    await expect(page.locator('.leaflet-draw-draw-rectangle')).toBeVisible()

    // Send the Leaflet rectangle event with known coordinates, without depending on tile loads.
    await page.evaluate(() => {
        window.CartoCosmosMap.fire('draw:created', {
            layer: window.L.rectangle([[-10, -50], [20, 30]]),
            layerType: 'rectangle',
        })
    })
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual({
        geo_bounding_box: {
            [locationField]: {
                top_left: { lon: -50, lat: 20 },
                bottom_right: { lon: 30, lat: -10 },
            },
        },
    })
})

test('Raws can add both geo filters and search for intersecting footprints', async ({ page }) => {
    const queries = await mockRawsSearch(page)
    await page.getByRole('button', { name: 'add filter' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('treeitem', { name: 'Common' }).click()
    for (const name of [/geo location/i, /geo footprint/i]) {
        await dialog.getByRole('treeitem', { name }).getByRole('checkbox').click()
    }
    await expect(dialog.getByText('2 new filters selected')).toBeVisible()
    await dialog.getByRole('button', { name: 'Add Selected Filters' }).click()
    await expect(dialog).not.toBeVisible()

    const footprint = page.getByText('Geo Footprint', { exact: true })
    await footprint.click()
    const filter = footprint.locator('xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]')
    await filter.getByRole('spinbutton', { name: 'From', exact: true }).first().fill('-50')
    await filter.getByRole('spinbutton', { name: 'To', exact: true }).first().fill('30')
    await filter.getByRole('button', { name: 'Search', exact: true }).first().click()

    await expect.poll(() => queries.at(-1).bool.must).toContainEqual({
        geo_shape: {
            [footprintField]: {
                shape: { type: 'envelope', coordinates: [[-50, 90], [30, -90]] },
                relation: 'intersects',
            },
        },
    })
})
