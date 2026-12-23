import { test, expect } from '@playwright/test'
import path from 'node:path'

const keyword = { type: 'keyword' }
const mapping = { mappings: { properties: {
    gather: { properties: {
        uri: keyword,
        common: { properties: {
            mission: keyword, spacecraft: keyword, instrument: keyword, target: keyword,
            product_type: keyword, kind: keyword, mission_phase_name: keyword,
            geo_location: { type: 'geo_point' },
        } },
        time: { properties: { start_time: { type: 'date' } } },
        flyby_missions: { properties: { flight_day_number: { type: 'integer' } } },
        landed_missions: { properties: { planet_day_number: { type: 'integer' } } },
        machine_learning: { properties: { classification: { properties: {
            classifications: { properties: { class: keyword, confidence: { type: 'float' } } },
        } } } },
    } },
    archive: { properties: { mission: keyword, bundle_id: keyword } },
} } }

const mockAtlas = async (page, archiveTree = false) => {
    const requests = []
    await page.route(/\/(?:atlas|raws-test)\/_mapping/, (route) =>
        route.fulfill({ json: { backing_index: mapping } }))
    await page.route(/\/(?:atlas|raws-test)\/_search(?:\?|$)/, (route) => {
        const dsl = route.request().postDataJSON() || {}
        requests.push(dsl)
        const buckets = [{ key: 'mars_2020', doc_count: 4 }, { key: 'cas', doc_count: 3 }]
        const rawsBuckets = {
            'gather.common.mission': [{ key: 'mars_2020', doc_count: 4 }, { key: 'cassini', doc_count: 3 }],
            'gather.common.spacecraft': [{ key: 'perseverance', doc_count: 3 }, { key: 'ingenuity', doc_count: 1 }],
        }
        const isRaws = new URL(route.request().url()).pathname.endsWith('/raws-test/_search')
        if (archiveTree && dsl.collapse?.field === 'uri') {
            const parent = dsl.query.bool.must.find((clause) => clause.query_string)?.query_string.query
            const folder = parent?.includes('\\/data') ? 'images' : 'data'
            const uri = `atlas:pds4:mars_2020:perseverance:/example_bundle/${folder === 'images' ? 'data/' : ''}${folder}`
            const hits = parent?.includes('\\/images') ? [] : [folder, 'other'].map((name) => {
                const itemUri = uri.slice(0, -folder.length) + name
                return { _source: { uri: itemUri, archive: { uri: itemUri, name, fs_type: 'directory' } } }
            })
            const aggregations = Object.fromEntries(Object.entries(dsl.aggs).map(([key, agg]) => [
                key, { buckets: agg.terms.field === 'archive.bundle_id'
                    ? [{ key: 'example_bundle', doc_count: 1 }]
                    : agg.terms.field === 'archive.mission' ? buckets : [] },
            ]))
            return route.fulfill({ json: { hits: { total: { value: hits.length }, hits }, aggregations } })
        }
        const aggs = Object.fromEntries(Object.entries(dsl.aggs || {}).map(([key, agg]) => [
            key, { buckets: isRaws ? (rawsBuckets[agg.terms?.field] ?? []) : buckets },
        ]))
        return route.fulfill({ json: {
            took: 1, hits: { total: { value: 0, relation: 'eq' }, hits: [] }, aggregations: aggs,
        } })
    })
    return requests
}

const mockRawsInstance = (page, url) => page.route(url, async (route) => {
    if (route.request().resourceType() !== 'document') {
        return route.continue()
    }
    const response = await route.fetch()
    const body = (await response.text()).replace(/"APP_INSTANCE"\s*:\s*"atlas"/, '"APP_INSTANCE":"raws"')
    await route.fulfill({ response, body })
})

const capture = async (page, name) => {
    if (process.env.ATLAS_SCREENSHOT_DIR) {
        await page.screenshot({ path: path.join(process.env.ATLAS_SCREENSHOT_DIR, name + '.png'), animations: 'disabled' })
    }
}

const expectHomeLaunchActions = async (page, screenshot, names) => {
    const viewport = page.viewportSize()
    for (const [width, height, suffix] of [[viewport.width, viewport.height, ''], [375, 667, '-mobile']]) {
        await page.setViewportSize({ width, height })
        for (const name of names) {
            const link = page.getByRole('link', { name, exact: true })
            await expect(link).toHaveCSS('font-size', '15px')
            await expect(link).toBeInViewport({ ratio: 1 })
        }
        await capture(page, screenshot + suffix)
    }
    await page.setViewportSize(viewport)
}

test.use({ viewport: { width: 1440, height: 900 } })

const expectLocalMissionImages = async (page) => {
    const images = page.getByRole('article').getByRole('img')
    await expect(images).toHaveCount(6)
    for (const image of await images.all()) {
        await expect(image).toHaveAttribute('src', /^\/images\/missions\/[a-z0-9-]+-pia\d{5}\.webp$/)
        await expect(image).toHaveAttribute('title', / · PIA\d{5}$/)
        await expect.poll(() => image.evaluate(({ naturalWidth, naturalHeight }) => [naturalWidth, naturalHeight]))
            .toEqual([800, 450])
    }
}

const expectStackedHeader = async (header, mobile = false) => {
    const title = header.getByRole('heading', { name: 'Filters', exact: true })
    const subtitle = header.getByRole('group', { name: 'Filter preset' })
    await expect(subtitle).toBeVisible()
    const titleBox = await title.boundingBox()
    const subtitleBox = await subtitle.boundingBox()
    for (const name of ['reset filters', 'add filter', 'menu', ...(mobile ? ['close filters'] : [])]) {
        const action = header.getByRole('button', { name, exact: true })
        await expect(action).toBeInViewport({ ratio: 1 })
        const box = await action.boundingBox()
        expect(Math.abs(box.y + box.height / 2 - titleBox.y - titleBox.height / 2)).toBeLessThan(2)
        if (name === 'close filters') {
            expect(box.width).toBeGreaterThanOrEqual(40)
            expect(box.height).toBeGreaterThanOrEqual(40)
            expect(box.x + box.width).toBeLessThan(titleBox.x)
        }
    }
    expect(subtitleBox.y).toBeGreaterThan(titleBox.y + titleBox.height / 2)
}

