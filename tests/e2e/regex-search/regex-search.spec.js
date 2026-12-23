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
    const shortcut = page.getByRole('button', { name: 'go to regex search' })
    await expect(shortcut).toBeVisible()
    await expect(shortcut).not.toHaveAttribute('aria-current', 'page')
    await shortcut.click()
    await expect(page).toHaveURL(/\/regex-search$/)
    await expect(page.getByLabel(/URI pattern/)).toBeVisible()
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
    await expect(page.getByRole('button', { name: 'go to regex search' })).toHaveCount(0)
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
    await expect(page.getByRole('heading', { name: 'Regex Search', exact: true })).toHaveCount(0)
})

test('opens from Atlas navigation with composer first and examples; validates before sending', async ({ page }) => {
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
    await expect(page.getByRole('heading', { name: 'Start with a URI pattern' })).toBeVisible()
    const patternInput = page.getByLabel(/URI pattern/)
    await patternInput.fill('atlas:.*[a')
    await expect(page.getByText('Invalid pattern.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Run search' })).toBeDisabled()
    expect(requests).toHaveLength(0)
    await page.getByRole('button', { name: 'Regex help' }).click()
    await expect(page.getByRole('dialog', { name: 'Regex help' })).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: /Document directories/ }).click()
    await expect(patternInput).toHaveValue('.*/document')
    await expect(page.getByLabel('Include directories')).toBeChecked()
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    expect(requests[0].query.bool.must).toEqual([{ regexp: { uri: { value: 'atlas:.*/document', case_insensitive: true } } }])
})

test('restores the detailed help and loads a legacy example without running it', async ({ page }) => {
    const requests = []
    await page.route(/_search/, (route) => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ json: results() })
    })
    await page.goto('/regex-search')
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
    expect(requests).toHaveLength(0)
    await editor.fill(String.raw`ATLAS\:atlas:.*\.IMG`)
    await expect(editor).toHaveValue(String.raw`.*\.IMG`)
    await expect(editor).toHaveAccessibleDescription(/atlas:/)
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    expect(requests[0].query.bool.must[0].regexp.uri.value).toBe(String.raw`atlas:.*\.IMG`)
    await expect(page).toHaveURL((url) => url.searchParams.get('pattern') === String.raw`atlas:.*\.IMG`)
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
    await expect(page.getByLabel('Case sensitive')).toBeChecked()
    await expect(page.getByLabel('Include directories')).not.toBeChecked()
    await expect(page.getByText(/Count is before duplicate URIs are collapsed/)).toBeVisible()
    await expect(page.getByText(/Browse up to 10,000 hits/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add all results to Cart' })).toBeEnabled()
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
    await expect(page.getByRole('heading', { name: 'Start with a URI pattern' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const card = page.getByRole('region', { name: 'Results' })
    const { height } = await card.boundingBox()
    await page.getByLabel(/URI pattern/).fill(String.raw`ATLAS\:pds4\:nsyt\:insight_lander\:\/insight_cameras\/browse`)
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
        expect(resultsBox.y).toBe(composerBox.y + composerBox.height)
        if (width === 1440) {
            const detailsBox = await details.boundingBox()
            expect(detailsBox.width).toBe(512)
            expect(detailsBox.x).toBe(resultsBox.width)
            expect(detailsBox.x + detailsBox.width).toBe(width)
            const divider = page.getByRole('separator', { name: 'Resize preview' })
            const handleBox = await divider.boundingBox()
            const x = handleBox.x + handleBox.width / 2
            const y = handleBox.y + 32
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.mouse.move(x - 80, y)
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

test('scrolls the delayed spinner into view when paging from the bottom of a long list', async ({ page }) => {
    const hits = Array.from({ length: 200 }, (_, i) => ({
        _source: { ...fileHit._source, uri: uri.replace('collection.xml', `collection-${i}.xml`) },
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
    await page.goto('/regex-search?pattern=collection.*')
    const next = page.getByRole('button', { name: 'Go to page 2' })
    await next.scrollIntoViewIfNeeded()
    await expect(page.getByRole('heading', { name: 'Results' })).not.toBeInViewport()
    await next.click()
    try {
        await expect(page.getByRole('progressbar', { name: 'Searching archive URIs' })).toBeInViewport()
    } finally {
        release()
    }
    await expect(page.getByRole('button', { name: 'page 2' })).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('button', { name: /^collection.xml/ })).toBeInViewport()
})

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

test('previews full archive metadata and drops stale related files when selection changes', async ({ page }) => {
    const labelUri = uri.replace('collection.xml', 'old-label.xml')
    const directoryUri = uri.slice(0, uri.lastIndexOf('/'))
    const directory = { _source: { uri: directoryUri, archive: { name: 'browse', fs_type: 'directory' } } }
    const file = { _source: { ...fileHit._source, archive: { ...fileHit._source.archive, instrument: 'cachecam' },
        gather: { pds_archive: { related: { label: { uri: labelUri } } } },
    } }
    let releaseLookup
    const holdLookup = new Promise((resolve) => { releaseLookup = resolve })
    await page.route(/_search/, async (route) => {
        if (!route.request().postDataJSON().query?.bool?.must?.[0]?.regexp) {
            await holdLookup
            return route.fulfill({ json: results([file]) })
        }
        return route.fulfill({ json: results([file, directory]) })
    })
    const lookup = page.waitForRequest((request) => request.url().includes('_search') &&
        request.postDataJSON()?.query?.bool?.must?.some((clause) => clause.exists?.field === 'gather.common'))
    await page.goto('/regex-search?pattern=collection.*&dirs=1')
    const details = page.getByRole('complementary', { name: 'URI details' })
    try {
        await expect(details.getByRole('heading', { name: 'collection.xml' })).toBeVisible()
        await expect(details.getByText('cachecam', { exact: true })).toBeVisible()
        await expect(details.getByRole('button', { name: 'open old-label.xml' })).toBeVisible()
        await expect(details.getByRole('button', { name: 'quick download' })).toBeEnabled()
        await expect(details.getByRole('combobox')).toHaveCount(0)
        await lookup
        await page.getByRole('button', { name: /^browse/ }).click()
    } finally {
        releaseLookup()
    }
    await expect(details.getByRole('heading', { name: 'browse' })).toBeVisible()
    await expect(details.getByRole('button', { name: 'open old-label.xml' })).toHaveCount(0)
    await expect(details.getByRole('button', { name: /^(view|open|quick download)$/ })).toHaveCount(0)
    await expect(details.getByRole('button', { name: 'add to cart' })).toBeEnabled()

    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(details).toBeHidden()
    await page.getByRole('button', { name: /^collection.xml/ }).click()
    await expect(details.getByRole('heading', { name: 'collection.xml' })).toBeVisible()
    await details.getByRole('button', { name: 'Close details' }).click()
    await expect(details).toBeHidden()
})
