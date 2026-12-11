import { test, expect } from '@playwright/test'

const locationField = 'gather.common.geo_location'
const footprintField = 'gather.common.geo_footprint'

const mockAtlasSearch = async (page, {
    resultHits = [], activeMissions = [], geoGrid = [], url = '/search',
} = {}) => {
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
        const hits = request.size ? resultHits.map((hit) => {
            const common = { ...hit._source.gather.common }
            if (!request._source.includes(locationField)) delete common.geo_location
            if (!request._source.includes(footprintField)) delete common.geo_footprint
            return { ...hit, _source: { ...hit._source, gather: { ...hit._source.gather, common } } }
        }) : []
        return route.fulfill({
            json: {
                hits: { total: { value: resultHits.length, relation: 'eq' }, hits },
                aggregations: Object.fromEntries(
                    Object.keys(request.aggs || {}).map((key) => [key, {
                        buckets: { _activeMissions: activeMissions, _geoGrid: geoGrid }[key] || [],
                    }])
                ),
            },
        })
    })
    await page.goto(url)
    await expect.poll(() => resultQueries.length).toBeGreaterThan(0)
    return resultQueries
}

test('Atlas plots MRO overlays on map creation and keeps them after sorting', async ({ page }) => {
    const polygon = (lon, lat) => ({
        type: 'polygon',
        coordinates: [[[lon, lat], [lon + 1, lat], [lon + 1, lat + 1], [lon, lat]]],
    })
    const results = [
        { target: 'MARS', geo_location: [-65, 15], geo_footprint: polygon(-65, 15) },
        { target: ['Mars'], geo_location: [22, -30] },
        { target: ['Deimos'], geo_location: [10, 20], geo_footprint: polygon(10, 20) },
    ]
    const queries = await mockAtlasSearch(page, {
        resultHits: results.map((common, index) => ({
            _id: `mro-${index}`,
            _source: { gather: { uri: `mro-${index}`, common: { mission: 'mro', ...common } } },
        })),
        activeMissions: [{ key: 'mro', doc_count: results.length }],
        url: '/search?gather.common.mission=mro',
    })
    await expect(page.getByText('3 of 3', { exact: true })).toBeVisible()
    await expect(page.locator('.leaflet-container')).toHaveCount(0)
    await page.getByRole('tab', { name: 'Map', exact: true }).click()

    const footprintsToggle = page.getByRole('button', { name: 'Plot footprints' })
    const centersToggle = page.getByRole('button', { name: 'Plot centers' })
    const footprintsTooltip = page.getByText('Plotted imagery footprints from the results panel.', { exact: true })
    await footprintsToggle.waitFor()
    const { x, y, width, height } = await footprintsToggle.boundingBox()
    const pointer = [x + width / 2, y + height / 2]
    await page.mouse.move(...pointer)
    await expect(footprintsTooltip).toBeVisible()
    await page.mouse.click(...pointer)
    await expect(footprintsToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(footprintsTooltip).toBeHidden()

    const centersTooltip = page.getByText('Plotted imagery centers from the results panel.', { exact: true })
    await centersToggle.hover()
    await expect(centersTooltip).toBeVisible()
    await page.mouse.move(5, 5)
    await expect(centersTooltip).toBeHidden()

    const layers = () => page.evaluate(() => {
        const { CartoCosmosMap: map, clusterGroup, footprintsLayer } = window
        return {
            target: map?._target,
            centers: clusterGroup?.getLayers().map((marker) => {
                const { lat, lng } = marker.getLatLng()
                return [lng, lat]
            }).sort(([left], [right]) => left - right),
            footprints: footprintsLayer?.getLayers().length,
            centersVisible: !!clusterGroup && map.hasLayer(clusterGroup),
            footprintsVisible: !!footprintsLayer && map.hasLayer(footprintsLayer),
        }
    })
    const mars = {
        target: 'Mars',
        centers: [[-65, 15], [22, -30]],
        footprints: 1,
        centersVisible: true,
        footprintsVisible: true,
    }
    await expect.poll(layers).toEqual({ ...mars, centersVisible: false })
    await centersToggle.click()
    await expect.poll(layers).toEqual(mars)

    const beforeSort = queries.length
    const oldCenters = await page.evaluateHandle(() => window.clusterGroup)
    const sort = page.getByRole('button', { name: /sort.*novelty/i })
    await sort.click()
    await expect.poll(() => queries.length).toBeGreaterThan(beforeSort)
    await page.waitForFunction((old) =>
        window.clusterGroup !== old && window.clusterGroup.getLayers().length === 2, oldCenters
    )
    await expect.poll(layers).toEqual(mars)

    await footprintsToggle.click()
    await page.getByRole('combobox', { name: 'Map target' }).click()
    await page.getByRole('option', { name: 'Deimos', exact: true }).click()
    await expect.poll(layers).toEqual({
        target: 'Deimos',
        centers: [[10, 20]],
        footprints: 1,
        centersVisible: true,
        footprintsVisible: false,
    })
})

test('Atlas positions imagery previews clear of the hovered geometry and dismisses them on zoom or removal', async ({ page }) => {
    await mockAtlasSearch(page, {
        resultHits: [{
            _id: 'mro-preview',
            _source: { gather: {
                uri: 'mro-preview',
                common: {
                    mission: 'mro', target: 'Mars', geo_location: [0, 0],
                    geo_footprint: {
                        type: 'polygon',
                        coordinates: [[[-35, -40], [35, -40], [35, 40], [-35, 40], [-35, -40]]],
                    },
                },
                pds_archive: { file_name: 'mro-preview.img' },
            } },
        }],
        activeMissions: [{ key: 'mro', doc_count: 1 }],
        url: '/search?gather.common.mission=mro',
    })
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    const centersToggle = page.getByRole('button', { name: 'Plot centers' })
    await centersToggle.click()
    const pin = page.locator('.marker-pin')
    const preview = page.getByText('mro-preview.img', { exact: true })
    const previewBox = preview.locator('..')
    await pin.hover()
    await expect(preview).toBeVisible()
    let card = await previewBox.boundingBox()
    let marker = await pin.boundingBox()
    expect(card.y + card.height).toBeLessThan(marker.y)
    expect(Math.abs(card.x + card.width / 2 - marker.x - marker.width / 2)).toBeLessThan(1)
    const zoom = () => page.evaluate(() => window.CartoCosmosMap.getZoom())
    const initialZoom = await zoom()
    await page.mouse.wheel(0, -90)
    await expect.poll(zoom).toBeGreaterThan(initialZoom)
    await expect(preview).toHaveCount(0)
    await expect(page.locator('#map-container .leaflet-zoom-anim')).toHaveCount(0)

    await centersToggle.focus()
    await page.mouse.move(740, 15)
    await page.evaluate(() => {
        const map = window.CartoCosmosMap
        const marker = window.clusterGroup.getLayers()[0]
        map.setView(marker.getLatLng(), 4, { animate: false })
        map.panBy([0, map.latLngToContainerPoint(marker.getLatLng()).y - 40], { animate: false })
    })
    await pin.hover()
    await expect(preview).toBeVisible()
    card = await previewBox.boundingBox()
    marker = await pin.boundingBox()
    expect(card.y).toBeGreaterThan(marker.y + marker.height)
    await page.keyboard.press('Space')
    await expect(pin).toHaveCount(0)
    await expect(preview).toHaveCount(0)

    await page.evaluate(() => window.CartoCosmosMap.setView([0, 0], 0, { animate: false }))
    await page.getByRole('button', { name: 'Plot footprints' }).click()
    const outline = page.locator('#map-container path.leaflet-interactive')
    await outline.hover()
    await expect(preview).toBeVisible()
    card = await previewBox.boundingBox()
    const footprint = await outline.boundingBox()
    expect(card.y + card.height).toBeLessThan(footprint.y)

    const x = footprint.x + footprint.width / 2
    const y = footprint.y + footprint.height / 2
    await page.mouse.down()
    await page.mouse.move(x + 15, y, { steps: 5 })
    await expect(preview).toHaveCount(0)
    await outline.dispatchEvent('mouseover', { buttons: 1, clientX: x + 15, clientY: y })
    await expect(preview).toHaveCount(0)
    await page.mouse.up()
    await expect(preview).toHaveCount(0)
    await page.mouse.move(740, 15)
    await outline.hover()
    await expect(preview).toBeVisible()
})

test('Atlas dismisses the heatmap tooltip when its cell is removed', async ({ page }) => {
    await mockAtlasSearch(page, {
        activeMissions: [{ key: 'mro', doc_count: 547 }],
        geoGrid: [{ key: '7', doc_count: 547 }],
        url: '/search?gather.common.mission=mro',
    })
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    const gridToggle = page.getByRole('button', { name: 'Plot center heatmap' })
    await gridToggle.click()
    const cell = page.locator('#map-container path.leaflet-interactive')
    await expect(cell).toHaveCount(1)
    await gridToggle.focus()
    await cell.hover()
    const tooltip = page.getByText('547', { exact: true })
    await expect(tooltip).toBeVisible()
    await page.keyboard.press('Space')
    await expect(cell).toHaveCount(0)
    await expect(tooltip).toBeHidden()
})

test('Atlas map drawing synchronizes the rectangle and Geo Location', async ({ page }, testInfo) => {
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.stack ?? error.message))
    const queries = await mockAtlasSearch(page)
    await expect(page.getByText('Geo Location', { exact: true })).toHaveCount(0)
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
    const geoClauses = () => queries.at(-1).bool.must.filter(
        (clause) => clause.geo_bounding_box || clause.geo_shape
    )
    await expect.poll(geoClauses).toEqual([{
        geo_bounding_box: {
            [locationField]: {
                top_left: topLeft,
                bottom_right: bottomRight,
            },
        },
    }])
    const chip = page.getByText(/^Geo Location:/)
    await expect(chip).toBeVisible()
    await expect(page.getByText(/^Map area:/)).toHaveCount(0)
    await expect(page).toHaveURL(/geo_location=/)

    const filter = await expandGeoFilter(page, 'Geo Location')
    for (const [edge, value] of Object.entries({
        North: topLeft.lat, West: topLeft.lon, East: bottomRight.lon, South: bottomRight.lat,
    })) {
        await expect(filter.getByRole('spinbutton', { name: edge })).toHaveValue(String(value))
        await expect(filter.getByRole('slider', { name: edge })).toHaveAttribute('aria-valuenow', String(value))
    }
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('map-drawn-location.png') })

    const mapTab = page.getByRole('tab', { name: 'Map', exact: true })
    const clearBoundary = page.getByText('CLEAR BOUNDARY', { exact: true })
    const rectangleBounds = () => page.evaluate(() => {
        const bounds = []
        window.CartoCosmosMap.eachLayer((layer) => {
            if (!(layer instanceof window.L.Rectangle)) return
            const box = layer.getBounds()
            bounds.push([box.getWest(), box.getSouth(), box.getEast(), box.getNorth()])
        })
        return bounds
    })
    await expect.poll(rectangleBounds).toEqual([[topLeft.lon, bottomRight.lat, bottomRight.lon, topLeft.lat]])
    await page.getByRole('tab', { name: 'Grid', exact: true }).click()
    const west = filter.getByRole('spinbutton', { name: 'West' })
    const editedWest = Math.round(topLeft.lon + (bottomRight.lon - topLeft.lon) / 2)
    await west.fill(String(editedWest))
    const search = filter.getByRole('button', { name: 'Search', exact: true })
    await search.click()
    await mapTab.click()
    await expect.poll(rectangleBounds).toEqual([[editedWest, bottomRight.lat, bottomRight.lon, topLeft.lat]])
    await expect(clearBoundary).not.toHaveClass(/leaflet-disabled/)
    await clearBoundary.click()
    await expect(chip).toHaveCount(0)
    await expect(west).toHaveValue('')
    await expect.poll(rectangleBounds).toEqual([])
    await expect(page).not.toHaveURL(/geo_location=/)

    await west.fill(String(editedWest))
    await search.click()
    await expect.poll(rectangleBounds).toEqual([[editedWest, -90, 180, 90]])
    await filter.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect.poll(rectangleBounds).toEqual([])
    await expect(clearBoundary).toHaveClass(/leaflet-disabled/)
})

