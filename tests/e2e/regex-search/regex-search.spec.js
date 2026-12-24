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
    await page.getByLabel('Remaining path regex').fill('atlas:.*[a')
    await expect(page.getByText('Invalid pattern.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Run search' })).toBeDisabled()
    expect(requests).toHaveLength(0)
    await page.getByRole('button', { name: 'Regex help' }).click()
    await expect(page.getByRole('dialog', { name: 'Regex help' })).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: /Document directories/ }).click()
    await expect(page.getByLabel(/URI pattern/)).toHaveValue('.*/document')
    await expect(page.getByRole('button', { name: 'Include directories', pressed: true })).toBeVisible()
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

test('toggles case and directory matching inside both editors on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const requests = []
    await page.route(/_search/, route => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ json: results() })
    })
    await page.goto('/regex-search')
    const editor = page.locator('.regex-editor')
    const caseSensitive = editor.getByRole('button', { name: 'Case sensitive' })
    const dirs = editor.getByRole('button', { name: 'Include directories' })
    await page.getByLabel('Remaining path regex').fill('/browse/.*')
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'false')
    await expect(dirs).toHaveAttribute('aria-pressed', 'false')
    const editorBox = await editor.boundingBox()
    const dirsBox = await dirs.boundingBox()
    expect(dirsBox.x + dirsBox.width).toBeLessThan(editorBox.x + editorBox.width)
    expect(dirsBox.y + dirsBox.height).toBeLessThan(editorBox.y + editorBox.height)
    await caseSensitive.press('Space')
    await dirs.click()
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'true')
    await expect(dirs).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toHaveLength(0)
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await expect(editor.getByLabel('URI pattern (custom)')).toBeVisible()
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'true')
    await expect(dirs).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect(page).toHaveURL(url => url.searchParams.get('case') === '1' && url.searchParams.get('dirs') === '1')
    await expect.poll(() => requests[0]?.query?.bool?.must).toEqual([
        { regexp: { uri: { value: 'atlas:.*:.*:.*:/.*' + '/browse/.*', case_insensitive: false } } },
    ])
    await page.reload()
    await expect(caseSensitive).toHaveAttribute('aria-pressed', 'true')
    await expect(dirs).toHaveAttribute('aria-pressed', 'true')
})

