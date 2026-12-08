import { expect, test } from '@playwright/test'

test.use({ timezoneId: 'UTC' })

test('restores history settings and cart selection without downloading', async ({ page }) => {
    const file = {
        type: 'file',
        item: { uri: `atlas:pds4:mission:craft:/${'long_archive_directory/'.repeat(5)}product.img`, related: { src: { size: 1024 } } },
    }
    await page.addInitScript((item) => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([item]))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'zip-test', name: 'pdsimg-atlas-zip_stamp.zip', method: 'zip', filename: 'pdsimg-atlas-zip_stamp.zip',
            date: '2026-12-04T00:18:31.439Z', items: [item], productKeys: ['src'], size: 126480000,
            count: 1, union: true, status: 'Completed',
        }]))
    }, file)
    await page.goto('/cart')
    await expect(page.getByText('1 of 1 selected')).toBeVisible()
    await expect(page.getByText(/^Downloaded /)).toBeVisible()
    const card = page.locator('[cart-index="0"]')
    const cardBox = await card.boundingBox()
    const checkboxBox = await card.getByRole('checkbox').boundingBox()
    expect(checkboxBox.x - cardBox.x).toBeLessThan(30)
    expect(checkboxBox.y - cardBox.y).toBeLessThan(30)
    await page.getByRole('checkbox', { name: 'Select all visible items' }).uncheck()
    await expect(page.getByText('0 of 1 selected')).toBeVisible()
    await page.getByRole('tab', { name: /Previously downloaded/ }).click()
    const detail = page.getByRole('region', { name: 'Download details' })
    const label = 'ZIP download, Dec 4, 2026 00:18'
    const row = page.getByRole('article', { name: label })
    const showDetails = row.getByRole('button', { name: `Show details for ${label}` })
    await expect(page.getByRole('heading', { name: 'Dec 4, 2026' })).toBeVisible()
    await expect(row.getByRole('heading')).toHaveCount(0)
    await expect(row.getByText('pdsimg-atlas-zip_stamp.zip')).toHaveCount(0)
    await expect(row.getByText('ZIP', { exact: true })).toHaveCSS('background-color', 'rgb(231, 231, 231)')
    await expect(detail).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Download Your Products' })).toBeHidden()
    await showDetails.click()
    await expect(detail.getByText('Method: ZIP')).toBeVisible()
    await expect(detail.getByText('Product types: Primary Product / File')).toBeVisible()
    await expect(detail.getByText('Union: On')).toBeVisible()
    await expect(detail.getByText('What Atlas saved', { exact: false })).toHaveCount(0)
    await expect(detail.getByLabel('Example file tree')).toHaveCount(0)
    const item = detail.getByRole('article')
    await expect(item.getByRole('heading', { name: 'product.img' })).toBeVisible()
    await expect(item.locator('[data-cart-metrics]')).toHaveText(/1\.0 KiB\s*1 file/)
    await expect(item.locator('[data-cart-preview] svg')).toBeVisible()
    await expect(item.getByRole('checkbox')).toHaveCount(0)
    await expect(item.getByRole('button')).toHaveCount(0)
    await expect(item.getByRole('link')).toHaveCount(0)
    await expect(page.getByText('Completed', { exact: true })).toBeVisible()
    await row.getByRole('button', { name: `Hide details for ${label}` }).click()
    await row.getByRole('button', { name: 'More restore options' }).click()
    await page.getByRole('menuitem', { name: 'Replace cart' }).click()
    await page.getByRole('button', { name: 'Confirm' }).click()
    await expect(page.getByText('Download restored to your cart.')).toBeVisible()
    await expect(page.getByText('1 of 1 selected')).toBeVisible()
    await expect(page.getByRole('radio', { name: /^ZIP/i })).toBeChecked()
    await expect(page.getByRole('switch', { name: 'Union all by archive path' })).toBeChecked()
    await expect(page.getByText(/^pdsimg-atlas-zip_\d{4}-\d{2}-\d{2}T\d{2}_\d{2}_\d{2}_\d{3}\.zip$/)).toBeVisible()

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('tab', { name: /Previously downloaded/ }).click()
    await expect(page.getByRole('tab', { name: 'Previously downloaded 1' }).getByText('History', { exact: true })).toBeVisible()
    await expect(row.getByText('120.6 MiB', { exact: true })).toHaveCSS('white-space', 'nowrap')
    await showDetails.click()
    await item.scrollIntoViewIfNeeded()
    await expect(item).toBeInViewport({ ratio: 1 })
    const actions = row.getByRole('group', { name: 'Download actions' })
    for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 })
        const buttons = [
            actions.getByRole('button', { name: 'Restore to cart' }),
            actions.getByRole('button', { name: 'More restore options' }),
            actions.getByRole('button', { name: 'More download actions' }),
            actions.getByRole('button', { name: `Hide details for ${label}` }),
        ]
        await expect.poll(async () => {
            const [cardBounds, bar, ...boxes] = await Promise.all([
                row.boundingBox(), actions.boundingBox(), ...buttons.map((button) => button.boundingBox()),
            ])
            return Boolean(cardBounds && bar && bar.x + bar.width <= cardBounds.x + cardBounds.width &&
                boxes.every((box) => box && box.y >= bar.y - 1 &&
                box.y + box.height <= bar.y + bar.height + 1 && box.x + box.width <= bar.x + bar.width + 1) &&
                Math.max(...boxes.map((box) => box.y)) - Math.min(...boxes.map((box) => box.y)) < 2)
        }).toBe(true)
    }
    await row.getByRole('button', { name: 'Restore to cart', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'Cart 1' })).toHaveAttribute('aria-selected', 'true')
})