test('Atlas keeps cylindrical panning and edge draws on one world', async ({ page }) => {
    const queries = await mockAtlasSearch(page)
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    await page.getByRole('combobox').first().click()
    await page.getByRole('option', { name: 'Mars', exact: true }).click()

    const edge = await page.evaluate(() => {
        const map = window.CartoCosmosMap
        map.setView([0, 400], 3, { animate: false })
        return map.getBounds().getEast()
    })
    expect(edge).toBeCloseTo(180, 0)

    await page.locator('.leaflet-draw-draw-rectangle').click()
    const [start, end] = await page.evaluate(() => {
        const map = window.CartoCosmosMap
        const { left, top } = map.getContainer().getBoundingClientRect()
        return [[5, 165], [-5, 179]].map((coords) => {
            const { x, y } = map.latLngToContainerPoint(coords)
            return [left + x, top + y]
        })
    })
    await page.mouse.move(...start)
    await page.mouse.down()
    await page.mouse.move(...end, { steps: 10 })
    await page.mouse.up()

    await expect.poll(() => queries.at(-1).bool?.must.find(
        (clause) => clause.geo_bounding_box
    )?.geo_bounding_box[locationField]).toBeDefined()
    const box = queries.at(-1).bool.must.find((clause) => clause.geo_bounding_box).geo_bounding_box[locationField]
    expect(box.top_left.lon).toBeCloseTo(165, 0)
    expect(box.bottom_right.lon).toBeCloseTo(179, 0)
})

