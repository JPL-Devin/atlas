import { expect, test } from '@playwright/test'

const uri = 'atlas:pds4:mars_2020:perseverance:/bundle/browse/collection.xml'
const fileHit = { _source: { uri, archive: { name: 'collection.xml', fs_type: 'file', size: 10044, release_id: 17 } } }
const results = (hits = [], total = hits.length) => ({ hits: { total: { value: total }, hits } })

test.beforeEach(async ({ page }) => {
    await page.route('**/_mapping', (route) => route.fulfill({ json: { atlas: { mappings: { properties: {} } } } }))
})

test('the Atlas Topbar shortcut navigates to Regex Search and marks it current', async ({ page }) => {
    await page.route(/_search/, (route) => route.fulfill({ json: results() }))
    await page.goto('/')
    const shortcut = page.getByRole('link', { name: 'go to regex search' })
    await expect(shortcut).toBeVisible()
    await expect(shortcut).not.toHaveAttribute('aria-current', 'page')
    await shortcut.click()
    await expect(page).toHaveURL(/\/regex-search$/)
    await expect(page.getByLabel('Remaining path regex')).toBeVisible()
    await expect(shortcut).toHaveAttribute('aria-current', 'page')
})

test('Planetary Raws hides the Regex Search shortcut, drawer entry and client route', async ({ page }) => {
    await page.route(/_search/, (route) => route.fulfill({ json: results() }))
    await page.route('**/', async (route) => {
        if (route.request().resourceType() !== 'document') {return route.continue()}
        const response = await route.fetch()
        const body = (await response.text()).replace(/"APP_INSTANCE"\s*:\s*"atlas"/, '"APP_INSTANCE":"raws"')
        await route.fulfill({ response, body })
    })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Planetary Raws', exact: true }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'go to regex search' })).toHaveCount(0)
    await page.getByRole('button', { name: 'navigation' }).click()
    await expect(page.getByRole('button', { name: 'close navigation' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Regex Search', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'close navigation' }).click()
    await page.evaluate(() => {
        window.history.pushState({}, '', '/regex-search')
        window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(page).toHaveURL(/\/regex-search$/)
    await expect(page.getByLabel(/URI pattern/)).toHaveCount(0)
    await expect(page.getByLabel('Remaining path regex')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Regex Search', exact: true })).toHaveCount(0)
})

test('runs the default Atlas search on entry and validates edits before sending', async ({ page }) => {
    const requests = []
    await page.route(/_search/, (route) => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ json: results() })
    })
    await page.goto('/regex-search')
    await page.getByRole('button', { name: 'navigation' }).click()
    await expect(page.getByRole('link', { name: 'Regex Search', exact: true })).toHaveAttribute('href', '/regex-search')
    await page.getByRole('button', { name: 'close navigation' }).click()
    await expect(page.getByRole('heading', { name: 'URI Regex Search', exact: true })).toHaveCount(0)
    await expect(page.getByText('Find files and directories by matching their Atlas archive URI.')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Start with a URI pattern' })).toHaveCount(0)
    await expect(page.getByLabel('Remaining path regex')).toHaveValue('.*')
    await expect(page).toHaveURL(/\/regex-search$/)
    expect(requests[0].query.bool.must[0].regexp.uri.value).toBe('atlas:.*')
    await page.getByLabel('Remaining path regex').fill('atlas:.*[a')
    await expect(page.getByText('Invalid pattern.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Run search' })).toBeDisabled()
    expect(requests).toHaveLength(1)
    await page.getByRole('button', { name: 'Regex help' }).click()
    await expect(page.getByRole('dialog', { name: 'Regex help' })).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: /Document directories/ }).click()
    await expect(page.getByLabel(/URI pattern/)).toHaveValue('.*/document')
    await expect(page.getByRole('button', { name: 'Include directories', pressed: true })).toBeVisible()
    expect(requests).toHaveLength(1)
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    await expect.poll(() => requests[1]?.query.bool.must).toEqual([{ regexp: { uri: { value: 'atlas:.*/document', case_insensitive: true } } }])
    expect(requests).toHaveLength(2)
})

test('restores the detailed help and loads a legacy example without running it', async ({ page }) => {
    const requests = []
    await page.route(/_search/, (route) => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ json: results() })
    })
    await page.goto('/regex-search')
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    await page.getByRole('button', { name: 'Regex help' }).click()
    const help = page.getByRole('dialog', { name: 'Regex help' })
    await expect(help.getByRole('heading', { name: 'Atlas URI structure' })).toBeVisible()
    await expect(help.getByRole('heading', { name: 'Reserved characters' })).toBeVisible()
    await expect(help.getByRole('table', { name: 'Standard operators' }).getByText('[^abc-]', { exact: true })).toBeVisible()
    await expect(help.getByRole('table', { name: 'Optional operators' }).getByText('@&~(abc.+)', { exact: true })).toBeVisible()
    await expect(help.getByRole('heading', { name: 'Unsupported operators' })).toBeVisible()
    await expect(help.getByRole('link', { name: 'Lucene regular expression syntax' })).toHaveAttribute(
        'href', 'https://www.elastic.co/guide/en/elasticsearch/reference/7.10/regexp-syntax.html'
    )
    await help.getByRole('button', { name: /Sol 00090–00300/ }).click()
    const editor = page.getByLabel(/URI pattern/)
    await expect(help).toBeHidden()
    await expect(editor).toHaveValue(String.raw`.*\/00<090-300>\/.*`)
    expect(requests).toHaveLength(1)
    await editor.fill(String.raw`ATLAS\:atlas:.*\.IMG`)
    await expect(editor).toHaveValue(String.raw`.*\.IMG`)
    await expect(editor).toHaveAccessibleDescription(/atlas:/)
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    await expect.poll(() => requests[1]?.query.bool.must[0].regexp.uri.value).toBe(String.raw`atlas:.*\.IMG`)
    await expect(page).toHaveURL((url) => url.searchParams.get('pattern') === String.raw`atlas:.*\.IMG`)
})