test('Atlas homepage repeatedly opens distinct Search and Archive Explorer entries', async ({ page }) => {
    const requests = await mockAtlas(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Featured Missions' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Quick Links' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Search Atlas', exact: true })).toHaveAttribute('href', '/search')
    await expect(page.getByRole('link', { name: 'Browse Archive Explorer' })).toHaveAttribute('href', '/archive-explorer')
    await expect(page.getByRole('link', { name: /using the mission image/ })).toHaveCount(6)
    await expectLocalMissionImages(page)
    await expectHomeLaunchActions(page, 'atlas-home', ['Search Atlas', 'Browse Archive Explorer'])

    const home = async () => {
        await page.getByRole('button', { name: 'navigation', exact: true }).click()
        await page.getByRole('link', { name: 'Atlas Home', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Featured Missions' })).toBeVisible()
    }

    await page.getByRole('link', { name: 'Mars 2020 · Perseverance', exact: true }).click()
    await expect(page).toHaveURL(/_preset=mars-2020.*gather\.common\.mission=mars_2020/)
    await expect(page.getByRole('group', { name: 'Filter preset' })).toBeVisible()
    const presetButton = page.getByRole('button', { name: 'Filter preset: Mars 2020, change', exact: true })
    await expect(presetButton).toHaveText('Mars 2020')
    await expect(page.getByText('Controls shown in Basic Filters.', { exact: true })).toHaveCount(0)
    await capture(page, 'filters-header-unmodified')
    await expect(page.getByRole('button', { name: /quick links/i })).toBeVisible()
    await expect.poll(() => requests.some(({ query }) => JSON.stringify(query || {}).includes('"mars_2020"'))).toBe(true)
    await home()
    await page.getByRole('link', { name: 'Search Cassini using the mission image' }).click()
    await expect(page).toHaveURL(/_preset=planetary-imaging.*gather\.common\.mission=cas/)
    await expect.poll(() => requests.some(({ query }) => JSON.stringify(query || {}).includes('"cas"'))).toBe(true)

    for (const [title, id] of [['Mars 2020 · Perseverance', 'mars_2020'], ['Cassini', 'cas']]) {
        await home()
        await page.getByRole('link', { name: `Archive Explorer ${title}`, exact: true }).click()
        await expect(page).toHaveURL(new RegExp(`/archive-explorer\\?.*mission=${id}`))
        await expect.poll(() => requests.some(({ query }) =>
            JSON.stringify(query || {}).includes('"archive.mission"') &&
            JSON.stringify(query || {}).includes(`"${id}"`))).toBe(true)
    }
})

for (const destination of ['Search', 'Archive Explorer']) {
    test(`Back restores the previous homepage ${destination} mission`, async ({ page }) => {
        await mockAtlas(page)
        await page.goto('/')
        const open = (title) => page.getByRole('link', { name: `${destination} ${title}`, exact: true }).click()
        await open('Mars 2020 · Perseverance')
        await expect(page).toHaveURL(/mission=mars_2020/)
        if (destination === 'Search') {
            await expect(page.getByRole('button', { name: 'Filter preset: Mars 2020, change' })).toBeVisible()
        }
        await page.getByRole('button', { name: 'navigation', exact: true }).click()
        await page.getByRole('link', { name: 'Atlas Home', exact: true }).click()
        await open('Cassini')
        await expect(page).toHaveURL(/mission=cas/)
        if (destination === 'Search') {
            await expect(page.getByRole('button', { name: 'Filter preset: Planetary imaging, change' })).toBeVisible()
        } else {
            await expect(page.getByText('/cas', { exact: true })).toBeVisible()
        }
        await page.goBack()
        await expect(page.getByRole('heading', { name: 'Featured Missions' })).toBeVisible()
        await page.goBack()
        if (destination === 'Search') {
            await expect(page.getByRole('button', { name: 'Filter preset: Mars 2020, change' })).toBeVisible()
        } else {
            await expect(page.getByText('/mars_2020', { exact: true })).toBeVisible()
        }
        await expect(page).toHaveURL(/mission=mars_2020/)
    })
}

test('Back restores an Archive Explorer folder reached from Home', async ({ page }) => {
    await mockAtlas(page, true)
    await page.addInitScript(() => {
        navigator.clipboard.writeText = async (text) => { window.copiedFilexUrl = text }
    })
    const home = async () => {
        await page.getByRole('button', { name: 'navigation', exact: true }).click()
        await page.getByRole('link', { name: 'Atlas Home', exact: true }).click()
    }
    await page.goto('/')
    await page.getByRole('link', { name: 'Archive Explorer Mars 2020 · Perseverance', exact: true }).click()
    await page.getByRole('gridcell', { name: /^example_bundle/ }).click()
    const folder = (name) => page.getByRole('listitem').locator(`[title="${name}"]`)
    await folder('data').click()
    await folder('images').click()
    await expect(page).toHaveURL(/uri=.*\/example_bundle\/data\/images/)
    const folderUrl = page.url()
    await home()
    await page.getByRole('link', { name: 'Archive Explorer Cassini', exact: true }).click()
    await expect(page.getByText('/cas', { exact: true })).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'Featured Missions' })).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('heading', { name: /data\/images/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'images', exact: true, level: 5 })).toBeVisible()
    await expect(page).toHaveURL(folderUrl)
    await page.getByRole('button', { name: 'copy link to file explorer' }).click()
    expect(await page.evaluate(() => window.copiedFilexUrl)).toBe(folderUrl)
})

for (const [mode, query, value] of [
    ['Basic', '_text', "rover's"],
    ['Advanced', '_adv', 'gather.common.target:"rover\'s"'],
]) {
    test(`${mode} Search does not keep replacing a URL with an apostrophe`, async ({ page }) => {
        await mockAtlas(page)
        await page.addInitScript(() => {
            window.searchReplacements = 0
            const replace = history.replaceState.bind(history)
            history.replaceState = (state, title, url) => {
                if (/%27|'/.test(String(url))) {
                    window.searchReplacements++
                }
                return replace(state, title, url)
            }
        })
        await page.goto(`/search?${query}=${encodeURIComponent(value).replaceAll("'", '%27')}`)
        await expect(page.getByRole('heading', { name: mode === 'Basic' ? 'Filters' : 'Advanced Filters', exact: true })).toBeVisible()
        await expect(page.getByText('No Records Found', { exact: false })).toBeVisible()
        expect(await page.evaluate(() => window.searchReplacements)).toBe(0)
        expect(new URL(page.url()).searchParams.get(query)).toBe(value)
    })
}