test('Atlas clips a cylindrical draw that extends into the blank margin', async ({ page }) => {
    const queries = await mockAtlasSearch(page)
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    await page.getByRole('combobox', { name: 'Map target' }).click()
    await page.getByRole('option', { name: 'Mars', exact: true }).click()
    await page.locator('.leaflet-draw-draw-rectangle').click()

    const [start, end] = await page.evaluate(() => {
        const map = window.CartoCosmosMap
        map.setView([0, 0], 0, { animate: false })
        const { left, top } = map.getContainer().getBoundingClientRect()
        return [[5, -200], [-5, -150]].map((coords) => {
            const { x, y } = map.latLngToContainerPoint(coords)
            return [Math.round(left + x), Math.round(top + y)]
        })
    })
    await page.mouse.move(...start)
    await page.mouse.down()
    await page.mouse.move(...end, { steps: 10 })
    await page.mouse.up()

    const searchBox = () => queries.at(-1).bool?.must.find(
        (clause) => clause.geo_bounding_box
    )?.geo_bounding_box[locationField]
    await expect.poll(searchBox).toBeDefined()
    expect(searchBox().top_left.lon).toBe(-180)
    expect(searchBox().bottom_right.lon).toBeCloseTo(-150, 0)
    const outlines = await page.evaluate(() => {
        const spans = []
        window.CartoCosmosMap.eachLayer((layer) => {
            if (layer instanceof window.L.Rectangle) {
                const bounds = layer.getBounds()
                spans.push([bounds.getWest(), bounds.getEast()])
            }
        })
        return spans
    })
    expect(outlines).toEqual([[-180, searchBox().bottom_right.lon]])
})

