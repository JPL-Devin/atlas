import { test, expect } from '@playwright/test'

const locationField = 'gather.common.geo_location'
const footprintField = 'gather.common.geo_footprint'

const mockAtlasSearch = async (page) => {
    await page.addInitScript(() => {
        let config = {}
        Object.defineProperty(window, 'APP_CONFIG', {
            get: () => ({ ...config, APP_INSTANCE: 'atlas', DOMAIN: location.origin + '/mock' }),
            set: (value) => {
                config = value
            },
        })
    })
    await page.route('**/search/atlas/_mapping', (route) => route.fulfill({
        json: {
            atlas: {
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
    await page.route('**/search/atlas/_search', (route) => {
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

test('Atlas map drawing submits a bounding box with both axes', async ({ page }) => {
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.stack ?? error.message))
    const queries = await mockAtlasSearch(page)
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    await page.getByRole('combobox').first().click()
    await page.getByRole('option', { name: 'Mars', exact: true }).click()
    await page.locator('.leaflet-draw-draw-rectangle').click()

    const map = page.locator('#map-container')
    const { x, y, width, height } = await map.boundingBox()
    const start = { x: Math.round(x + width * 0.4), y: Math.round(y + height * 0.4) }
    const end = { x: Math.round(x + width * 0.6), y: Math.round(y + height * 0.6) }
    const [topLeft, bottomRight] = await page.evaluate(([start, end]) => {
        const map = window.CartoCosmosMap
        return [start, end].map(({ x, y }) => {
            const event = new MouseEvent('mousemove', { clientX: x, clientY: y })
            const { lat, lng } = map.mouseEventToLatLng(event)
            return { lat: Number(lat.toFixed(6)), lon: Number(lng.toFixed(6)) }
        })
    }, [start, end])
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(end.x, end.y, { steps: 10 })
    await page.mouse.up()

    expect(pageErrors.join('\n')).not.toContain('readableArea')
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual({
        geo_bounding_box: {
            [locationField]: {
                top_left: topLeft,
                bottom_right: bottomRight,
            },
        },
    })
    await expect(page.getByText(/^Map area:/)).toBeVisible()
})

const addGeoFilters = async (page) => {
    await page.getByRole('button', { name: 'add filter' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('treeitem', { name: 'Common' }).click()
    for (const name of [/geo location/i, /geo footprint/i]) {
        await dialog.getByRole('treeitem', { name }).getByRole('checkbox').click()
    }
    await expect(dialog.getByText('2 new filters selected')).toBeVisible()
    await dialog.getByRole('button', { name: 'Add Selected Filters' }).click()
    await expect(dialog).not.toBeVisible()
}

const expandGeoFilter = async (page, name) => {
    const heading = page.getByText(name, { exact: true })
    await heading.click()
    return heading.locator('xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]')
}

test('Atlas can add both geo filters and search for intersecting footprints', async ({ page }, testInfo) => {
    const queries = await mockAtlasSearch(page)
    await addGeoFilters(page)
    const filter = await expandGeoFilter(page, 'Geo Footprint')
    await expect(filter.getByRole('button', { name: 'Overlap' })).toHaveAttribute('aria-pressed', 'true')
    await expect(filter.getByRole('button', { name: /Open Map panel/ })).toHaveCount(0)
    await expect(filter.getByLabel('Only records that have a footprint')).toHaveCount(0)
    await filter.getByRole('spinbutton', { name: 'West' }).fill('-50')
    await filter.getByRole('spinbutton', { name: 'East' }).fill('30')
    await filter.getByRole('button', { name: 'Search', exact: true }).click()

    await expect.poll(() => queries.at(-1).bool.must).toContainEqual({
        geo_shape: {
            [footprintField]: {
                shape: { type: 'envelope', coordinates: [[-50, 90], [30, -90]] },
                relation: 'intersects',
            },
        },
    })

    await filter.getByRole('spinbutton', { name: 'North' }).fill('2')
    await filter.getByRole('spinbutton', { name: 'South' }).fill('0')
    await filter.getByRole('spinbutton', { name: 'West' }).fill('-78')
    await filter.getByRole('spinbutton', { name: 'East' }).fill('-76')
    await filter.getByRole('button', { name: 'Be inside' }).click()
    await expect(filter.getByText('The whole footprint is inside the box.')).toBeVisible()
    const search = filter.getByRole('button', { name: 'Search', exact: true })
    await search.click()
    const withinBox = {
        geo_shape: {
            [footprintField]: {
                shape: { type: 'envelope', coordinates: [[-78, 2], [-76, 0]] },
                relation: 'within',
            },
        },
    }
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual(withinBox)
    const chip = page.getByText('Geo Footprint: Be inside: 0°–2°N, 78°–76°W')
    await expect(chip).toBeVisible()
    await expect(page).toHaveURL(/geo_footprint=.*within/)
    await page.screenshot({ path: testInfo.outputPath('geo-footprint.png') })

    const beforeReload = queries.length
    await page.reload()
    await expect.poll(() => queries.length).toBeGreaterThan(beforeReload)
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual(withinBox)
    await expect(chip).toBeVisible()
    await expandGeoFilter(page, 'Geo Footprint')
    await expect(filter.getByRole('button', { name: 'Be inside' })).toHaveAttribute('aria-pressed', 'true')
    await filter.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(chip).not.toBeVisible()
})

test('Atlas location compass validates bounds and hands off to the map', async ({ page }, testInfo) => {
    const queries = await mockAtlasSearch(page)
    await addGeoFilters(page)
    const filter = await expandGeoFilter(page, 'Geo Location')
    const north = filter.getByRole('spinbutton', { name: 'North' })
    const northThumb = filter.getByRole('slider', { name: 'North' })
    const westThumb = filter.getByRole('slider', { name: 'West' })
    const search = filter.getByRole('button', { name: 'Search', exact: true })
    const beforeEdits = queries.length
    await north.fill('2.125')
    await expect(northThumb).toHaveAttribute('aria-valuenow', '2.125')
    await north.fill('91')
    await expect(search).toBeDisabled()
    await expect(filter.getByRole('alert')).toBeVisible()
    await expect(northThumb).toHaveAttribute('aria-valuenow', '2.125')
    await north.fill('2')
    await expect(northThumb).toHaveAttribute('aria-valuenow', '2')
    await northThumb.press('ArrowRight')
    await expect(north).toHaveValue('2.01')
    await northThumb.press('ArrowLeft')
    await expect(north).toHaveValue('2')
    await filter.getByRole('spinbutton', { name: 'South' }).fill('0')
    const west = filter.getByRole('spinbutton', { name: 'West' })
    await west.fill('170')
    await filter.getByRole('spinbutton', { name: 'East' }).fill('-170')
    await expect(filter.getByText('Longitude width: 20°')).toBeVisible()
    await expect(westThumb).toHaveAttribute('aria-valuenow', '170')
    await westThumb.press('ArrowRight')
    await expect(west).toHaveValue('170.01')
    await west.fill('-78')
    await filter.getByRole('spinbutton', { name: 'East' }).fill('-76')
    await expect(filter.getByText('Longitude width: 2°')).toBeVisible()
    await expect(filter.getByText('Latitude height: 2°')).toBeVisible()
    expect(queries).toHaveLength(beforeEdits)
    await search.click()
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual({
        geo_bounding_box: {
            [locationField]: {
                top_left: { lon: -78, lat: 2 },
                bottom_right: { lon: -76, lat: 0 },
            },
        },
    })
    await expect(page.getByText('Geo Location: 0°–2°N, 78°–76°W')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('geo-location.png') })
    await filter.getByRole('button', { name: /Open Map panel/ }).click()
    await expect(page.getByRole('tab', { name: 'Map', exact: true })).toHaveAttribute('aria-selected', 'true')
})