test('Advanced Filters Reset can be clicked when Run and Info are present', async ({ page }) => {
    await mockAtlas(page)
    await page.goto('/search?_adv=gather.common.mission%3Acas')
    await expect(page.getByRole('button', { name: 'info for advanced filter' })).toBeVisible()
    await page.getByRole('button', { name: 'reset filters' }).click({ timeout: 3000 })
    await expect(page).toHaveURL(/_adv=$/)
})

for (const preset of ['', '&_preset=mars-2020']) {
    test(`Reload preserves empty Advanced Filters ${preset ? 'with' : 'without'} a preset`, async ({ page }) => {
        await mockAtlas(page)
        await page.goto(`/search?_adv=gather.common.mission%3Acas${preset}`)
        await expect(page.getByRole('heading', { name: 'Advanced Filters', exact: true })).toBeVisible()
        await page.goto(`/search?_adv=${preset}`)
        await page.reload()
        await expect(page.getByRole('heading', { name: 'Advanced Filters', exact: true })).toBeVisible()
        await expect(page).toHaveURL(new RegExp(`_adv=${preset}$`))
    })
}

test('Clearing Geo Location in the preset picker also erases the map rectangle', async ({ page }) => {
    const requests = await mockAtlas(page)
    await page.goto('/search?_preset=mars-2020')
    await page.getByRole('tab', { name: 'Map', exact: true }).click()
    await page.locator('.leaflet-draw-draw-rectangle').click({ timeout: 5000 })
    const box = await page.locator('.leaflet-container').first().boundingBox()
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 })
    await page.mouse.up()
    const geometry = page.locator('.leaflet-overlay-pane path[stroke="#62c6f5"]')
    await expect(geometry).toHaveCount(1)
    const bounded = () => requests.filter(({ size, query }) => size > 0 && JSON.stringify(query).includes('"geo_bounding_box"'))
    await expect.poll(() => bounded().length).toBeGreaterThan(0)
    await page.getByRole('button', { name: 'Filter preset: Mars 2020 (modified), change', exact: true }).click({ timeout: 5000 })
    const picker = page.getByRole('dialog', { name: 'Choose a filter preset' })
    await picker.getByRole('button', { name: /^Artemis II/ }).click()
    await picker.getByRole('group', { name: 'Keep or clear Geo Location' }).getByRole('button', { name: 'Clear' }).click()
    await picker.getByRole('button', { name: 'Apply and keep 0 filters', exact: true }).click()
    await expect(page.getByText(/^Geo Location:/)).toHaveCount(0)
    await expect(geometry).toHaveCount(0)
    await expect(page).not.toHaveURL(/gather\.common\.geo_location=/)
})