test('Atlas keeps wrapped bounds on both edges when switching projections', async ({ page }) => {
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    const queries = await mockAtlasSearch(page, { url: '/search?gather.common.geo_location=10,70,-10,80' })
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    await page.getByRole('combobox').first().click()
    await page.getByRole('option', { name: 'Mars', exact: true }).click()
    const mapState = () => page.evaluate(() => {
        const map = window.CartoCosmosMap
        const bounds = map.options.maxBounds
        const spans = []
        map.eachLayer((layer) => {
            if (layer instanceof window.L.Rectangle) {
                const box = layer.getBounds()
                spans.push([box.getWest(), box.getEast()])
            }
        })
        return {
            projection: map.projection(),
            bounds: bounds ? [bounds.getWest(), bounds.getEast()] : null,
            spans,
        }
    })
    const cylindrical = { projection: 'EPSG:4326', bounds: [-180, 180], spans: [[10, 180], [-180, -10]] }
    await expect.poll(mapState).toEqual(cylindrical)
    await page.locator('#projectionNorthPole').click()
    await expect.poll(mapState).toEqual({ ...cylindrical, projection: 'EPSG:32661', bounds: null })
    await page.locator('#projectionCylindrical').click()
    await expect.poll(mapState).toEqual(cylindrical)
    expect(pageErrors).toEqual([])

    const filter = await expandGeoFilter(page, 'Geo Location')
    await filter.getByRole('spinbutton', { name: 'West' }).fill('15')
    await filter.getByRole('button', { name: 'Search', exact: true }).click()
    await expect.poll(mapState).toEqual({ ...cylindrical, spans: [[15, 180], [-180, -10]] })
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual({
        geo_bounding_box: {
            [locationField]: {
                top_left: { lon: 15, lat: 80 },
                bottom_right: { lon: -10, lat: 70 },
            },
        },
    })
})