test('shows the shared snackbar for a copied link and leaves unsubmitted results empty', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const requests = []
    await page.route(/_search/, route => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ json: results() })
    })
    await page.goto('/regex-search?pattern=')
    await expect(page.getByLabel('URI pattern (custom)')).toHaveValue('')
    const resultsRegion = page.getByRole('region', { name: 'Results' })
    await expect(resultsRegion.getByRole('heading', { level: 3 })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Run search' })).toBeDisabled()
    await page.getByRole('button', { name: 'Copy search link' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter a valid pattern to copy a search link.')
    await page.getByLabel('URI pattern (custom)').fill('.*[.]xml')
    await page.getByRole('button', { name: 'Copy search link' }).click()
    await expect(page.getByRole('alert')).toHaveText('Search link copied!')
    const clipboard = await page.evaluate(() => navigator.clipboard.readText())
    expect(new URL(clipboard).searchParams.get('pattern')).toBe('atlas:.*[.]xml')
    expect(requests).toHaveLength(0)
})

test('toggles case and directory matching in both editors on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const requests = []
    await page.route(/_search/, route => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ json: results() })
    })
    await page.goto('/regex-search')
    const editor = page.locator('.regex-composer')
    const caseSensitive = editor.getByRole('button', { name: 'Case sensitive' })
    const dirs = editor.getByRole('button', { name: 'Include directories' })
    await page.getByLabel('Remaining path regex').fill('/browse/.*')
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'false')
    await expect(dirs).toHaveAttribute('aria-pressed', 'false')
    const boxBounds = await page.locator('.regex-box').boundingBox()
    expect((await dirs.boundingBox()).y).toBeGreaterThanOrEqual(boxBounds.y + boxBounds.height)
    await caseSensitive.press('Space')
    await dirs.click()
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'true')
    await expect(dirs).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toHaveLength(1)
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await expect(editor.getByLabel('URI pattern (custom)')).toBeVisible()
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'true')
    await expect(dirs).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect(page).toHaveURL(url => url.searchParams.get('case') === '1' && url.searchParams.get('dirs') === '1')
    await expect.poll(() => requests[1]?.query?.bool?.must).toEqual([
        { regexp: { uri: { value: 'atlas:.*/browse/.*', case_insensitive: false } } },
    ])
    await page.reload()
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'true')
    await expect(dirs).toHaveAttribute('aria-pressed', 'true')
})

test('keeps Search beside the box on desktop and below it on mobile, and still submits with Enter', async ({ page }) => {
    let submitted
    await page.route(/_search/, route => {
        submitted = route.request().postDataJSON().query.bool.must[0].regexp.uri.value
        return route.fulfill({ json: results() })
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/regex-search')
    const box = page.locator('.regex-box')
    const button = page.getByRole('button', { name: 'Run search' })
    await page.getByLabel('Remaining path regex').fill('/browse/.*[.]xml')
    await expect(button).toHaveText('Search')
    const boxBounds = await box.boundingBox()
    const buttonBox = await button.boundingBox()
    expect(buttonBox.x).toBeGreaterThan(boxBounds.x + boxBounds.width)
    expect(buttonBox.y + buttonBox.height / 2).toBeCloseTo(boxBounds.y + boxBounds.height / 2, 0)
    expect((await page.locator('.regex-composer').boundingBox()).height).toBeLessThanOrEqual(60)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    const fullRegex = page.getByLabel('URI pattern (custom)')
    await fullRegex.fill('.*[.]IMG')
    const mobileBox = await box.boundingBox()
    const mobileButton = await button.boundingBox()
    expect(mobileButton.height).toBeGreaterThanOrEqual(40)
    expect(mobileButton.y).toBeGreaterThanOrEqual(mobileBox.y + mobileBox.height)
    expect(mobileButton.x + mobileButton.width).toBeCloseTo(mobileBox.x + mobileBox.width, 0)
    await fullRegex.press('Enter')
    await expect.poll(() => submitted).toBe('atlas:.*[.]IMG')
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
})

test('keeps keyboard focus where it was when a search is submitted', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results() }))
    await page.goto('/regex-search')
    const path = page.getByLabel('Remaining path regex')
    await path.fill('/browse/.*[.]xml')
    await path.press('ArrowLeft')
    await path.press('Enter')
    await expect(page).toHaveURL(/browse/)
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    await expect(path).toBeFocused()
    expect(await path.evaluate(input => input.selectionStart)).toBe('/browse/.*[.]xml'.length - 1)

    // Submitting from the Search button returns focus to the button, not the input.
    await path.fill('/data/.*')
    const button = page.getByRole('button', { name: 'Run search' })
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/data/)
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    await expect(button).toBeFocused()
})