test('cart names, shortened paths and responsive layouts keep items readable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const uri = 'atlas:pds4:mission:craft:/bundle/data/sol/long-folder-name/'
    await page.route('https://cart-previews.test/**', (route) => route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="navy"/></svg>',
    }))
    await page.addInitScript((folderUri) => {
        const folder = { type: 'directory', item: { uri: folderUri } }
        const image = { type: 'image', item: { uri: folderUri + 'example.img', related: {
            browse: { uri: 'https://cart-previews.test/image.svg' },
        } } }
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'query', item: { query: { bool: { must: [
                { term: { 'gather.common.mission': 'mars_2020' } },
                { match: { instrument: 'navcam' } },
            ] } }, images: ['https://cart-previews.test/first.svg', 'https://cart-previews.test/second.svg'],
                total: 24, related: { src: { count: 2, size: 1048576 } } } },
            folder,
            image,
        ]))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'folder-zip', name: 'Folder archive', method: 'zip', filename: 'folder.zip',
            date: '2026-12-04T00:18:31Z', items: [folder, image], productKeys: ['src'], status: 'Completed',
        }]))
        localStorage.setItem('atlas-cart-view', 'list')
    }, uri)
    await page.goto('/cart')
    const first = page.locator('[cart-index="0"]')
    const second = page.locator('[cart-index="1"]')
    const image = page.locator('[cart-index="2"]')
    await expect(first.getByRole('heading', { name: 'mission=mars_2020 / instrument=navcam' })).toBeVisible()
    await expect(second.getByRole('heading', { name: 'long-folder-name' })).toBeVisible()
    const grid = page.locator('#CartViewContent')
    const title = first.getByRole('heading')
    const previews = first.locator('img')
    await expect(previews).toHaveCount(2)
    await expect.poll(() => previews.evaluateAll((images) => images.every((image) => image.naturalWidth > 0))).toBe(true)
    await expect(first.getByText(/\+22\s*more/)).toBeVisible()
    const strips = grid.locator('[data-cart-preview]')
    await expect(image.locator('[data-cart-preview] img')).toBeVisible()
    const placeholder = second.locator('[data-cart-preview]')
    await expect(placeholder.locator('img')).toHaveCount(0)
    await expect(placeholder.locator('svg')).toBeVisible()
    await expect(first.locator('[data-cart-bar]').getByRole('button', { name: 'Open query in Search' })).toBeVisible()
    await expect(image.locator('[data-cart-bar]').getByRole('button', { name: 'download product' })).toBeVisible()
    const checkRegister = async () => {
        const [strip, folderStrip, imageStrip, name, metrics, folderMetrics, imageMetrics, path, a, b, c] = await Promise.all([
            strips.first().boundingBox(), placeholder.boundingBox(), strips.last().boundingBox(), title.boundingBox(),
            first.locator('[data-cart-metrics]').boundingBox(), second.locator('[data-cart-metrics]').boundingBox(),
            image.locator('[data-cart-metrics]').boundingBox(), first.locator('code').boundingBox(),
            first.boundingBox(), second.boundingBox(), image.boundingBox(),
        ])
        for (const otherStrip of [folderStrip, imageStrip]) {
            expect(strip.x).toBeCloseTo(otherStrip.x)
            expect(strip.width).toBeCloseTo(otherStrip.width)
            expect(strip.height).toBeCloseTo(otherStrip.height)
        }
        for (const otherMetrics of [folderMetrics, imageMetrics]) {
            expect(metrics.x + metrics.width).toBeCloseTo(otherMetrics.x + otherMetrics.width)
        }
        expect(name.y).toBeLessThan(path.y)
        const [size, count] = await Promise.all([
            first.locator('[data-cart-metrics] strong').boundingBox(),
            first.locator('[data-cart-metrics] span').boundingBox(),
        ])
        expect(Math.abs(name.y - size.y)).toBeLessThan(3)
        expect(Math.abs(path.y - count.y)).toBeLessThan(3)
        expect(size.x + size.width).toBeCloseTo(count.x + count.width)
        expect(metrics.x + metrics.width).toBeLessThan(strip.x)
        expect(strip.y).toBeLessThan(name.y)
        expect(strip.y + strip.height).toBeGreaterThan(path.y + path.height)
        expect(a.height).toBeCloseTo(b.height)
        expect(a.height).toBeCloseTo(c.height)
        expect(b.y - (a.y + a.height)).toBeGreaterThanOrEqual(8)
    }
    await checkRegister()
    await expect(title).toHaveCSS('white-space', 'nowrap')
    await expect(title).toHaveAttribute('title', 'mission=mars_2020 / instrument=navcam')
    expect((await title.boundingBox()).y).toBeGreaterThan((await first.getByText('Search query', { exact: true }).boundingBox()).y)
    for (const label of ['Remove selected items', 'Empty cart']) {
        await page.getByRole('button', { name: label, exact: true }).hover()
        await expect(page.getByRole('tooltip', { name: label, exact: true })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'browser zip download button' })).toContainText('MiB')
    await expect(first.locator('code')).toHaveText('mission=mars_2020 / instrument=navcam')
    await expect(second.locator('code')).toHaveAttribute('title', uri)
    await expect(second.locator('code')).toHaveText('/bundle/data/sol/long-folder-name/')
    const badgeLabel = second.locator('[data-cart-bar]').getByTitle(/^Downloaded /)
    await expect(badgeLabel).toBeVisible()
    await expect(image.locator('[data-cart-bar]').getByTitle(/^Downloaded /)).toBeVisible()
    const path = await second.locator('code').boundingBox()
    const badge = await badgeLabel.boundingBox()
    expect(badge.y + badge.height).toBeLessThan(path.y)
    const checkbox = await second.getByRole('checkbox').boundingBox()
    expect(checkbox.x - (await second.boundingBox()).x).toBeLessThan(20)
    await second.getByRole('checkbox', { name: 'Select long-folder-name' }).uncheck()
    await expect(second).toHaveAttribute('data-selected', 'false')
    await second.getByRole('checkbox').check()

    await page.setViewportSize({ width: 1440, height: 900 })
    await checkRegister()
    await expect(previews.last()).toBeVisible()
    await expect(first.getByRole('button', { name: 'Open query in Search' })).toBeVisible()
    await second.getByRole('button', { name: 'Open folder in Archive Explorer' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/archive-explorer' &&
        url.searchParams.get('uri') === uri.slice(0, -1))
    await page.goBack()
    await expect(first).toBeVisible()
    await expect.poll(async () => {
        const [tabs, panel] = await Promise.all([page.getByRole('tablist').boundingBox(), grid.boundingBox()])
        return tabs && panel ? Math.abs(tabs.x + tabs.width - panel.x - panel.width) : Infinity
    }).toBeLessThan(2)
    await second.getByRole('button', { name: 'remove from cart' }).click()
    const confirmation = page.getByRole('dialog')
    await confirmation.getByRole('button', { name: 'no button' }).click()
    await expect(second.getByRole('heading', { name: 'long-folder-name' })).toBeVisible()
    await second.getByRole('button', { name: 'remove from cart' }).click()
    await confirmation.getByRole('button', { name: 'yes button' }).click()
    await expect(grid.getByRole('heading', { name: 'long-folder-name' })).toHaveCount(0)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('tab', { name: /Previously downloaded/ }).click()
    await page.getByRole('button', { name: /^Show details for ZIP download/ }).click()
    const included = page.getByRole('group', { name: 'Items included' })
    await expect(included.getByRole('article')).toHaveCount(2)
    await expect(included.getByRole('heading', { name: 'long-folder-name' })).toBeVisible()
    const historyPreviews = included.locator('[data-cart-preview]')
    await expect(historyPreviews.first().locator('svg')).toBeVisible()
    await expect.poll(() => historyPreviews.last().locator('img').evaluate((image) => image.naturalWidth)).toBeGreaterThan(0)
    const [placeholderBox, browseBox] = await Promise.all([historyPreviews.first().boundingBox(), historyPreviews.last().boundingBox()])
    expect(placeholderBox.x).toBeCloseTo(browseBox.x)
    expect(placeholderBox.width).toBeCloseTo(browseBox.width)
})