test('places the compact Search action below both editors and still submits with Enter', async ({ page }) => {
    let submitted
    await page.route(/_search/, route => {
        submitted = route.request().postDataJSON().query.bool.must[0].regexp.uri.value
        return route.fulfill({ json: results() })
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/regex-search')
    const editor = page.locator('.regex-editor')
    const composed = page.locator('.regex-composed')
    const button = page.getByRole('button', { name: 'Run search' })
    await page.getByLabel('Remaining path regex').fill('/browse/.*[.]xml')
    await expect(button).toHaveText('Search')
    const editorBox = await editor.boundingBox()
    const composedBox = await composed.boundingBox()
    const buttonBox = await button.boundingBox()
    expect(buttonBox.height).toBe(36)
    expect(buttonBox.y).toBeGreaterThan(editorBox.y + editorBox.height)
    expect(buttonBox.x).toBeGreaterThan(composedBox.x + composedBox.width)
    expect(buttonBox.x + buttonBox.width).toBeCloseTo(editorBox.x + editorBox.width, 0)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    const fullRegex = page.getByLabel('URI pattern (custom)')
    await fullRegex.fill('.*[.]IMG')
    const mobileComposed = await composed.boundingBox()
    const mobileButton = await button.boundingBox()
    expect(mobileButton.height).toBeGreaterThanOrEqual(44)
    expect(mobileButton.y).toBeGreaterThan(mobileComposed.y + mobileComposed.height)
    expect(mobileButton.x + mobileButton.width).toBeCloseTo(mobileComposed.x + mobileComposed.width, 0)
    await fullRegex.press('Enter')
    await expect(page.getByRole('heading', { name: 'No matching URIs' })).toBeVisible()
    expect(submitted).toBe('atlas:.*[.]IMG')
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
            return route.fulfill({ json: { aggregations: { values_0: { buckets: values.map(key => ({ key })) } } } })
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
    const outline = field => field.locator('..').locator('fieldset')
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
    await combo('Custom regex…').click()
    const segmentRegex = spacecraft
    await expect(segmentRegex).toBeFocused()
    expect(await widths()).toEqual(initialWidths)
    await expect(outline(segmentRegex)).toHaveCSS('border-top-color', 'rgb(28, 103, 227)')
    await expect(outline(segmentRegex)).toHaveCSS('border-top-width', '2px')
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
    await page.getByLabel('Remaining path regex').fill('/browse/.*[.]xml')
    const pattern = String.raw`atlas:pds4:mars\.2020:(perseverance|curiosity):/.*/browse/.*[.]xml`
    await expect(page.locator('.regex-composed code')).toHaveText(pattern)
    await page.getByRole('button', { name: 'Run search' }).click()
    await expect(page).toHaveURL(url => url.searchParams.has('segments') && url.searchParams.get('pattern') === pattern)
    await expect.poll(() => searches[0]?.query.bool.must[0].regexp.uri.value).toBe(pattern)
    await page.reload()
    await expect(segmentRegex).toHaveValue('perseverance|curiosity')
    await expect(container).toHaveValue('Any (.*)')
    await expect(page.getByLabel('Remaining path regex')).toHaveValue('/browse/.*[.]xml')
    await segmentRegex.press('ArrowDown')
    await expect(combo('perseverance')).toBeVisible()
    await combo('perseverance').click()
    await expect(segmentRegex).toHaveValue('perseverance')
    await expect(segmentRegex).toHaveAttribute('aria-invalid', 'false')
    await expect(page.locator('.regex-composed code')).toContainText(':perseverance:/')
})

test('caps the URI fields while the regex editor and Search row fill the composer', async ({ page }) => {
    await page.goto('/regex-search')
    const fields = page.locator('.regex-segment-fields')
    const standard = page.getByRole('combobox', { name: 'Standard' })
    const mission = page.getByRole('combobox', { name: 'Mission' })
    const outline = standard.locator('..').locator('fieldset')
    const remainingPath = page.getByLabel('Remaining path regex')
    const editor = page.locator('.regex-editor')
    const composerRow = page.locator('.regex-composer-head')
    const headerActions = composerRow.locator('.regex-header-actions')
    const submitRow = page.locator('.regex-submit-row')
    const hint = submitRow.locator('#regex-validation')
    for (const [width, height] of [[3840, 2160], [2560, 1440], [1440, 900], [1000, 900]]) {
        await page.setViewportSize({ width, height })
        const fieldsBox = await fields.boundingBox()
        expect(fieldsBox.width).toBe(Math.min(width - 32, 1040))
        expect(fieldsBox.x).toBe(16)
        for (const row of [editor, submitRow]) {
            const box = await row.boundingBox()
            expect(box.width).toBe(width - 32)
            expect(box.x).toBe(16)
        }
        await expect(hint).toBeVisible()
        const headerBox = await composerRow.boundingBox()
        expect(headerBox.x).toBe(16)
        expect(headerBox.width).toBe(width - 32)
        const actionsBox = await headerActions.boundingBox()
        expect(actionsBox.x + actionsBox.width).toBeCloseTo(width - 16, 0)
        expect((await standard.boundingBox()).y).toBe((await mission.boundingBox()).y)
    }
    await standard.focus()
    await expect(outline).toHaveCSS('border-top-color', 'rgb(28, 103, 227)')
    await expect(outline).toHaveCSS('border-top-width', '2px')
    await remainingPath.focus()
    await expect(editor).toHaveCSS('border-top-color', 'rgb(28, 103, 227)')
    await page.setViewportSize({ width: 390, height: 844 })
    const standardBox = await standard.boundingBox()
    const missionBox = await mission.boundingBox()
    expect(missionBox.x).toBe(standardBox.x)
    expect(missionBox.y).toBeGreaterThan(standardBox.y + standardBox.height)
    expect((await editor.boundingBox()).width).toBe(370)

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await expect(editor.getByLabel('URI pattern (custom)')).toBeVisible()
    expect((await editor.boundingBox()).width).toBe(1440 - 32)
    expect((await editor.boundingBox()).x).toBe(16)
})

test('tints URI inputs by mode and fits segment guidance on one desktop line', async ({ page }) => {
    await page.route(/_search/, route => route.request().postDataJSON()?.aggs
        ? route.fulfill({ status: 503, json: {} })
        : route.fulfill({ json: results() }))
    const path = segments => '/regex-search?' + new URLSearchParams({
        segments: JSON.stringify(segments),
        remainder: '/browse/.*[.]xml',
    })
    const blankCustom = { mode: 'custom', value: '' }
    await page.goto(path([{ mode: 'exact', value: 'pds4' }, { mode: 'any' },
        { mode: 'custom', value: 'perseverance|curiosity' }, { mode: 'omit' }]))
    const field = name => page.getByRole('combobox', { name, exact: true })
    const outlineInput = name => field(name).locator('..')
    const background = locator => locator.evaluate(node => getComputedStyle(node).backgroundColor)
    const editor = page.locator('.regex-editor')
    await expect(page.getByRole('button', { name: 'Run search' })).toBeEnabled()
    await expect(editor).not.toHaveClass(/regex-editor-invalid/)
    const guide = page.getByText('Custom regex: Enter a value or select Any.', { exact: true })
    const validGuide = page.getByText('Custom regex · Alternatives are grouped.', { exact: true })
    const lineCount = locator => locator.evaluate(node =>
        Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight)))
    for (const [width, height] of [[1440, 900], [3840, 2160], [390, 844]]) {
        await page.setViewportSize({ width, height })
        expect(await background(outlineInput('Standard'))).toBe('rgb(234, 244, 255)')
        expect(await background(outlineInput('Standard'))).toBe(await background(editor))
        expect(await background(outlineInput('Mission'))).toBe('rgb(212, 226, 255)')
        expect(await background(outlineInput('Spacecraft'))).toBe('rgb(244, 237, 255)')
        expect(await background(outlineInput('Bundle / volume'))).toBe('rgb(255, 243, 217)')
        if (width >= 1440) {await expect.poll(() => lineCount(validGuide)).toBe(1)}
    }
    await field('Mission').press('ArrowDown')
    const anyChip = page.getByRole('option', { name: 'Any (.*)', exact: true }).locator('code')
    expect(await background(anyChip)).toBe(await background(outlineInput('Mission')))
    const suggestionsText = 'Suggestions unavailable. Use Custom regex… to type a value.'
    const suggestions = page.getByText(suggestionsText, { exact: true })
    await expect(field('Mission')).toHaveAccessibleDescription(suggestionsText)
    for (const [width, height] of [[1440, 900], [3840, 2160]]) {
        await page.setViewportSize({ width, height })
        await expect.poll(() => lineCount(suggestions)).toBe(1)
    }
    await field('Mission').press('Escape')
    await field('Spacecraft').fill('pds4:perseverance')
    const invalidText = 'Custom regex: Do not include the URI separators : or / in this field.'
    const invalidGuide = page.getByText(invalidText, { exact: true })
    await expect(field('Spacecraft')).toHaveAccessibleDescription(invalidText)
    for (const [width, height] of [[1440, 900], [3840, 2160]]) {
        await page.setViewportSize({ width, height })
        await expect.poll(() => lineCount(invalidGuide)).toBe(1)
    }
    await field('Spacecraft').fill('')
    await expect(guide).toBeVisible()
    await page.goto(path(Array(4).fill(blankCustom)))
    for (const [width, height] of [[1440, 900], [3840, 2160]]) {
        await page.setViewportSize({ width, height })
        await expect(guide).toHaveCount(4)
        for (const item of await guide.all()) {await expect.poll(() => lineCount(item)).toBe(1)}
        const row = await page.locator('.regex-segment-fields').boundingBox()
        const last = await outlineInput('Bundle / volume').boundingBox()
        expect(last.x + last.width).toBeLessThanOrEqual(row.x + row.width + 0.5)
    }
    await page.goto(path([{ mode: 'exact', value: '' }, { mode: 'any' }, blankCustom, { mode: 'omit' }]))
    await expect(outlineInput('Standard')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

test('shows validation beside Search without shifting the results', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results() }))
    const segments = [{ mode: 'exact', value: 'pds4' }, { mode: 'any' },
        { mode: 'custom', value: 'persev.*' }, { mode: 'omit' }]
    const params = new URLSearchParams({ segments: JSON.stringify(segments), remainder: '/a' })
    await page.goto('/regex-search?' + params)
    await page.evaluate(() => document.fonts.ready)
    const custom = page.getByRole('combobox', { name: 'Spacecraft' })
    const composer = page.locator('.regex-composer')
    const warning = composer.locator('#regex-validation')
    const search = page.getByRole('button', { name: 'Run search' })
    const resultsPanel = page.getByRole('region', { name: 'Results' })
    for (const [width, height] of [[1440, 900], [3840, 2160], [390, 844]]) {
        await page.setViewportSize({ width, height })
        await custom.fill('persev.*')
        await expect(search).toBeEnabled()
        const layout = () => resultsPanel.evaluate(node => {
            const bounds = selector => node.ownerDocument.querySelector(selector).getBoundingClientRect().toJSON()
            const composerBox = bounds('.regex-composer')
            return {
                composerHeight: composerBox.height,
                resultsTop: node.getBoundingClientRect().top - composerBox.top,
                warningBox: bounds('#regex-validation'),
                composedBox: bounds('.regex-composed'),
                searchBox: bounds('.regex-run'),
            }
        })
        const { composerHeight, resultsTop } = await layout()
        for (const [value, message] of [
            ['', 'Enter a value or select Any.'],
            ['pds4:perseverance', 'Do not include the URI separators : or / in this field.'],
        ]) {
            await custom.fill(value)
            await expect(warning).toHaveText('Invalid pattern. ' + message)
            await expect(warning.locator('[title]')).toHaveAttribute('title', 'Invalid pattern. ' + message)
            await expect(search).toBeDisabled()
            const { warningBox, composedBox, searchBox, ...positions } = await layout()
            expect(warningBox.x + warningBox.width).toBeLessThan(searchBox.x)
            expect(warningBox.y + warningBox.height / 2).toBeCloseTo(searchBox.y + searchBox.height / 2, 0)
            if (width > 390) {
                expect(warningBox.x).toBeGreaterThan(composedBox.x + composedBox.width)
                expect(warningBox.y + warningBox.height / 2).toBeCloseTo(composedBox.y + composedBox.height / 2, 0)
            }
            expect(positions).toEqual({ composerHeight, resultsTop })
        }
    }
})