test('keeps focus on the pattern and Search button when a submitted full regex splits into URI fields', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results() }))
    await page.goto('/regex-search')
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await page.getByLabel('URI pattern (custom)').fill('pds4:mars_2020:m20:/.*/browse/.*')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('combobox', { name: 'Standard' })).toHaveValue('pds4')
    await expect(page.getByLabel('Remaining path regex')).toBeFocused()

    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await page.getByLabel('URI pattern (custom)').fill('pds3:cassini:co:/.*/data/.*')
    await page.getByRole('button', { name: 'Run search' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('combobox', { name: 'Standard' })).toHaveValue('pds3')
    await expect(page.getByRole('button', { name: 'Run search' })).toBeFocused()
})

test('restores deep-linked options and requests no more than the first 10,000 hits', async ({ page }) => {
    const requests = []
    await page.route(/_search/, (route) => {
        const body = route.request().postDataJSON()
        if (!body.query?.bool?.must?.[0]?.regexp) {return route.fulfill({ json: results() })}
        requests.push(body)
        return route.fulfill({ json: results([fileHit], 17302897) })
    })
    await page.goto('/regex-search?pattern=ATLAS%5C%3A.*&case=1&dirs=0&page=2')
    await expect(page.getByLabel(/URI pattern/)).toHaveValue('.*')
    await expect(page.getByText('17,302,897 indexed matches')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Case sensitive', pressed: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Include directories', pressed: false })).toBeVisible()
    await expect(page.getByText(/Count is before duplicate URIs are collapsed/)).toBeVisible()
    await expect(page.getByText(/Browse up to 10,000 hits/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add all results to Cart' })).toBeEnabled()
    const row = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^collection.xml/ }) })
    await expect(row.locator('.regex-row-meta')).toHaveText('9.8 KiB')
    await expect(page.getByRole('button', { name: 'Quick download collection.xml' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add collection.xml to Cart' })).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'URI details' })).toBeVisible()
    await page.getByRole('button', { name: 'Close details' }).click()
    await expect(page.getByRole('complementary', { name: 'URI details' })).toHaveCount(0)
    await page.getByRole('button', { name: /^collection.xml/ }).click()
    await expect(page.getByRole('complementary', { name: 'URI details' })).toBeVisible()
    expect(requests[0]).toMatchObject({
        from: 200, size: 200, sort: [{ uri: 'asc', release_id: 'desc' }],
        collapse: { field: 'uri' }, track_total_hits: true,
        query: { bool: { must: [{ regexp: { uri: { value: 'atlas:.*', case_insensitive: false } } }, { match: { 'archive.fs_type': 'file' } }] } },
    })
    await page.getByRole('button', { name: 'Go to page 50' }).click()
    await expect(page).toHaveURL((url) => url.searchParams.get('page') === '50')
    await expect.poll(() => requests.at(-1)?.from).toBe(9800)
    await page.reload()
    await expect(page.getByRole('button', { name: 'page 50' })).toHaveAttribute('aria-current', 'true')
    expect(requests.at(-1).from).toBe(9800)
})

test('loads and filters URI suggestions on demand and round-trips Any and custom fields', async ({ page }) => {
    const facets = []
    const searches = []
    await page.route(/_search/, route => {
        const body = route.request().postDataJSON()
        const field = body?.aggs?.values_0?.terms?.field
        if (field) {
            facets.push(body)
            if (field === 'archive.bundle_id') {return route.fulfill({ status: 503, json: {} })}
            const values = {
                'archive.pds_standard': ['pds3', 'pds4'],
                'archive.mission': body.aggs.values_0.terms.include ? ['mars.2020'] : ['mars.2020', 'msl'],
                'archive.spacecraft': ['perseverance'],
            }[field]
            return route.fulfill({ json: { aggregations: { values_0: {
                buckets: values.map(key => ({ key })),
                ...(field === 'archive.spacecraft' && { sum_other_doc_count: 0 }),
            } } } })
        }
        if (body?.query?.bool?.must?.[0]?.regexp) {searches.push(body)}
        return route.fulfill({ json: results() })
    })
    await page.goto('/regex-search')
    const standard = page.getByRole('combobox', { name: 'Standard' })
    const mission = page.getByRole('combobox', { name: 'Mission' })
    const spacecraft = page.getByRole('combobox', { name: 'Spacecraft' })
    const container = page.getByRole('combobox', { name: 'Bundle / volume' })
    const combo = name => page.getByRole('option', { name, exact: true })
    const fields = [standard, mission, spacecraft, container]
    const widths = () => Promise.all(fields.map(async field => (await field.locator('..').boundingBox()).width))
    await expect(standard).toHaveValue('Any (.*)')
    const initialWidths = await widths()
    expect(facets).toHaveLength(0)
    await standard.press('ArrowDown')
    await expect.poll(() => facets[0]?.aggs.values_0.terms.field).toBe('archive.pds_standard')
    await combo('pds4').click()
    expect(await widths()).toEqual(initialWidths)
    await mission.press('ArrowDown')
    await expect(combo('msl')).toBeVisible()
    await mission.press('Escape')
    await mission.press('ArrowDown')
    await expect(combo('msl')).toBeVisible()
    expect(facets.filter(body => body.aggs.values_0.terms.field === 'archive.mission')).toHaveLength(1)
    await mission.fill('mar')
    await expect.poll(() => facets.find(body => body.aggs.values_0.terms.include)?.aggs.values_0.terms.include).toBe('.*[mM][aA][rR].*')
    expect(facets[1]).toMatchObject({
        size: 0, track_total_hits: false,
        query: { bool: { filter: [{ term: { 'archive.pds_standard': 'pds4' } }] } },
    })
    await combo('mars.2020').click()
    await spacecraft.press('ArrowDown')
    await expect(combo('perseverance')).toBeVisible()
    const facetCount = facets.length
    await spacecraft.fill('pers')
    await expect(combo('perseverance')).toBeVisible()
    await spacecraft.fill('zzz')
    await expect(combo('perseverance')).toBeHidden()
    await page.waitForTimeout(400)
    expect(facets).toHaveLength(facetCount)
    await spacecraft.fill('')
    await expect(combo('perseverance')).toBeVisible()
    await combo('Custom regex…').click()
    const segmentRegex = spacecraft
    await expect(segmentRegex).toBeFocused()
    expect(await widths()).toEqual(initialWidths)
    await expect(page.locator('.regex-cell').filter({ has: segmentRegex })).toHaveCSS('outline-color', 'rgb(28, 103, 227)')
    await segmentRegex.fill('(perseverance')
    await expect(page.getByRole('button', { name: 'Run search' })).toBeDisabled()
    await expect(segmentRegex).toHaveAttribute('aria-invalid', 'true')
    await segmentRegex.fill('perseverance|curiosity')
    expect(await widths()).toEqual(initialWidths)
    await container.press('ArrowDown')
    await expect(page.getByText(/Suggestions unavailable/)).toBeVisible()
    await expect(combo('Custom regex…')).toBeVisible()
    await expect(combo('Skip bundle / volume')).toBeVisible()
    await combo('Skip bundle / volume').click()
    expect(await widths()).toEqual(initialWidths)
    await container.press('ArrowDown')
    await combo('Any (.*)').click()
    expect(await widths()).toEqual(initialWidths)
    await page.getByLabel('Remaining path regex').fill('.*/browse/.*[.]xml')
    const urlPattern = String.raw`atlas:pds4:mars\.2020:(perseverance|curiosity):/.*.*/browse/.*[.]xml`
    const pattern = String.raw`atlas:pds4:mars\.2020:(perseverance|curiosity):/.*/browse/.*[.]xml`
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams))
        .toEqual({ pattern: urlPattern, case: '0', dirs: '0', page: '1' })
    await expect.poll(() => searches[1]?.query.bool.must[0].regexp.uri.value).toBe(pattern)
    expect(searches).toHaveLength(2)
    await page.reload()
    await expect(segmentRegex).toHaveValue('perseverance|curiosity')
    await expect(container).toHaveValue('Any (.*)')
    await expect(page.getByLabel('Remaining path regex')).toHaveValue('.*/browse/.*[.]xml')
    await segmentRegex.press('ArrowDown')
    await expect(combo('perseverance')).toBeVisible()
    await combo('perseverance').click()
    await expect(segmentRegex).toHaveValue('perseverance')
    await expect(segmentRegex).toHaveAttribute('aria-invalid', 'false')
})