test('cart type filters scope selection without excluding hidden items from the download', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => {
        if (localStorage.getItem('ATLAS_CART')) {return}
        const path = 'atlas:pds4:mission:craft:/bundle/'
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'directory', item: { uri: path + 'folder/', related: { src: { count: 1, size: 1048576 } } } },
            ...['first', 'second'].map((name) => ({
                type: 'file', item: { uri: path + name + '.img', related: { src: { size: 1048576 } } },
            })),
        ]))
    })
    await page.goto('/cart')
    const filters = page.getByRole('group', { name: 'Item types' })
    const file = filters.getByRole('button', { name: 'File 2' })
    const folder = filters.getByRole('button', { name: 'Folder 1' })
    const clear = filters.getByRole('button', { name: 'Clear item type filters' })
    const rows = page.locator('#CartViewContent article')
    const download = page.getByRole('button', { name: 'browser zip download button' })
    const master = page.getByRole('checkbox', { name: 'Select all visible items' })
    const header = page.locator('[data-cart-header]')
    await expect(filters.getByRole('button')).toHaveCount(2)
    await expect(clear).toBeHidden()
    await expect(file).toHaveAttribute('aria-pressed', 'false')
    await expect(download).toContainText('3.0 MiB')
    await page.evaluate(() => document.fonts.ready)
    const { height: unfilteredHeight } = await header.boundingBox()
    await file.click()
    await expect(file).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(2)
    await expect(page.getByText('3 of 3 selected · 1 hidden')).toBeVisible()
    await expect(clear).toBeVisible()
    expect((await header.boundingBox()).height).toBe(unfilteredHeight)
    await expect(download).toContainText('3.0 MiB')
    await master.uncheck()
    await expect(master).not.toBeChecked()
    await expect(page.getByText('1 of 3 selected · 1 hidden')).toBeVisible()
    await expect(download).toContainText('1.0 MiB')
    await folder.click()
    await expect(folder).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(3)
    await expect(rows.first().getByRole('checkbox')).toBeChecked()
    await expect(rows.last().getByRole('checkbox')).not.toBeChecked()
    await expect(master).toHaveAttribute('aria-checked', 'mixed')
    await folder.click()
    await master.check()
    await expect(page.getByText('3 of 3 selected · 1 hidden')).toBeVisible()
    await clear.click()
    await expect(file).toHaveAttribute('aria-pressed', 'false')
    await expect(rows).toHaveCount(3)
    await file.click()
    await page.reload()
    await expect(file).toHaveAttribute('aria-pressed', 'false')
    await expect(rows).toHaveCount(3)
})