test('Search presets retain selected criteria, warn on removal, and support Reset', async ({ page }) => {
    await mockAtlas(page)
    await page.goto('/search?_preset=artemis-ii&gather.common.mission=artemis2&gather.flyby_missions.flight_day_number=4_to_6&gather.common.mission_phase_name=FLYBY')
    await expect(page.getByRole('button', { name: 'remove flight_day_number filter', exact: true })).toBeVisible()
    await expect(page.getByText('In layout', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Kept because it has a value', { exact: true })).toHaveCount(0)
    await expect(page).toHaveURL(/mission_phase_name=FLYBY/)
    await capture(page, 'preset-artemis')
    await capture(page, 'preset-row')
    const header = page.getByRole('group', { name: 'Filter controls' })
    await expect(header.getByRole('group', { name: 'Filter preset' }).getByRole('button')).toHaveCount(1)
    await capture(page, 'atlas-preset')
    const trigger = header.getByRole('button', { name: 'Filter preset: Artemis II (modified), change' })
    await expectStackedHeader(header)
    await expect(trigger).toHaveText('Artemis II (modified)')
    await expect(trigger.getByText('Artemis II', { exact: true })).toHaveCSS('font-weight', '700')
    await expect(trigger.getByText('(modified)', { exact: true })).toHaveCSS('font-size', '11px')
    await capture(page, 'filters-header')
    await capture(page, 'filters-header-modified')
    await capture(page, 'header-stacked')
    await capture(page, 'layout-header')
    await trigger.click()
    const picker = page.getByRole('dialog', { name: 'Choose a filter preset' })
    const search = picker.getByRole('searchbox', { name: 'Search presets' })
    await expect(search).toBeFocused()
    await expect(picker.getByText('Labels under each preset describe how it differs from the standard Atlas filters.', { exact: false })).toBeVisible()
    await expect(picker.getByText('Select a different preset, then choose Apply.', { exact: true })).toBeVisible()
    await expect(picker.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled()
    const active = picker.getByRole('button', { name: /^Artemis II/ })
    await expect(active).toHaveAttribute('aria-current', 'true')
    await expect(active.getByRole('img', { name: 'Active preset' })).toBeVisible()
    await expect(active.getByText('Features Flight Day Number', { exact: true })).toBeVisible()
    await expect(active.getByText('Hides Spacecraft', { exact: true })).toBeVisible()
    const mars = picker.getByRole('button', { name: /^Mars 2020/ })
    const preview = picker.getByRole('complementary', { name: 'Filter changes' })
    await expect(preview.getByRole('heading', { name: 'Artemis II' })).toBeVisible()
    await expect(preview.getByText('You’re already using this preset.', { exact: true })).toBeVisible()
    await expect(preview.getByText('Added', { exact: true })).toHaveCount(0)
    await expect(preview.getByText('Removed', { exact: true })).toHaveCount(0)
    await mars.hover()
    await expect(preview.getByRole('heading', { name: 'Mars 2020' })).toBeVisible()
    await expect(preview.getByRole('note')).toContainText('Presets change which filters are shown. Switching keeps your selected values, including Mission.')
    await expect(preview.getByRole('listitem').filter({ hasText: 'Kind' })).toContainText('Added')
    await expect(preview.getByRole('listitem').filter({ hasText: 'Bundle ID' })).toContainText('Added')
    await expect(preview.getByText('Removed', { exact: true })).toHaveCount(0)
    await expect(preview.getByRole('listitem').filter({ hasText: 'Flight Day Number' })).toContainText('Kept because it has a value')
    await expect(preview.getByRole('listitem').filter({ hasText: 'Mission Phase Name' })).toContainText('Kept because it has a value')
    await expect(preview.getByText('Spacecraft', { exact: true })).toHaveCount(0)
    await expect(page).toHaveURL(/_preset=artemis-ii/)
    await capture(page, 'preset-menu')
    await search.press('ArrowDown')
    await expect(preview.getByRole('heading', { name: 'Standard Atlas' })).toBeVisible()
    await search.fill('not a preset')
    await expect(picker.getByRole('status')).toHaveText('No matching presets')
    await search.press('Escape')
    await expect(picker).not.toBeVisible()
    await expect(trigger).toBeFocused()
    await trigger.click()
    await expect(search).toHaveValue('')
    await search.fill('mars 2020')
    await expect(picker.getByRole('button', { name: /^Mars 2020/ })).toBeVisible()
    await search.fill('rover instruments')
    await expect(picker.locator('[data-preset-option]')).toHaveCount(1)
    await search.press('ArrowUp')
    await expect(mars).toBeFocused()
    await mars.press('ArrowDown')
    await expect(mars).toBeFocused()
    await mars.press('Enter')
    await expect(mars).toHaveAttribute('aria-pressed', 'true')
    await picker.getByRole('button', { name: 'Apply and keep filters', exact: true }).click()
    await expect(page.getByRole('dialog')).not.toBeVisible()
    await expect(page).toHaveURL(/_preset=mars-2020.*mission=artemis2/)
    await expect(page.getByText('Kept because it has a value', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Preset changed to Mars 2020', { exact: true })).toHaveCount(0)
    await capture(page, 'preset-switched')
    await header.getByRole('button', { name: 'Filter preset: Mars 2020, change', exact: true }).click()
    await picker.getByRole('button', { name: /^ML-classified datasets/ }).hover()
    await expect(preview.getByRole('listitem')).toHaveText([
        '=Filename SearchUnchanged', '=MissionUnchanged', '=InstrumentUnchanged', '=TargetUnchanged',
        '=Product TypeUnchanged', '−KindRemoved', '↳Mission Phase NameKept because it has a value', '=Start TimeUnchanged',
        '↳Flight Day NumberKept because it has a value', '−Bundle IDRemoved', '+ML ClassAdded', '+ML ConfidenceAdded',
    ])
    await expect(preview.getByText('Kind', { exact: true })).toHaveCSS('text-decoration-line', 'line-through')
    await expect(preview.getByRole('listitem').filter({ hasText: 'Flight Day Number' })).toContainText('Kept because it has a value')
    await capture(page, 'layout-picker')
    await capture(page, 'atlas-picker')
    await capture(page, 'layout-diff-picker')
    await capture(page, 'preset-naming')
    await search.press('Escape')
    await expect(picker).not.toBeVisible()
    await page.getByRole('button', { name: /remove mission.phase.name filter/i }).click()
    const remove = page.getByRole('dialog', { name: /remove mission phase name/i })
    await expect(remove.getByText(/clears its selected values/)).toBeVisible()
    await remove.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Mission: artemis2', exact: true }).press('Delete')
    await expect(page).not.toHaveURL(/gather\.common\.mission=/)
    await page.goto('/search?_preset=artemis-ii&gather.common.mission=artemis2&gather.flyby_missions.flight_day_number=4_to_6&gather.common.mission_phase_name=FLYBY')
    await expect(page).toHaveURL(/_preset=artemis-ii/)
    await expect(page).toHaveURL(/mission=artemis2.*flight_day_number=4_to_6/)

    await page.getByRole('button', { name: 'add filter', exact: true }).click()
    const add = page.getByRole('dialog')
    await expect(add.getByText('In this preset', { exact: true })).toBeVisible()
    await expect(add.getByText('Recommended for the Artemis II preset', { exact: true })).toBeVisible()
    await expect(add.getByText('Other filters', { exact: true })).toBeVisible()
    await capture(page, 'preset-add')
    await add.getByRole('checkbox', { name: 'Bundle ID' }).check()
    await add.getByRole('checkbox', { name: 'Mission', exact: true }).uncheck()
    await add.getByRole('button', { name: 'Apply filters' }).click()
    await expect(add.getByText(/will also clear the selected values/)).toBeVisible()
    await add.getByRole('button', { name: 'Apply and clear values' }).click()
    await expect(trigger).toHaveText('Artemis II (modified)')
    await expect(page).not.toHaveURL(/gather\.common\.mission=/)
    const bundleFilter = page.getByRole('button', { name: 'remove bundle_id filter', exact: true })
    await expect(bundleFilter).toBeVisible()

    const reset = page.getByRole('button', { name: 'reset filters' })
    await reset.hover()
    await expect(page.getByRole('tooltip', { name: 'Restore preset filters and starting values' })).toBeVisible()
    await reset.click()
    await expect(page.getByRole('menuitem', { name: /reset to|clear preset/i })).toHaveCount(0)
    await expect(page).toHaveURL(/_preset=artemis-ii.*mission=artemis2/)
    await expect(bundleFilter).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Clear preset', exact: true })).toHaveCount(0)
    await trigger.click()
    const all = picker.getByRole('button', { name: /^Standard Atlas/ })
    await all.click()
    await picker.getByRole('button', { name: 'Apply and keep filters', exact: true }).click()
    await expect(page).not.toHaveURL(/_preset=/)
    await expect(page).toHaveURL(/mission=artemis2/)
    await expect(bundleFilter).toBeVisible()
    await reset.hover()
    await expect(page.getByRole('tooltip', { name: 'Restore standard Atlas filters and default values' })).toBeVisible()
    await header.getByRole('button', { name: 'Select a filter preset' }).click()
    await expect(all).toHaveAttribute('aria-current', 'true')
    await search.press('Escape')
    await reset.click()
    await expect(page).not.toHaveURL(/gather\.common\.mission=/)
    await capture(page, 'atlas-default')
})

test('Atlas preset picker stays usable on a narrow screen without the side preview', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await mockAtlas(page)
    await page.goto('/search?_preset=artemis-ii&gather.common.mission=artemis2&gather.common.mission_phase_name=FLYBY')
    await page.getByRole('button', { name: 'filters view', exact: true }).click()
    const header = page.getByRole('group', { name: 'Filter controls' })
    const trigger = header.getByRole('button', { name: 'Filter preset: Artemis II (modified), change' })
    await expect(trigger).toHaveText('Artemis II (modified)')
    await expect(trigger).toBeVisible()
    await expectStackedHeader(header, true)
    expect((await trigger.boundingBox()).height).toBeGreaterThanOrEqual(40)
    await capture(page, 'header-stacked-mobile')
    await capture(page, 'layout-mobile')
    await capture(page, 'filters-header-mobile')
    await capture(page, 'preset-row-mobile')
    const addBox = await header.getByRole('button', { name: 'add filter' }).boundingBox()
    const tapY = addBox.y + addBox.height / 2 - 19
    expect(tapY).toBeLessThan(addBox.y)
    await page.mouse.click(addBox.x + addBox.width / 2, tapY)
    const addDialog = page.getByRole('dialog')
    await expect(addDialog.getByRole('button', { name: 'Apply filters' })).toBeVisible()
    await addDialog.getByRole('button', { name: 'close', exact: true }).click()
    await trigger.click()
    const picker = page.getByRole('dialog', { name: 'Choose a filter preset' })
    const search = picker.getByRole('searchbox', { name: 'Search presets' })
    await expect(search).toBeFocused()
    await expect(picker.getByRole('complementary', { name: 'Filter changes' })).not.toBeVisible()
    await expect(picker.getByRole('note')).toContainText('Presets change which filters are shown. Switching keeps your selected values, including Mission.')
    await capture(page, 'preset-menu-mobile')
    await search.fill('planetary')
    await picker.getByRole('button', { name: /^Planetary imaging/ }).click()
    await expect(picker.getByRole('group', { name: 'Kept filters for Planetary imaging' })).toBeVisible()
    await picker.getByRole('button', { name: 'Apply and keep filters', exact: true }).click()
    await expect(page.getByRole('dialog')).not.toBeVisible()
    await expect(page).toHaveURL(/_preset=planetary-imaging.*mission=artemis2/)
    await header.getByRole('button', { name: 'close filters', exact: true }).click()
    await expect(header).toHaveCount(0)
    await expect(page).toHaveURL(/_preset=planetary-imaging.*mission=artemis2/)
})

const keptSearch = '/search?_preset=mars-2020&gather.common.mission=artemis2&gather.flyby_missions.flight_day_number=4_to_6&gather.common.mission_phase_name=FLYBY'

test('Atlas chooses kept filters in a pinned preview', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await mockAtlas(page)
    const trigger = page.getByRole('button', { name: 'Filter preset: Mars 2020 (modified), change', exact: true })
    const picker = page.getByRole('dialog', { name: 'Choose a filter preset' })
    const preview = picker.getByRole('complementary', { name: 'Filter changes' })
    const phase = preview.getByRole('group', { name: 'Keep or clear Mission Phase Name' })
    const flight = preview.getByRole('group', { name: 'Keep or clear Flight Day Number' })
    const ml = picker.getByRole('button', { name: /^ML-classified datasets/ })
    const phaseControl = page.getByRole('button', { name: /remove mission.phase.name filter/i })
    const flightControl = page.getByRole('button', { name: 'remove flight_day_number filter', exact: true })
    for (const [keepPhase, keepFlight] of [[true, false], [true, true], [false, false]]) {
        await page.goto(keptSearch)
        await trigger.click()
        const search = picker.getByRole('searchbox', { name: 'Search presets' })
        await expect(search).toBeFocused()
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('ArrowDown')
        await expect(ml).toBeFocused()
        await ml.press('Enter')
        await expect(ml).toHaveAttribute('aria-pressed', 'true')
        await expect(page).toHaveURL(/_preset=mars-2020/)
        await ml.press('Tab')
        await expect(phase.getByRole('button', { name: 'Keep' })).toBeFocused()
        await expect(phase.getByRole('button', { name: 'Keep' })).toHaveAttribute('aria-pressed', 'true')
        await expect(picker.getByRole('button', { name: 'Apply and keep filters', exact: true })).toBeVisible()
        await expect(picker.getByRole('button', { name: /^(Keep all|Clear all kept)$/ })).toHaveCount(0)
        await flight.getByRole('button', { name: 'Clear' }).click()
        await expect(flight.getByRole('button', { name: 'Clear' })).toHaveAttribute('aria-pressed', 'true')
        await expect(picker.getByRole('button', { name: 'Apply and keep 1 filter', exact: true })).toBeVisible()
        if (keepFlight) {
            await flight.getByRole('button', { name: 'Keep' }).click()
        }
        if (!keepPhase) {
            await phase.getByRole('button', { name: 'Clear' }).click()
        }
        const apply = picker.getByRole('button', {
            name: `Apply and keep ${keepFlight ? 'filters' : keepPhase ? '1 filter' : '0 filters'}`,
            exact: true,
        })
        await expect(apply).toBeVisible()
        if (keepPhase && !keepFlight) {
            const searchBox = await search.locator('..').boundingBox()
            const optionBox = await ml.boundingBox()
            const previewRow = await preview.getByRole('listitem').first().boundingBox()
            const applyBox = await apply.boundingBox()
            expect(optionBox.x).toBeCloseTo(searchBox.x, 0)
            expect(applyBox.x + applyBox.width).toBeCloseTo(previewRow.x + previewRow.width, 0)
            const rowHeights = await preview.getByRole('listitem').evaluateAll((rows) =>
                rows.map((row) => row.getBoundingClientRect().height))
            expect(new Set(rowHeights)).toEqual(new Set([36]))
            const keepButton = await phase.getByRole('button', { name: 'Keep' }).boundingBox()
            expect(keepButton.height).toBe(26)
            await capture(page, 'apply-button')
        }
        await apply.click()
        await expect(picker).not.toBeVisible()
        await expect(page.getByRole('button', { name: 'Filter preset: ML-classified datasets, change', exact: true })).toBeVisible()
        await expect(page).toHaveURL(/_preset=ml.*mission=artemis2/)
        await expect(phaseControl).toHaveCount(Number(keepPhase))
        await expect(flightControl).toHaveCount(Number(keepFlight))
        if (keepPhase) {
            await expect(page).toHaveURL(/mission_phase_name=FLYBY/)
        } else {
            await expect(page).not.toHaveURL(/mission_phase_name=/)
        }
        if (keepFlight) {
            await expect(page).toHaveURL(/flight_day_number=4_to_6/)
        } else {
            await expect(page).not.toHaveURL(/flight_day_number=/)
        }
    }
    await page.goto(keptSearch)
    await trigger.click()
    await ml.click()
    await expect(ml).toHaveAttribute('aria-pressed', 'true')
    await picker.getByRole('button', { name: /^Standard Atlas/ }).hover()
    await expect(preview.getByRole('heading', { name: 'Standard Atlas' })).toBeVisible()
    await preview.hover()
    await expect(preview.getByRole('heading', { name: 'ML-classified datasets' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(picker).not.toBeVisible()
    await expect(trigger).toBeFocused()
    await trigger.click()
    await picker.getByRole('button', { name: /^Artemis II/ }).hover()
    await expect(preview.getByRole('heading', { name: 'Artemis II' })).toBeVisible()
    await picker.getByRole('button', { name: /^Artemis II/ }).click()
    await picker.getByRole('button', { name: 'Apply and keep filters', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Filter preset: Artemis II, change', exact: true })).toBeVisible()
    await page.goto('/search?_preset=mars-2020&gather.common.mission=artemis2')
    await page.getByRole('button', { name: 'Filter preset: Mars 2020, change', exact: true }).click()
    const applyWithoutKeeps = picker.getByRole('button', { name: 'Apply', exact: true })
    await expect(applyWithoutKeeps).toBeVisible()
    await expect(applyWithoutKeeps).toBeDisabled()
    const active = picker.getByRole('button', { name: /^Mars 2020/ })
    await active.click()
    await expect(active).toHaveAttribute('aria-current', 'true')
    await expect(active).toHaveAttribute('aria-pressed', 'true')
    await expect(applyWithoutKeeps).toBeDisabled()
    await ml.click()
    await expect(ml).toHaveAttribute('aria-pressed', 'true')
    await expect(ml).not.toHaveAttribute('aria-current', 'true')
    await expect(active).toHaveAttribute('aria-pressed', 'false')
    await expect(active).toHaveAttribute('aria-current', 'true')
    await expect(page).toHaveURL(/_preset=mars-2020.*mission=artemis2/)
    await expect(applyWithoutKeeps).toBeEnabled()
    await ml.press('Tab')
    await expect(applyWithoutKeeps).toBeFocused()
    await applyWithoutKeeps.press('Enter')
    await expect(picker).not.toBeVisible()
    await expect(page).toHaveURL(/_preset=ml.*mission=artemis2/)
})

test('Atlas shows inline kept-filter choices on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await mockAtlas(page)
    await page.goto(keptSearch)
    await page.getByRole('button', { name: 'filters view', exact: true }).click()
    await page.getByRole('button', { name: 'Filter preset: Mars 2020 (modified), change', exact: true }).click()
    const picker = page.getByRole('dialog', { name: 'Choose a filter preset' })
    await expect(picker.getByRole('button', { name: 'Apply', exact: true })).toBeInViewport()
    await expect(picker.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled()
    await picker.getByRole('searchbox').fill('ML-classified')
    await picker.getByRole('button', { name: /^ML-classified datasets/ }).click()
    await expect(picker.getByRole('complementary', { name: 'Filter changes' })).not.toBeVisible()
    const inline = picker.getByRole('group', { name: 'Kept filters for ML-classified datasets' })
    await inline.getByRole('group', { name: 'Keep or clear Flight Day Number' }).getByRole('button', { name: 'Clear' }).click()
    await expect(page).toHaveURL(/_preset=mars-2020/)
    const apply = picker.getByRole('button', { name: 'Apply and keep 1 filter', exact: true })
    await expect(apply).toBeInViewport()
    const searchBox = await picker.getByRole('searchbox').locator('..').boundingBox()
    const optionBox = await picker.getByRole('button', { name: /^ML-classified datasets/ }).boundingBox()
    const applyBox = await apply.boundingBox()
    expect(optionBox.x).toBeCloseTo(searchBox.x, 0)
    expect(optionBox.width).toBeCloseTo(searchBox.width, 0)
    expect(applyBox.x).toBeCloseTo(searchBox.x, 0)
    expect(applyBox.width).toBeCloseTo(searchBox.width, 0)
    const rowHeights = await inline.getByRole('listitem').evaluateAll((rows) =>
        rows.map((row) => row.getBoundingClientRect().height))
    expect(rowHeights).toEqual([36, 36])
    const keepButton = await inline.getByRole('button', { name: 'Keep' }).first().boundingBox()
    expect(keepButton.height).toBe(32)
    await capture(page, 'apply-button-mobile')
    await apply.click()
    await expect(picker).not.toBeVisible()
    await expect(page).toHaveURL(/_preset=ml.*mission=artemis2/)
    await expect(page).toHaveURL(/mission_phase_name=FLYBY/)
    await expect(page).not.toHaveURL(/flight_day_number=/)
})

test('Planetary Raws home opens its curated preset without exposing Atlas-only actions', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1440 })
    const requests = await mockAtlas(page)
    await mockRawsInstance(page, '**/')
    await page.goto('/')
    await expect(page.getByRole('main').getByRole('heading', { name: 'Planetary Raws', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Explore Missions' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Browse Planetary Raws', exact: true })).toHaveAttribute('href', '/search')
    await expect(page.getByRole('link', { name: /Archive Explorer/ })).toHaveCount(0)
    for (const [title, id, spacecraft, preset] of [
        ['Mars 2020 · Perseverance', 'mars_2020', 'perseverance', 'mars-2020'],
        ['Mars 2020 · Ingenuity', 'mars_2020', 'ingenuity', 'mars-2020'],
        ['Mars Science Laboratory · Curiosity', 'msl', 'curiosity', 'msl'],
        ['InSight', 'insight', 'insight', 'insight'],
        ['Cassini', 'cassini', 'cassini', 'cassini'],
        ['Psyche', 'psyche', 'psyche', 'psyche'],
    ]) {
        const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
        const href = `/search?_preset=${preset}&gather.common.mission=${id}&gather.common.spacecraft=${spacecraft}`
        await expect(card.getByRole('link', { name: title, exact: true })).toHaveAttribute('href', href)
        await expect(card.getByRole('link', { name: `Browse ${title} using the mission image` })).toHaveAttribute('href', href)
        await expect(card.getByRole('link', { name: `Browse ${title}`, exact: true })).toHaveAttribute('href', href)
    }
    await expect(page.getByRole('article')).toHaveCount(6)
    const ingenuityImage = page.getByRole('img', { name: 'Ingenuity resting on the Martian surface', exact: true })
    await expect(ingenuityImage).toHaveAttribute('src', /\/images\/missions\/ingenuity-pia25881\.webp$/)
    await expect.poll(() => ingenuityImage.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
    await expectLocalMissionImages(page)
    await expectHomeLaunchActions(page, 'raws-home', ['Browse Planetary Raws'])
    await page.getByRole('link', { name: 'Browse Mars 2020 · Perseverance', exact: true }).click()
    await expect(page).toHaveURL(/_preset=mars-2020.*mission=mars_2020/)
    await expect(page).toHaveURL(/spacecraft=perseverance/)
    await expect.poll(() => requests.some(({ query }) => {
        const body = JSON.stringify(query || {})
        return body.includes('"mars_2020"') && body.includes('"perseverance"')
    })).toBe(true)
    const subtitle = page.getByRole('group', { name: 'Filter preset' })
    const missionFilter = page.getByRole('button', { name: 'information about mission filter', exact: true })
    const trigger = subtitle.getByRole('button', { name: 'Mission preset: Mars 2020, change', exact: true })
    await expect(trigger).toBeVisible()
    await expect(page.getByRole('button', { name: 'information about spacecraft filter', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'add filter', exact: true })).toBeVisible()
    await expect(missionFilter).toHaveCount(0)
    await expect(trigger).toHaveText('Mars 2020')
    await expect(page.getByText('Mission: mars_2020', { exact: true })).toBeVisible()
    await capture(page, 'raws-mission')
    await capture(page, 'raws-preset')
    await page.setViewportSize({ width: 1440, height: 900 })
    await capture(page, 'header-stacked-raws')
    await trigger.click()
    const picker = page.getByRole('dialog', { name: 'Choose a filter preset' })
    await expect(picker.getByRole('button', { name: /^Standard Planetary Raws/ })).toBeVisible()
    await expect(picker.getByRole('button', { name: /^Mars 2020/ })).toHaveAttribute('aria-current', 'true')
    for (const name of ['Mars Science Laboratory', 'InSight', 'Cassini', 'Psyche']) {
        await expect(picker.getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible()
    }

    await page.goto('/')
    await page.getByRole('link', { name: 'Browse Mars 2020 · Ingenuity', exact: true }).click()
    await expect(page).toHaveURL(/_preset=mars-2020.*mission=mars_2020.*spacecraft=ingenuity/)
    await expect(trigger).toBeVisible()
    await expect.poll(() => requests.some(({ query }) => {
        const body = JSON.stringify(query || {})
        return body.includes('"mars_2020"') && body.includes('"ingenuity"')
    })).toBe(true)
    await page.setViewportSize({ width: 375, height: 667 })
    await page.getByRole('button', { name: 'filters view', exact: true }).click()
    await expect(trigger).toBeInViewport({ ratio: 1 })
    await expect(missionFilter).toHaveCount(0)
    await capture(page, 'raws-mission-mobile')
})

test('Raws Add Filter excludes the fixed Mission only in named presets', async ({ page }) => {
    await mockAtlas(page)
    await mockRawsInstance(page, '**/search?*')
    const dialog = page.getByRole('dialog')
    const mission = dialog.getByRole('treeitem', { name: /info mission$/ })

    for (const preset of ['mars-2020', 'all']) {
        await page.goto(`/search?_preset=${preset}&gather.common.mission=mars_2020`)
        await page.getByRole('button', { name: 'add filter', exact: true }).click()
        await dialog.getByRole('treeitem', { name: 'Common' }).click()
        if (preset === 'all') {
            const checkbox = mission.getByRole('checkbox')
            await expect(checkbox).toBeChecked()
            await checkbox.click()
            await expect(checkbox).not.toBeChecked()
        } else {
            await expect(dialog.getByRole('treeitem', { name: /info mission_phase_name$/ })).toBeVisible()
            await expect(mission).toHaveCount(0)
            await expect(page).toHaveURL(/mission=mars_2020/)
        }
    }
})

for (const preset of ['', '&_preset=mars-2020']) {
    test(`Raws ignores Advanced Search URLs ${preset ? 'with' : 'without'} a preset`, async ({ page }) => {
        await mockAtlas(page)
        await mockRawsInstance(page, '**/search?*')
        await page.goto(`/search?_adv=example${preset}&gather.common.mission=mars_2020`)
        await expect(page.getByRole('heading', { name: 'Filters', exact: true })).toBeVisible()
        await expect(page.getByText('No Records Found', { exact: false })).toBeVisible()
        await expect(page).not.toHaveURL(/_adv=/)
        await expect(page).toHaveURL(/mission=mars_2020/)
    })
}

for (const mobile of [false, true]) {
    test(`Planetary Raws applies a preset immediately on ${mobile ? 'mobile' : 'desktop'}`, async ({ page }, testInfo) => {
        if (mobile) {
            await page.setViewportSize({ width: 375, height: 667 })
        }
        const requests = await mockAtlas(page)
        await mockRawsInstance(page, /\/search(?:\?|$)/)
        const picker = page.getByRole('dialog', { name: 'Choose a filter preset' })
        const search = picker.getByRole('searchbox', { name: 'Search presets' })
        const standard = picker.getByRole('button', { name: /^Standard Planetary Raws/ })
        const mars = picker.getByRole('button', { name: /^Mars 2020/ })
        const missionFilter = page.getByRole('button', { name: 'information about mission filter', exact: true })
        const standardTrigger = page.getByRole('button', { name: 'Select a mission preset', exact: true })
        const apply = picker.getByRole('button', { name: 'Apply', exact: true })
        const openMobileFilters = async () => {
            if (mobile) {
                await page.getByRole('button', { name: 'filters view', exact: true }).click()
            }
        }
        await page.goto('/search')
        await openMobileFilters()
        await expect(missionFilter).toBeVisible()
        await expect(standardTrigger).toHaveText('Select a mission preset')
        if (!mobile) {
            await capture(page, 'raws-default')
        }
        await standardTrigger.click()
        await expect(standard).toHaveAttribute('aria-current', 'true')
        await expect(mars).toBeVisible()
        await expect(search).toBeFocused()
        await expect(apply).toHaveCount(0)
        await search.press('Escape')
        await expect(standardTrigger).toBeFocused()

        const spacecraftId = mobile ? 'ingenuity' : 'perseverance'
        const spacecraftParam = new RegExp(`spacecraft=${spacecraftId}`)
        await page.goto(`/search?_preset=mars-2020&gather.common.mission=mars_2020&gather.common.spacecraft=${spacecraftId}&gather.landed_missions.planet_day_number=42_to_44`)
        await openMobileFilters()
        const marsTrigger = page.getByRole('button', { name: 'Mission preset: Mars 2020, change', exact: true })
        await expect(missionFilter).toHaveCount(0)
        const spacecraft = page.getByRole('button', { name: 'information about spacecraft filter', exact: true })
        await expect(spacecraft).toBeVisible()
        await expect(page).toHaveURL(/planet_day_number=42_to_44/)
        const panel = await page.getByRole('group', { name: 'Filter controls' }).evaluate((group) => {
            const { left, right, width } = group.parentElement.parentElement.getBoundingClientRect()
            return { left, right, width }
        })
        await marsTrigger.click()
        await expect(mars).toHaveAttribute('aria-current', 'true')
        await expect(search).toBeFocused()
        await expect(apply).toHaveCount(0)
        await expect(picker.getByRole('complementary')).toHaveCount(0)
        await expect(picker.getByRole('group', { name: /Keep or clear/ })).toHaveCount(0)
        await picker.getByRole('button', { name: 'Close preset picker', exact: true }).click()
        await expect(marsTrigger).toBeFocused()
        await expect(page).toHaveURL(/_preset=mars-2020/)
        await marsTrigger.click()
        await expect(search).toBeFocused()
        await expect(standard.getByText('Use the standard Planetary Raws filters.')).toBeVisible()
        await expect(picker).toBeInViewport({ ratio: 1 })
        const popover = await picker.boundingBox()
        const leftInset = popover.x - panel.left
        const rightInset = panel.right - (popover.x + popover.width)
        expect(leftInset).toBeGreaterThanOrEqual(0)
        expect(rightInset).toBeGreaterThanOrEqual(0)
        expect(popover.width).toBeLessThanOrEqual(panel.width)
        expect(Math.abs(leftInset - rightInset)).toBeLessThanOrEqual(1)
        testInfo.annotations.push({ type: 'widths', description: `popover ${popover.width}px; panel ${panel.width}px` })
        await capture(page, mobile ? 'raws-simple-mobile' : 'raws-simple')
        if (mobile) {
            await standard.click()
        } else {
            await search.press('ArrowDown')
            await expect(standard).toBeFocused()
            await standard.press('Enter')
        }
        await expect(picker).toBeHidden()
        await expect(standardTrigger).toBeVisible()
        await expect(page).not.toHaveURL(/_preset=/)
        await expect(page).toHaveURL(/mission=mars_2020/)
        await expect(page).toHaveURL(spacecraftParam)
        await expect(page).toHaveURL(/planet_day_number=42_to_44/)
        await expect(spacecraft).toBeVisible()
        await expect(page.getByText('Preset changed to Standard Planetary Raws', { exact: true })).toHaveCount(0)
        await expect(missionFilter).toBeVisible()
        await standardTrigger.click()
        const psyche = picker.getByRole('button', { name: /^Psyche/ })
        if (mobile) {
            await expect(search).toBeFocused()
            await search.press('ArrowUp')
            await expect(psyche).toBeFocused()
        } else {
            await search.fill('Psyche')
        }
        await expect(psyche).toBeInViewport()
        await psyche.click()
        await expect(page.getByRole('button', { name: 'Mission preset: Psyche, change', exact: true })).toBeVisible()
        await expect(page).toHaveURL(/_preset=psyche.*mission=psyche/)
        await expect(page).not.toHaveURL(/spacecraft=/)
        await expect(page).toHaveURL(/planet_day_number=42_to_44/)
        await expect(missionFilter).toHaveCount(0)
        await expect.poll(() => requests.some(({ query }) => {
            const body = JSON.stringify(query || {})
            return body.includes('"gather.common.mission"') && body.includes('"psyche"') && !body.includes(`"${spacecraftId}"`)
        })).toBe(true)
        await page.reload()
        await openMobileFilters()
        const psycheTrigger = page.getByRole('button', { name: 'Mission preset: Psyche (modified), change', exact: true })
        await expect(psycheTrigger).toHaveText('Psyche (modified)')
        await expect(missionFilter).toHaveCount(0)
        await expect(page).toHaveURL(/_preset=psyche.*mission=psyche/)
        await page.getByRole('button', { name: 'reset filters', exact: true }).click()
        await expect(page).toHaveURL(/_preset=psyche.*mission=psyche/)
        await expect(missionFilter).toHaveCount(0)
    })
}