test('caps the URI cells on wide screens and stacks them two by two on mobile', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results() }))
    await page.goto('/regex-search')
    const cell = name => page.getByRole('combobox', { name, exact: true }).locator('xpath=ancestor::*[contains(@class, "regex-cell ")]')
    const names = ['Standard', 'Mission', 'Spacecraft', 'Bundle / volume']
    const box = page.locator('.regex-box')
    const path = page.locator('.regex-cell-path')
    for (const [width, height] of [[3840, 2160], [2560, 1440], [1440, 900], [1000, 900]]) {
        await page.setViewportSize({ width, height })
        const boxes = await Promise.all(names.map(name => cell(name).boundingBox()))
        boxes.forEach((bounds, i) => {
            expect(bounds.width).toBeLessThanOrEqual([120, 180, 180, 250][i])
            expect(bounds.y).toBe(boxes[0].y)
        })
        const pathBox = await path.boundingBox()
        expect(pathBox.x).toBeCloseTo(boxes[3].x + boxes[3].width, 0)
        expect(pathBox.width).toBeGreaterThanOrEqual(140)
        expect((await page.locator('.regex-composer').boundingBox()).height).toBeLessThanOrEqual(60)
        const actions = await page.getByRole('button', { name: 'Regex help' }).boundingBox()
        expect(actions.x + actions.width).toBeLessThanOrEqual(width)
    }
    await page.getByLabel('Remaining path regex').focus()
    await expect(path).toHaveCSS('outline-color', 'rgb(28, 103, 227)')
    await expect(path).toHaveCSS('outline-width', '2px')
    await expect(box).not.toHaveCSS('border-top-color', 'rgb(28, 103, 227)')
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('.regex-page-mobile')).toBeVisible()
    const [standard, mission, spacecraft] = await Promise.all(names.map(name => cell(name).boundingBox()))
    expect(mission.y).toBe(standard.y)
    expect(mission.x).toBeGreaterThan(standard.x)
    expect(spacecraft.x).toBe(standard.x)
    expect(spacecraft.y).toBeGreaterThan(standard.y)
    expect((await path.boundingBox()).y).toBeGreaterThan(spacecraft.y)
    expect((await box.boundingBox()).width).toBeLessThanOrEqual(390)

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await expect(page.getByLabel('URI pattern (custom)')).toBeVisible()
    await expect(page.getByRole('combobox')).toHaveCount(0)
    await page.getByRole('button', { name: 'Use URI fields' }).click()
    await expect(page.getByRole('combobox')).toHaveCount(4)
    await expect(page.getByLabel('Remaining path regex')).toHaveValue('.*')
    await expect(page.getByRole('combobox', { name: 'Bundle / volume' })).toHaveValue('Any (.*)')

    await page.getByRole('combobox', { name: 'Standard' }).press('ArrowDown')
    await page.getByRole('option', { name: 'pds4', exact: true }).click()
    await page.getByLabel('Remaining path regex').fill('/browse/.*')
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await expect(page.getByLabel('URI pattern (custom)')).toHaveValue('pds4:.*/browse/.*')
    await page.getByRole('button', { name: 'Use URI fields' }).click()
    await expect(page.getByLabel('Remaining path regex')).toHaveValue('/browse/.*')
    await expect(page.getByRole('combobox', { name: 'Standard' })).toHaveValue('pds4')
    await expect(page.getByRole('combobox', { name: 'Mission' })).toHaveValue('Any (.*)')
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await page.getByLabel('URI pattern (custom)').fill('.*[.]IMG')
    await expect(page.getByRole('button', { name: 'Use URI fields' })).toBeDisabled()
})