test('Atlas keeps result overlays interactive inside a split polar search outline', async ({ page }) => {
    await mockAtlasSearch(page, {
        resultHits: [{
            _id: 'polar-overlay',
            _source: {
                uri: 'polar-overlay',
                gather: {
                    common: {
                        mission: 'mro', target: 'Mars', geo_location: [-174.9, 74.97],
                        geo_footprint: {
                            type: 'polygon',
                            coordinates: [[[-177, 74], [-173, 74], [-173, 76], [-177, 76], [-177, 74]]],
                        },
                    },
                    pds_archive: { file_name: 'polar-overlay.img' },
                },
            },
        }],
        activeMissions: [{ key: 'mro', doc_count: 547 }],
        geoGrid: [{ key: 'bj7d', doc_count: 547 }],
        url: '/search?gather.common.mission=mro&gather.common.geo_location=170,70,-170,80',
    })
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    const gridToggle = page.getByRole('button', { name: 'Plot center heatmap' })
    const footprintsToggle = page.getByRole('button', { name: 'Plot footprints' })
    await footprintsToggle.click()
    await gridToggle.click()
    await page.locator('#projectionNorthPole').click()

    const point = await page.evaluate(() => {
        const map = window.CartoCosmosMap
        map.setView([74.97, -174.9], 5, { animate: false })
        const { x, y } = map.latLngToContainerPoint([74.97, -174.9])
        const { left, top } = map.getContainer().getBoundingClientRect()
        return { x: left + x, y: top + y }
    })
    await page.mouse.move(point.x, point.y)
    await expect(page.locator('.leaflet-tooltip')).toHaveText('547')
    await gridToggle.click()
    await page.mouse.move(point.x, point.y)
    await expect(page.locator('#map-container').getByText('polar-overlay.img', { exact: true })).toBeVisible()
    await page.route('**/search/atlas/_search', (route) => route.fulfill({
        json: { hits: { total: { value: 0 }, hits: [] } },
    }))
    await page.mouse.click(point.x, point.y)
    await expect(page).toHaveURL(/\/record\?uri=polar-overlay/)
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
    await expect(filter.getByRole('button', { name: 'Intersects' })).toHaveAttribute('aria-pressed', 'true')
    await expect(filter.getByRole('button', { name: 'Contains' })).toBeVisible()
    await expect(filter.getByRole('button', { name: 'Disjoint' })).toBeVisible()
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
    await filter.getByRole('button', { name: 'Within' }).click()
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
    const chip = page.getByText('Geo Footprint: Within: 0°–2°N, 78°–76°W')
    await expect(chip).toBeVisible()
    await expect(page).toHaveURL(/geo_footprint=.*within/)
    await page.screenshot({ path: testInfo.outputPath('geo-footprint.png') })

    const beforeReload = queries.length
    await page.reload()
    await expect.poll(() => queries.length).toBeGreaterThan(beforeReload)
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual(withinBox)
    await expect(chip).toBeVisible()
    await expandGeoFilter(page, 'Geo Footprint')
    await expect(filter.getByRole('button', { name: 'Within' })).toHaveAttribute('aria-pressed', 'true')
    await filter.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(chip).not.toBeVisible()
})