test('explains URI fields and regex tokens on hover and keyboard focus', async ({ page }) => {
    await page.route(/_search/, route => route.fulfill({ json: results() }))
    await page.setViewportSize({ width: 1440, height: 900 })
    const pattern = uri.replace('collection.xml', '.*[.]xml')
    await page.goto('/regex-search?pattern=' + encodeURIComponent(pattern))
    const composed = page.locator('.regex-composed')
    await expect(composed.locator('code')).toHaveText(pattern)
    const mission = composed.getByRole('button', { name: 'Mission · Exact: mars_2020' })
    await mission.hover()
    const missionNote = page.getByRole('dialog', { name: 'Mission · Exact' })
    await expect(missionNote).toContainText('literal value')
    expect((await missionNote.boundingBox()).y).toBeGreaterThan((await mission.boundingBox()).y)
    await missionNote.getByRole('link', { name: /See in Regex help/ }).hover()
    await expect(missionNote).toBeVisible()
    await page.mouse.move(1, 500)
    await expect(missionNote).toBeHidden()

    const dot = composed.getByRole('button', { name: 'Literal dot: [.]' })
    await dot.focus()
    const dotNote = page.getByRole('dialog', { name: 'Literal dot' })
    await expect(dotNote).toContainText('period itself')
    await dot.press('ArrowDown')
    const help = dotNote.getByRole('link', { name: /See in Regex help/ })
    await expect(help).toBeFocused()
    await help.press('Enter')
    const helpDialog = page.getByRole('dialog', { name: 'Regex help' })
    await expect(helpDialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(helpDialog).toBeHidden()

    await page.getByRole('button', { name: 'Edit full regex' }).click()
    await page.getByLabel('URI pattern (custom)').fill('.*<12-34>')
    await composed.getByRole('button', { name: 'Custom regex: .*<12-34>' }).hover()
    await expect(page.getByRole('dialog', { name: 'Custom regex' })).toContainText('cannot be explained reliably')
    await expect(composed.locator('code')).toHaveText('atlas:.*<12-34>')
})

test.describe('on a touch viewport', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('taps to open and dismiss one explanation at a time', async ({ page }) => {
        await page.route(/_search/, route => route.fulfill({ json: results() }))
        const pattern = uri.replace('collection.xml', '.*[.]xml')
        await page.goto('/regex-search?pattern=' + encodeURIComponent(pattern))
        const composed = page.locator('.regex-composed')
        const dot = composed.getByRole('button', { name: 'Literal dot: [.]' })
        const mission = composed.getByRole('button', { name: 'Mission · Exact: mars_2020' })
        const dotNote = page.getByRole('dialog', { name: 'Literal dot' })
        const missionNote = page.getByRole('dialog', { name: 'Mission · Exact' })
        await expect(dotNote).toBeHidden()
        await dot.tap()
        await expect(dotNote).toBeVisible()
        const box = await dotNote.boundingBox()
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(390)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.y + box.height).toBeLessThanOrEqual(844)
        await mission.tap()
        await expect(dotNote).toBeHidden()
        await expect(missionNote).toBeVisible()
        await mission.tap()
        await expect(missionNote).toBeHidden()
        await dot.tap()
        await composed.getByText('Composed regex', { exact: true }).tap()
        await expect(dotNote).toBeHidden()
        await dot.tap()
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
    await expect(page.getByRole('heading', { name: 'Start with a URI pattern' })).toBeVisible()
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