test('marks edits that the results do not reflect yet', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results([fileHit], 1) }))
    await page.goto('/regex-search?pattern=collection.*')
    const pending = page.getByText('Not yet searched. Results below are for the previous pattern.')
    await expect(page.locator('.regex-list li')).toHaveCount(1)
    await expect(pending).toBeHidden()
    await page.getByRole('button', { name: 'Include directories' }).click()
    await expect(pending).toBeVisible()
    await page.getByRole('button', { name: 'Include directories' }).click()
    await expect(pending).toBeHidden()
    await page.getByLabel(/URI pattern/).fill('other.*')
    await expect(pending).toBeVisible()
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect(pending).toBeHidden()
})

test('colors special URI values and names the invalid field', async ({ page }) => {
    await page.route(/_search/, route => route.request().postDataJSON()?.aggs
        ? route.fulfill({ status: 503, json: {} })
        : route.fulfill({ json: results() }))
    const params = new URLSearchParams({ pattern: 'atlas:pds4:.*:(perseverance|curiosity)://browse/.*[.]xml' })
    await page.goto('/regex-search?' + params)
    const field = name => page.getByRole('combobox', { name, exact: true })
    await expect(page.getByRole('button', { name: 'Run search' })).toBeEnabled()
    await expect(field('Standard')).toHaveCSS('color', 'rgb(0, 0, 0)')
    await expect(field('Mission')).toHaveCSS('color', 'rgb(23, 76, 156)')
    await expect(field('Spacecraft')).toHaveCSS('color', 'rgb(105, 68, 150)')
    await expect(field('Bundle / volume')).toHaveCSS('color', 'rgb(128, 80, 0)')
    await expect(field('Bundle / volume')).toHaveValue('Skip bundle / volume')
    await field('Mission').press('ArrowDown')
    await expect(page.getByText('Suggestions unavailable. Use Custom regex… to type a value.')).toBeVisible()
    await expect(page.getByText('Mission · Any')).toBeVisible()
    await field('Mission').press('Escape')
    const warning = page.locator('#regex-validation')
    await expect(warning).toBeHidden()
    await field('Spacecraft').fill('pds4:perseverance')
    await expect(warning).toHaveText('Invalid pattern. Spacecraft: Do not include the URI separators : or / in this field.')
    await expect(field('Spacecraft')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByRole('button', { name: 'Run search' })).toBeDisabled()
    await field('Spacecraft').fill('')
    await expect(warning).toHaveText('Invalid pattern. Spacecraft: Enter a value or select Any.')
})

test('shows validation without shifting the composer or results on desktop', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results() }))
    const params = new URLSearchParams({ pattern: 'atlas:pds4:.*:(persev.*)://a' })
    await page.goto('/regex-search?' + params)
    await page.evaluate(() => document.fonts.ready)
    const custom = page.getByRole('combobox', { name: 'Spacecraft' })
    const warning = page.locator('#regex-validation')
    const search = page.getByRole('button', { name: 'Run search' })
    const resultsPanel = page.getByRole('region', { name: 'Results' })
    for (const [width, height] of [[1440, 900], [3840, 2160]]) {
        await page.setViewportSize({ width, height })
        await custom.fill('persev.*')
        await expect(search).toBeEnabled()
        const layout = () => resultsPanel.evaluate(node => {
            const composerBox = node.ownerDocument.querySelector('.regex-composer').getBoundingClientRect()
            return { composerHeight: composerBox.height, resultsTop: node.getBoundingClientRect().top - composerBox.top }
        })
        const before = await layout()
        await custom.fill('pds4:perseverance')
        await expect(warning).toContainText('Invalid pattern. Spacecraft:')
        await expect(search).toBeDisabled()
        const box = await page.locator('.regex-box').boundingBox()
        const notice = await warning.boundingBox()
        expect(notice.x).toBeCloseTo(box.x, 0)
        expect(notice.y).toBeCloseTo(box.y + box.height, 0)
        expect(await layout()).toEqual(before)
    }
})