test('Atlas preserves a nearly full wrapped range when the longitude thumbs meet', async ({ page }) => {
    const queries = await mockAtlasSearch(page)
    await addGeoFilters(page)
    const filter = await expandGeoFilter(page, 'Geo Location')
    const west = filter.getByRole('spinbutton', { name: 'West' })
    const east = filter.getByRole('spinbutton', { name: 'East' })
    await west.fill('10.02')
    await east.fill('10')
    const westThumb = filter.getByRole('slider', { name: 'West' })
    await westThumb.press('ArrowLeft')
    await expect(west).toHaveValue('10.01')
    await westThumb.press('ArrowLeft')
    await expect(west).toHaveValue('10.01')
    await filter.getByRole('slider', { name: 'East' }).press('ArrowRight')
    await expect(east).toHaveValue('10')
    await expect(filter.getByText('Longitude width: 359.99°')).toBeVisible()
    await filter.getByRole('button', { name: 'Search', exact: true }).click()
    await expect.poll(() => queries.at(-1).bool.must).toContainEqual({
        geo_bounding_box: {
            [locationField]: {
                top_left: { lon: 10.01, lat: 90 },
                bottom_right: { lon: 10, lat: -90 },
            },
        },
    })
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
    await north.press('ControlOrMeta+a')
    await north.press('-')
    await expect(search).toBeDisabled()
    await expect(northThumb).toHaveAttribute('aria-valuenow', '2.125')
    await north.press('Backspace')
    await north.press('Tab')
    await expect(north).toHaveValue('')
    await expect(north).toHaveAttribute('aria-invalid', 'false')
    await expect(northThumb).toHaveAttribute('aria-valuenow', '90')
    await expect(filter.getByRole('alert')).toHaveCount(0)
    await filter.getByRole('spinbutton', { name: 'West' }).fill('-78')
    await expect(search).toBeEnabled()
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
    const thumb = westThumb.locator('..')
    await thumb.scrollIntoViewIfNeeded()
    const { x, y, width, height } = await thumb.boundingBox()
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down()
    await page.mouse.move(x + width / 2 - 30, y + height / 2, { steps: 8 })
    const tooltip = thumb.locator('.MuiSlider-valueLabel')
    await expect(tooltip).toHaveClass(/MuiSlider-valueLabelOpen/)
    await expect(tooltip).toHaveCSS('background-color', 'rgb(23, 23, 27)')
    await expect(tooltip.locator('.MuiSlider-valueLabelLabel')).toHaveCSS('color', 'rgb(246, 246, 246)')
    await expect.poll(async () => Number(await west.inputValue())).toBeLessThan(170)
    await expect(westThumb).toHaveAttribute('aria-valuenow', await west.inputValue())
    const tooltipBox = await tooltip.boundingBox()
    const thumbBox = await thumb.boundingBox()
    const left = Math.floor(Math.min(tooltipBox.x, thumbBox.x)) - 20
    const top = Math.floor(tooltipBox.y) - 10
    await page.screenshot({
        path: testInfo.outputPath('geo-slider-tooltip.png'),
        clip: {
            x: left, y: top,
            width: Math.ceil(Math.max(tooltipBox.x + tooltipBox.width, thumbBox.x + thumbBox.width)) - left + 20,
            height: Math.ceil(thumbBox.y + thumbBox.height) - top + 10,
        },
    })
    await page.mouse.up()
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