test('cart opens saved filters, records, containing folders and saved regexes', async ({ page }) => {
    const uri = 'atlas:pds4:mars_2020:perseverance:/bundle/data/example.img'
    const pattern = 'atlas.*example.*'
    const requests = []
    await page.route('**/_mapping', (route) => route.fulfill({ json: { atlas: { mappings: {
        properties: { gather: { properties: { common: { properties: {
            mission: { type: 'keyword' },
        } } } } },
    } } } }))
    await page.route(/_search/, (route) => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ json: { hits: { total: { value: 0 }, hits: [] }, aggregations: {} } })
    })
    await page.addInitScript(({ uri, pattern }) => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'query', item: {
                name: 'Saved Mars filters',
                query: { bool: { must: [{ match: { 'gather.common.mission': 'mars_2020' } }] } },
                cartSearch: { filters: { 'gather.common.mission': {
                    display_name: 'Mission',
                    facets: [{ field: 'gather.common.mission', type: 'keyword', component: 'list', state: { mars_2020: true } }],
                } } },
            } },
            { type: 'file', item: { uri, related: { uri: uri + '.xml' } } },
            { type: 'regex', item: { query: { bool: { must: [
                { regexp: { uri: { value: pattern, case_insensitive: false } } },
                { match: { 'archive.fs_type': 'file' } },
            ] } } } },
        ]))
    }, { uri, pattern })
    await page.goto('/cart')
    await page.getByRole('button', { name: 'Open query in Search' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/search' &&
        url.searchParams.get('gather.common.mission') === 'mars_2020')
    await expect.poll(() => requests.some((body) => body?.size > 0 &&
        JSON.stringify(body.query).includes('"gather.common.mission":"mars_2020"'))).toBe(true)

    await page.goto('/cart')
    await page.getByRole('link', { name: 'Open record detail' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/record' && url.searchParams.get('uri') === uri + '.xml')

    await page.goto('/cart')
    await page.locator('[data-type="file"]').getByRole('button', { name: 'Item info and actions' }).click()
    await page.getByRole('menuitem', { name: 'Open containing folder in Archive Explorer' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/archive-explorer' &&
        url.searchParams.get('uri') === uri.slice(0, uri.lastIndexOf('/')))

    await page.goto('/cart')
    await page.getByRole('button', { name: 'Open regex in Archive Explorer' }).click()
    await expect(page.getByPlaceholder('Enter a Regular Expression')).toHaveValue(pattern)
    await expect.poll(() => requests.some((body) =>
        JSON.stringify(body?.query).includes(JSON.stringify({ value: pattern, case_insensitive: false })))).toBe(true)
})

test('groups history by day and keeps pin, rename and remove actions without downloading', async ({ page }) => {
    await page.addInitScript(() => {
        const shared = { items: [], productKeys: ['src'], count: 2, size: 1048576 }
        localStorage.setItem('atlas-download-history', JSON.stringify([
            { ...shared, id: 'zip', name: 'Mars archive', method: 'zip', filename: 'mars.zip',
                date: '2026-12-04T00:18:31Z', status: 'Completed' },
            { ...shared, id: 'curl', name: 'Navcam retrieval', method: 'curl', filename: 'navcam.sh',
                date: '2026-12-03T00:18:31Z', status: 'Script saved' },
            { ...shared, id: 'wget', name: 'wget.sh', method: 'wget', filename: 'wget.sh',
                date: '2026-12-03T00:12:31Z', status: 'Script saved' },
            { ...shared, id: 'csv', name: 'export.csv', method: 'csv', filename: 'export.csv',
                date: '2026-12-02T00:18:31Z', status: 'Export saved' },
            { ...shared, id: 'txt', name: 'export.txt', method: 'txt', filename: 'export.txt',
                date: '2026-12-02T00:12:31Z', status: 'Export saved' },
        ]))
    })
    await page.goto('/cart')
    const historyTab = page.getByRole('tab', { name: 'Previously downloaded 5' })
    await historyTab.click()
    await expect(historyTab).toHaveAttribute('aria-selected', 'true')
    const archive = page.getByRole('article', { name: /^ZIP download/ })
    const retrieval = page.getByRole('article', { name: /^CURL download/ })
    const wget = page.getByRole('article', { name: /^WGET download/ })
    const csv = page.getByRole('article', { name: /^CSV download/ })
    const txt = page.getByRole('article', { name: /^TXT download/ })
    await expect(page.getByRole('textbox', { name: 'Search history' })).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Filter by method' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Clear history' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Dec 3, 2026' })).toHaveCount(1)
    await expect(retrieval.getByText(/Dec 3, 2026|00:18/)).toHaveCount(0)
    await expect(page.locator('time[datetime="2026-12-03T00:18:31Z"]')).toHaveText('00:18')
    expect((await archive.boundingBox()).y).toBeLessThan((await retrieval.boundingBox()).y)
    expect((await retrieval.boundingBox()).y).toBeLessThan((await wget.boundingBox()).y)
    await retrieval.getByRole('button', { name: /^Show details for CURL download/ }).click()
    const detail = page.getByRole('region', { name: 'Download details' })
    await expect(retrieval.getByRole('heading', { name: 'Navcam retrieval' })).toHaveCount(0)
    await expect(retrieval.getByText('Navcam retrieval', { exact: true })).toBeVisible()
    await expect(detail.getByText('Method: CURL')).toBeVisible()
    await expect(detail.getByRole('group', { name: 'Items included' }).getByRole('article')).toHaveCount(0)
    for (const exported of [csv, txt]) {
        await expect(exported.getByText(/Union:/)).toHaveCount(0)
        await exported.getByRole('button', { name: /^Show details/ }).click()
        const exportDetails = exported.getByRole('region', { name: 'Download details' })
        await expect(exportDetails).toBeVisible()
        await expect(exportDetails.getByText(/Union:/)).toHaveCount(0)
    }
    const more = retrieval.getByRole('button', { name: 'More download actions' })
    await more.click()
    await expect(page.getByRole('menuitem', { name: 'Copy run command' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Download again' })).toBeVisible()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    const rename = retrieval.getByRole('textbox', { name: 'Download name' })
    await expect(rename).toBeFocused()
    await rename.fill('Navcam script')
    await rename.press('Enter')
    await more.click()
    await page.getByRole('menuitem', { name: 'Pin', exact: true }).click()
    const pinned = retrieval
    await expect(page.getByRole('heading', { name: 'Pinned' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Dec 3, 2026' })).toHaveCount(1)
    await expect(pinned.getByText('Navcam script', { exact: true })).toBeVisible()
    await expect(pinned.getByRole('img', { name: 'Pinned' })).toBeVisible()
    const card = pinned.locator('[data-history-card-body]')
    const [size, count] = await Promise.all([
        card.locator('strong').boundingBox(), card.getByText('2 files', { exact: true }).boundingBox(),
    ])
    expect(Math.abs(size.y - count.y)).toBeLessThan(2)
    expect(size.x).toBeGreaterThan(count.x)
    expect((await archive.boundingBox()).y).toBeLessThan((await pinned.boundingBox()).y)
    expect((await pinned.boundingBox()).y).toBeLessThan((await wget.boundingBox()).y)
    await more.click()
    await page.getByRole('menuitem', { name: 'Unpin' }).click()
    await expect(pinned.getByRole('img', { name: 'Pinned' })).toHaveCount(0)
    await more.click()
    await page.getByRole('menuitem', { name: 'Remove from history' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click()
    await expect(page.getByText('Download removed from history.')).toBeVisible()
    await expect(pinned).toHaveCount(0)
    for (const row of [archive, wget, csv, txt]) {
        await row.getByRole('button', { name: 'More download actions' }).click()
        await page.getByRole('menuitem', { name: 'Remove from history' }).click()
        await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click()
        await expect(row).toHaveCount(0)
    }
    await expect(page.getByRole('heading', { name: 'No download history yet.' })).toBeVisible()
    await page.getByRole('button', { name: 'Back to cart' }).click()
    await expect(page.getByRole('tab', { name: /^Cart/ })).toHaveAttribute('aria-selected', 'true')
})