const hoverToken = async (page, text) => {
    const box = await page.locator('.regex-highlight [data-part]').filter({ hasText: text }).first().boundingBox()
    await page.mouse.move(box.x + box.width / 2 - 1, box.y + box.height / 2)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
}

test('explains URI cells and regex tokens on hover', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results() }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const pattern = uri.replace('collection.xml', '.*[.]xml')
    await page.goto('/regex-search?pattern=' + encodeURIComponent(pattern))
    const mission = page.getByRole('combobox', { name: 'Mission' })
    await expect(mission).toHaveValue('mars_2020')
    await mission.hover()
    const missionNote = page.getByRole('dialog', { name: 'Mission · Exact' })
    await expect(missionNote).toContainText('literal value')
    expect((await missionNote.boundingBox()).y).toBeGreaterThan((await mission.boundingBox()).y)
    const missionBox = await mission.locator('xpath=ancestor::*[contains(@class, "regex-cell ")]').boundingBox()
    expect((await missionNote.boundingBox()).y - missionBox.y - missionBox.height).toBeLessThanOrEqual(1)
    await expect(missionNote.locator('[data-popper-arrow]')).toHaveCount(0)
    // Crossing slowly from the cell into the popup must not dismiss it.
    for (let y = missionBox.y + missionBox.height - 4; y <= missionBox.y + missionBox.height + 6; y++) {
        await page.mouse.move(missionBox.x + 20, y)
        await page.waitForTimeout(120)
    }
    await expect(missionNote).toBeVisible()
    await missionNote.getByRole('link', { name: /See in Regex help/ }).hover()
    await expect(missionNote).toBeVisible()
    await page.mouse.move(1, 500)
    await expect(missionNote).toBeHidden()

    await page.getByLabel('Remaining path regex').fill('/' + 'browse/'.repeat(30) + '.*[.]xml')
    await page.getByLabel('Remaining path regex').press('End')
    const pathBox = await page.locator('.regex-editor-input').boundingBox()
    await page.mouse.move(pathBox.x + 40, pathBox.y + 10)
    await page.mouse.move(pathBox.x + 41, pathBox.y + 10)
    const literalNote = page.getByRole('dialog', { name: 'Literal text' })
    const literalBox = await literalNote.boundingBox()
    expect(literalBox.x).toBeLessThan(pathBox.x + pathBox.width)
    expect(literalBox.x + literalBox.width).toBeGreaterThan(pathBox.x)
    expect(literalBox.height).toBeLessThan(220)
    await hoverToken(page, '[.]')
    const dotNote = page.getByRole('dialog', { name: 'Literal dot' })
    await expect(dotNote).toContainText('period itself')
    await dotNote.getByRole('link', { name: /See in Regex help/ }).click()
    const helpDialog = page.getByRole('dialog', { name: 'Regex help' })
    await expect(helpDialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(helpDialog).toBeHidden()

    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await page.getByLabel('URI pattern (custom)').fill('.*<12-34>')
    await hoverToken(page, '.*<12-34>')
    await expect(page.getByRole('dialog', { name: 'Custom regex' })).toContainText('cannot be explained reliably')
})

test.describe('on a touch viewport', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('taps to open and dismiss one explanation at a time', async ({ page }) => {
        await page.route(/_search/, route => route.fulfill({ json: results() }))
        const pattern = uri.replace('collection.xml', '.*[.]xml')
        await page.goto('/regex-search?pattern=' + encodeURIComponent(pattern))
        const tapDot = async () => {
            const box = await page.locator('.regex-highlight [data-part]').filter({ hasText: '[.]' }).boundingBox()
            await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
        }
        const dotNote = page.getByRole('dialog', { name: 'Literal dot' })
        await expect(page.getByLabel('Remaining path regex')).toHaveValue('/browse/.*[.]xml')
        await expect(dotNote).toBeHidden()
        await tapDot()
        await expect(dotNote).toBeVisible()
        const box = await dotNote.boundingBox()
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(390)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.y + box.height).toBeLessThanOrEqual(844)
        await tapDot()
        await expect(dotNote).toBeHidden()
        await tapDot()
        await expect(dotNote).toBeVisible()
        await page.getByRole('combobox', { name: 'Mission' }).tap()
        await expect(dotNote).toBeHidden()
        await expect(page.getByText('Mission · Exact')).toBeVisible()
        await page.keyboard.press('Escape')
        await tapDot()
        await page.keyboard.press('Escape')
        await expect(dotNote).toBeHidden()
    })
})

test('keeps the results card the same height while loading a filtered zero-hit search', async ({ page }) => {
    let release
    const slow = new Promise((resolve) => { release = resolve })
    await page.route(/_search/, async (route) => {
        await slow
        return route.fulfill({ json: {
            timed_out: false, _shards: { failed: 0 }, hits: { total: { value: 0, relation: 'eq' } },
        } })
    })
    await page.goto('/regex-search')
    await expect(page.getByRole('progressbar', { name: 'Searching archive URIs' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const card = page.getByRole('region', { name: 'Results' })
    const { height } = await card.boundingBox()
    await page.getByLabel('Remaining path regex').fill(String.raw`ATLAS\:pds4\:nsyt\:insight_lander\:\/insight_cameras\/browse`)
    await page.getByRole('button', { name: 'Run search' }).click()
    try {
        await expect(page.getByRole('progressbar', { name: 'Searching archive URIs' })).toBeVisible()
        expect((await card.boundingBox()).height).toBe(height)
    } finally {
        release()
    }
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
})

test('keeps the composer and results flush with the viewport on desktop and mobile', async ({ page }) => {
    await page.route(/_search/, (route) => route.fulfill({ json: results([fileHit]) }))
    await page.goto('/regex-search?pattern=collection.*')
    await expect(page.getByText('1 indexed match')).toBeVisible()
    const composer = page.locator('form').filter({ has: page.getByLabel(/URI pattern/) })
    const resultsPanel = page.getByRole('region', { name: 'Results' })
    const details = page.getByRole('complementary', { name: 'URI details' })
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 })
        await expect.poll(async () => (await composer.boundingBox()).width).toBe(width)
        const composerBox = await composer.boundingBox()
        const resultsBox = await resultsPanel.boundingBox()
        expect(composerBox.x).toBe(0)
        expect(resultsBox.x).toBe(0)
        await expect.poll(async () => {
            const [form, panel] = await Promise.all([composer.boundingBox(), resultsPanel.boundingBox()])
            return panel.y - (form.y + form.height)
        }).toBe(0)
        if (width === 1440) {
            const detailsBox = await details.boundingBox()
            expect(detailsBox.width).toBe(512)
            expect(detailsBox.x).toBe(resultsBox.width)
            expect(detailsBox.x + detailsBox.width).toBe(width)
            const divider = page.getByRole('separator', { name: 'Resize preview' })
            const handleBox = await divider.boundingBox()
            const x = handleBox.x + handleBox.width / 2 + 2
            const y = handleBox.y + 32
            await page.mouse.move(x, y)
            await page.mouse.down()
            for (const distance of [16, 32, 48, 64, 80]) {
                await page.mouse.move(x - distance, y)
                await expect.poll(async () => (await details.boundingBox()).width).toBe(512 + distance)
            }
            await page.mouse.up()
            await expect.poll(async () => (await details.boundingBox()).width).toBe(592)
            expect((await resultsPanel.boundingBox()).width).toBe(width - 592)
            await divider.press('ArrowRight')
            await expect.poll(async () => (await details.boundingBox()).width).toBe(576)
        } else {
            await expect(details).toBeHidden()
            await expect(page.getByRole('separator', { name: 'Resize preview' })).toHaveCount(0)
            expect(resultsBox.width).toBe(width)
        }
    }
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`pins pagination below the scrolling results at ${viewport.width}px and resets the list on page change`, async ({ page }) => {
        await page.setViewportSize(viewport)
        const hits = Array.from({ length: 200 }, (_, i) => ({
            _source: {
                ...fileHit._source,
                uri: uri.replace('collection.xml', `collection-${i}.xml`),
                archive: { ...fileHit._source.archive, name: `collection-${i}.xml` },
            },
        }))
        let release
        const slow = new Promise((resolve) => { release = resolve })
        await page.route(/_search/, async (route) => {
            if (route.request().postDataJSON().from === 200) {
                await slow
                return route.fulfill({ json: results([fileHit], 201) })
            }
            return route.fulfill({ json: results(hits, 201) })
        })
        await page.goto(`/regex-search?pattern=${encodeURIComponent(uri.replace('collection.xml', 'collection.*'))}`)
        const region = page.getByRole('region', { name: 'Results' })
        const heading = region.getByRole('heading', { name: 'Results' })
        const list = region.locator('.regex-result-scroll')
        const first = list.getByRole('button', { name: /^collection-0\.xml/ })
        const last = list.getByRole('button', { name: /^collection-199\.xml/ })
        const next = page.getByRole('button', { name: 'Go to page 2' })
        const footer = region.locator('.regex-pagination')
        await expect(first).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        const outerOverflow = await page.getByRole('main').evaluate((main) => main.scrollHeight - main.clientHeight)
        if (viewport.width === 390) {
            expect(outerOverflow).toBeGreaterThan(0)
            await footer.scrollIntoViewIfNeeded()
            await expect(list.getByRole('button', { name: /^collection-5\.xml/ })).toBeInViewport({ ratio: 1 })
        } else {
            expect(outerOverflow).toBe(0)
        }
        await expect(first).toBeInViewport({ ratio: 1 })
        await expect(next).toBeInViewport({ ratio: 1 })
        expect((await region.boundingBox()).y + (await region.boundingBox()).height).toBeCloseTo(viewport.height, 0)
        const footerBox = await footer.boundingBox()
        await list.evaluate((element) => { element.scrollTop = element.scrollHeight })
        await expect(last).toBeInViewport()
        await expect(first).not.toBeInViewport()
        await expect(heading).toBeInViewport({ ratio: 1 })
        expect(await footer.boundingBox()).toEqual(footerBox)
        await next.click()
        try {
            await expect(region.getByRole('progressbar', { name: 'Searching archive URIs' })).toBeInViewport({ ratio: 1 })
            expect(await list.evaluate((element) => element.scrollTop)).toBe(0)
            expect(await footer.boundingBox()).toEqual(footerBox)
        } finally {
            release()
        }
        await expect(page.getByRole('button', { name: 'page 2' })).toHaveAttribute('aria-current', 'true')
        await expect(region).toHaveAttribute('aria-busy', 'false')
        await expect(list.getByRole('button', { name: /^collection\.xml/ })).toBeInViewport()
        expect(await footer.boundingBox()).toEqual(footerBox)
    })
}

test('delays a circular loader, shows timeout and request errors, and retries the same search', async ({ page }) => {
    const requests = []
    let release
    const slow = new Promise((resolve) => { release = resolve })
    await page.route(/_search/, async (route) => {
        const body = route.request().postDataJSON()
        if (!body.query?.bool?.must?.[0]?.regexp) {return route.fulfill({ json: results() })}
        requests.push(body)
        if (requests.length === 1) {
            await slow
            return route.fulfill({ status: 504, json: { message: 'Endpoint request timed out' } })
        }
        if (requests.length === 2) {return route.abort('failed')}
        return route.fulfill({ json: results([fileHit]) })
    })
    await page.goto('/regex-search?pattern=collection.*&dirs=1')
    const progress = page.getByRole('progressbar', { name: 'Searching archive URIs' })
    await expect(progress).toBeVisible()
    release()
    await expect(page.getByRole('alert')).toContainText('Search timed out')
    await expect(progress).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Retry search' }).click()
    await expect(page.getByRole('alert')).toContainText('Search request failed')
    await page.getByRole('button', { name: 'Retry search' }).click()
    await expect(page.getByText('1 indexed match')).toBeVisible()
    await expect(page.getByLabel(/URI pattern/)).toHaveValue('collection.*')
    expect(requests).toEqual([requests[0], requests[0], requests[0]])
})

test('previews full archive metadata and drops stale related files when selection changes', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const labelUri = uri.replace('collection.xml', 'old-label.xml')
    const directoryUri = uri.slice(0, uri.lastIndexOf('/'))
    const directory = { _source: { uri: directoryUri, archive: { name: 'browse', fs_type: 'directory' } } }
    const file = { _source: { ...fileHit._source, archive: { ...fileHit._source.archive, mission: 'mars_2020', instrument: 'cachecam' },
        gather: { pds_archive: { related: { label: { uri: labelUri } } } },
    } }
    let releaseLookup
    const holdLookup = new Promise((resolve) => { releaseLookup = resolve })
    await page.route(/_search/, async (route) => {
        if (!route.request().postDataJSON().query?.bool?.must?.[0]?.regexp) {
            await holdLookup
            return route.fulfill({ json: results([{ _source: { uri, gather: {
                common: { instrument: 'NAVCAM' },
                pds_archive: { related: { label: { uri: labelUri } } },
            } } }]) })
        }
        return route.fulfill({ json: results([file, directory]) })
    })
    const lookup = page.waitForRequest((request) => request.url().includes('_search') &&
        request.postDataJSON()?._source?.includes('gather.common.instrument') &&
        request.postDataJSON()?.query?.bool?.must?.some((clause) => clause.exists?.field === 'gather.common'))
    await page.goto('/regex-search?pattern=collection.*&dirs=1')
    const details = page.getByRole('complementary', { name: 'URI details' })
    try {
        await expect(details.getByRole('heading', { name: 'collection.xml' })).toBeVisible()
        await expect(details.getByText('cachecam', { exact: true })).toBeVisible()
        await expect(details.getByText(/CacheCam is used inside the sample caching system/)).toBeVisible()
        await expect(details.locator('.InstrumentBlurbCard')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
        await expect(details.getByRole('link', { name: 'open old-label.xml' })).toBeVisible()
        await expect(details.getByRole('button', { name: 'quick download' })).toBeEnabled()
        await expect(details.getByRole('combobox')).toHaveCount(0)
        await details.getByRole('button', { name: uri, exact: true }).press('Enter')
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(uri)
        await lookup
        await page.getByRole('button', { name: /^browse/ }).click()
    } finally {
        releaseLookup()
    }
    await expect(details.getByRole('heading', { name: 'browse' })).toBeVisible()
    await expect(details.getByRole('link', { name: 'open old-label.xml' })).toHaveCount(0)
    await expect(details.getByText(/aid the rover in navigating Martian terrain/)).toHaveCount(0)
    await expect(details.getByRole('link', { name: /^(view|open)$/ })).toHaveCount(0)
    await expect(details.getByRole('button', { name: 'quick download' })).toHaveCount(0)
    await expect(details.getByRole('button', { name: 'add to cart' })).toBeEnabled()

    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(details).toBeHidden()
    await page.getByRole('button', { name: /^collection.xml/ }).click()
    await expect(details.getByRole('heading', { name: 'collection.xml' })).toBeVisible()
    await details.getByRole('button', { name: 'Close details' }).click()
    await expect(details).toBeHidden()
})
