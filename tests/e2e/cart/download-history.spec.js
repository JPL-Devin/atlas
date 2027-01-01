import { expect, test } from '@playwright/test'
import { filterCriticalJsErrors } from '../../helpers/atlas-helpers'

test.use({ timezoneId: 'UTC' })

const navigation = (page) => page.getByRole('navigation', { name: 'Cart and download history' })
const cartLink = (page) => navigation(page).getByRole('link', { name: /^Cart/ })
const historyLink = (page) => navigation(page).getByRole('link', { name: /^History/ })

test('keeps the ZIP controls mounted but hidden while viewing History', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ATLAS_CART', JSON.stringify([
        { type: 'file', checked: true, item: { uri: '/bundle/navcam.xml', size: 1024 } },
    ])))
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 850 })
        await page.goto('/cart')
        if (width === 1440) {
            await page.getByRole('checkbox', { name: 'Primary Product / File' }).check()
            await page.getByRole('radio', { name: /^ZIP/ }).check()
        }
        const zip = page.getByRole('button', { name: 'Download ZIP', exact: true })
        await expect(zip).toBeEnabled()
        const original = await zip.elementHandle()
        await historyLink(page).click()
        await expect(zip).toHaveCount(0)
        expect(await original.evaluate((button) => button.isConnected)).toBe(true)
        await cartLink(page).click()
        await expect(zip).toBeEnabled()
        expect(await zip.evaluate((button, previous) => button === previous, original)).toBe(true)
        await original.dispose()
    }
})

test('large carts mount rows in batches and do not mount the cart list on History', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify(Array.from({ length: 125 }, (_, i) => ({
            type: 'file', item: { uri: `/bundle/product-${i}.img` },
        }))))
    })
    await page.goto('/cart?view=history')
    const skip = page.getByRole('link', { name: 'Skip to main content' })
    await skip.focus()
    await skip.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    const rows = page.locator('#CartViewContent article')
    await expect(historyLink(page)).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('#CartViewContent')).toHaveCount(0)
    await cartLink(page).click()
    await expect(rows).toHaveCount(40)
    const sort = page.getByRole('combobox', { name: 'Sort cart by time added' })
    await expect(sort).toHaveValue('newest')
    await expect(rows.first()).toHaveAttribute('cart-index', '124')
    await expect(page.getByText('125 of 125 selected')).toBeVisible()
    await page.getByRole('button', { name: /^Show more cart items/ }).click()
    await expect(rows).toHaveCount(80)
    await expect(rows.nth(40).getByRole('checkbox')).toBeFocused()
    await expect(rows.nth(40)).toHaveAttribute('cart-index', '84')
    await sort.selectOption('oldest')
    await expect(rows).toHaveCount(40)
    await expect(rows.first()).toHaveAttribute('cart-index', '0')
    await page.reload()
    await expect(sort).toHaveValue('oldest')
    await expect(rows.first()).toHaveAttribute('cart-index', '0')
    await historyLink(page).click()
    await expect(rows).toHaveCount(0)
})

test('very large carts and History groups cap the mounted rows on the next page', async ({ page }) => {
    await page.addInitScript(() => {
        const items = Array.from({ length: 500 }, (_, i) => ({
            type: 'file', item: { uri: `/bundle/product-${i}.img` },
        }))
        localStorage.setItem('ATLAS_CART', JSON.stringify(items))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'paged', name: 'paged.zip', filename: 'paged.zip', method: 'zip',
            date: '2026-12-04', items, productKeys: ['src'],
        }]))
    })
    await page.goto('/cart')
    const rows = page.locator('#CartViewContent article')
    await expect(rows).toHaveCount(40)
    await page.getByRole('button', { name: 'Next items', exact: true }).click()
    await expect(rows).toHaveCount(40)
    await expect(rows.first().getByRole('checkbox', { name: 'Select product-459.img' })).toBeFocused()
    await page.getByRole('combobox', { name: 'Sort cart by time added' }).selectOption('oldest')
    await expect(rows.first().getByRole('checkbox', { name: 'Select product-0.img' })).toBeVisible()
    await page.getByRole('checkbox', { name: 'Select all items' }).uncheck()
    await expect(page.getByText('0 of 500 selected')).toBeVisible()
    await historyLink(page).click()
    await page.getByRole('button', { name: /^Show details/ }).click()
    const group = page.getByRole('group', { name: 'Items included' })
    await expect(group.getByRole('article')).toHaveCount(40)
    await group.getByRole('button', { name: 'Next items' }).click()
    await expect(group.getByRole('article')).toHaveCount(40)
    await expect(group.getByRole('status')).toHaveText('Showing 41–80 of 500 items')
    await expect(group.getByRole('status')).toBeFocused()
})

test('the folder estimate can be retried without adding another cart item', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ATLAS_CART', JSON.stringify([{
        type: 'directory', item: { uri: '/bundle/data' },
    }])))
    let attempts = 0
    await page.route(/_search/, (route) => {
        attempts++
        return route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({ hits: { total: { value: 12 } }, aggregations: { count: { value: 1024 } } }),
        })
    })
    await page.goto('/cart')
    const row = page.locator('#CartViewContent article')
    const retry = row.getByRole('button', { name: 'Retry estimate' })
    await expect(retry).toBeVisible()
    expect(attempts).toBe(0)
    await retry.click()
    await expect(row.getByText('12 files')).toBeVisible()
    await expect(row.getByText('1.0 KiB')).toBeVisible()
    await expect(retry).toHaveCount(0)
    await expect(cartLink(page)).toHaveText('Cart 1')
    expect(attempts).toBe(1)
})

test('short mobile viewports scroll the full cart workspace', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 180 })
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify(Array.from({ length: 5 }, (_, i) => ({
            type: 'file', item: { uri: `/bundle/product-${i}.img` },
        }))))
    })
    await page.goto('/cart')
    const selectAll = page.getByRole('checkbox', { name: 'Select all items' })
    const review = page.getByRole('button', { name: 'Review download options' })
    for (const height of [180, 256, 390]) {
        await page.setViewportSize({ width: height === 390 ? 844 : 320, height })
        await review.scrollIntoViewIfNeeded()
        await expect(review).toBeInViewport({ ratio: 0.9 })
        await review.focus()
        await selectAll.focus()
        await expect(selectAll).toBeInViewport({ ratio: 0.9 })
    }
})

test('ZIP preview updates for checked entries, product types and folder layout without running a search', async ({ page }) => {
    const requests = []
    await page.route('**/_search*', (route) => {
        requests.push(route.request().url())
        return route.abort()
    })
    await page.addInitScript(() => {
        const items = [
            { type: 'query', checked: true, item: { query: { match_all: {} }, total: 20, related: { src: { count: 20 } } } },
            { type: 'image', checked: true, item: { uri: '/bundle/a.img', related: { src: { size: 1024 }, browse: { uri: '/bundle/a.jpg' } } } },
            { type: 'regex', checked: true, item: { query: { regexp: { uri: '.*NAVCAM.*' } }, total: 3, related: { src: { count: 3 } } } },
        ]
        localStorage.setItem('ATLAS_CART', JSON.stringify(items))
    })
    await page.goto('/cart')
    const source = page.getByRole('checkbox', { name: 'Primary Product / File' })
    await expect(source).toHaveAccessibleDescription(/24 items/)
    await source.check()
    await expect(source.locator('..').locator('svg')).toHaveCSS('fill', 'rgb(28, 103, 227)')
    await page.getByRole('radio', { name: /^ZIP/ }).check()
    const tree = page.getByLabel('Example file tree')
    const treeHeader = tree.getByText('Example files', { exact: true }).locator('..')
    const cartBar = page.locator('[data-cart-bar]').first()
    await expect(cartBar.getByRole('checkbox').locator('..').locator('svg')).toHaveCSS('fill', 'rgb(11, 61, 145)')
    const barBackground = await cartBar.evaluate((element) => getComputedStyle(element).backgroundColor)
    const individual = page.getByRole('switch', { name: 'Flat folder per cart item' })
    const layoutHelp = "By default Atlas combines everything into the original archive paths and saves duplicates once. Turn on to put each item's files directly in its own numbered folder."
    const summary = page.getByLabel('Download summary')
    await expect(summary).toHaveAttribute('aria-live', 'polite')
    await expect(individual).not.toBeChecked()
    await expect(individual).toHaveAccessibleDescription(layoutHelp)
    await expect(page.getByText('Files are in their original archive folders. Duplicates are saved once.')).toBeVisible()
    await expect(treeHeader).toHaveCSS('background-color', barBackground)
    await expect(tree.getByText('bundle', { exact: true })).toBeVisible()
    await expect(tree.getByText('a.img', { exact: true })).toBeVisible()
    await expect(tree.getByText('Paths resolved at download')).toBeVisible()
    await expect(page.getByText('Unique files', { exact: true })).toBeVisible()
    await expect(summary.locator('dt')).toHaveText(['Matched files', 'Pre-dedupe size', 'Unique files'])
    await expect(summary.locator('dd').first()).toHaveText('24')
    await expect(summary.locator('dd').last()).toHaveText('At download')
    await expect(summary.locator('dd').last()).toHaveAttribute('title', 'Calculated at download')
    await individual.check()
    await expect(individual).toHaveAccessibleDescription(layoutHelp)
    await expect(page.getByText("Each cart item's files sit directly in its own numbered folder, e.g. 0_query/, without archive subfolders.")).toBeVisible()
    await expect(treeHeader).toHaveCSS('background-color', barBackground)
    await expect(summary.locator('dt')).toHaveText(['Matched files', 'Estimated size'])
    await expect(tree).toContainText('0_query')
    await expect(tree).toContainText('1_image')
    await expect(tree).toContainText('2_regex')
    const cartRows = page.locator('#CartViewContent article')
    const sort = page.getByRole('combobox', { name: 'Sort cart by time added' })
    await expect(cartRows.first()).toHaveAttribute('data-type', 'regex')
    await sort.selectOption('oldest')
    await expect(cartRows.first()).toHaveAttribute('data-type', 'query')
    await expect(tree).toContainText('0_query')
    await expect(tree).toContainText('1_image')
    await expect(tree).toContainText('2_regex')
    await expect(tree.getByText('20 matching files', { exact: true })).toBeVisible()
    await tree.getByText('0_query', { exact: true }).click()
    await expect(tree.getByText('20 matching files', { exact: true })).toBeHidden()
    await page.locator('[data-type="query"]').getByRole('checkbox').uncheck()
    await expect(tree).toContainText('0_image')
    await expect(tree).not.toContainText('_query')
    const browse = page.getByRole('checkbox', { name: 'Browse Image', exact: true })
    await browse.check()
    await expect(browse.locator('..').locator('svg')).toHaveCSS('fill', 'rgb(28, 103, 227)')
    await source.uncheck()
    await expect(tree).toContainText('a.jpg')
    await expect(tree).not.toContainText('a.img')
    await page.getByRole('radio', { name: /^WGET/ }).check()
    await expect(tree).toContainText('0_image')
    await expect(page.getByText('Atlas saves a shell script', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Copy example' })).toBeVisible()
    await expect(page.getByText(/^bash pdsimg-atlas-wget_.*\.sh$/)).toBeVisible()
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'Copy example' }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^bash pdsimg-atlas-wget_.*\.sh$/)
    await individual.uncheck()
    await expect(summary.getByText('Unique files')).toBeVisible()
    await page.getByRole('radio', { name: /^CURL/ }).check()
    await expect(summary.getByText('Unique files')).toBeVisible()
    await individual.check()
    await expect(tree).toContainText('0_image')
    await individual.uncheck()
    await page.getByRole('radio', { name: /^CSV/ }).check()
    await expect(page.getByText('Atlas saves a URL list', { exact: true })).toBeVisible()
    await expect(individual).toHaveCount(0)
    await expect(tree).toHaveCount(0)
    await expect(summary.locator('dt')).toHaveText(['Matched files', 'Estimated size'])
    await page.getByRole('radio', { name: /^TXT/ }).check()
    await expect(summary.locator('dt')).toHaveText(['Matched files', 'Estimated size'])
    expect(requests).toHaveLength(0)
})

test('script previews honor Browse Image selection for folder entries', async ({ page }) => {
    const searches = []
    await page.route('**/_search*', (route) => {
        searches.push(route.request().url())
        return route.abort()
    })
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([{
            type: 'directory',
            item: {
                uri: 'atlas:pds4:mars_2020:*:/bundle/data/',
                total: 73,
                related: { src: { count: 73 }, browse: { count: 3 } },
            },
        }, { type: 'file', checked: false, item: { uri: '/bundle/other.img' } }]))
    })
    await page.goto('/cart')
    await page.getByRole('checkbox', { name: 'Browse Image', exact: true }).check()
    await page.getByRole('checkbox', { name: 'Primary Product / File' }).uncheck()
    const tree = page.getByLabel('Example file tree')
    const summary = page.getByLabel('Download summary')
    for (const method of [/^WGET/, /^CURL/]) {
        await page.getByRole('radio', { name: method }).check()
        await expect(page.getByRole('switch', { name: 'Flat folder per cart item' })).toHaveCount(0)
        await expect(tree.getByText('Paths resolved at download')).toBeVisible()
        await expect(tree.getByText('3 files', { exact: true })).toBeVisible()
        await expect(summary.locator('dd').first()).toHaveText('3')
    }
    await page.getByRole('checkbox', { name: 'Select other.img' }).check()
    const individual = page.getByRole('switch', { name: 'Flat folder per cart item' })
    await expect(individual).toHaveAccessibleDescription(/Selected folders keep their own subfolders/)
    await individual.check()
    await expect(page.getByText(/numbered folder instead of its original archive path.*keep their own subfolders/)).toBeVisible()
    expect(searches).toHaveLength(0)
})

test('mobile can open and dismiss the full download review without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'file', item: { uri: '/bundle/file.img', related: { src: { size: 1048576 } } } },
        ]))
    })
    await page.goto('/cart')
    const quickZip = page.getByRole('button', { name: 'Download ZIP', exact: true })
    await expect(quickZip).toHaveCSS('text-transform', 'none')
    await expect(quickZip).toHaveCSS('min-height', '44px')
    await expect(quickZip).toHaveAccessibleDescription(/Quick ZIP · 1 file\s*1.0 MiB.*Default product types/)
    await expect(page.getByRole('button', { name: 'Review download options' })).toHaveCSS('color', 'rgb(11, 61, 145)')
    await page.getByRole('button', { name: 'Review download options' }).click()
    const review = page.getByRole('dialog', { name: 'Download review' })
    await expect(review.getByText('Download Your Products', { exact: true })).toHaveCount(0)
    await review.getByRole('checkbox', { name: 'Primary Product / File' }).check()
    await review.getByRole('radio', { name: /^ZIP/ }).check()
    await expect(review.getByRole('heading', { name: 'Review and download' })).toBeVisible()
    await expect(review.getByLabel('Example file tree')).toContainText('metadata.json')
    const reviewZip = review.getByRole('button', { name: 'Download ZIP', exact: true })
    await expect(reviewZip).toHaveText('Download ZIP')
    await expect(reviewZip).toHaveCSS('text-transform', 'none')
    await expect(reviewZip).toHaveCSS('min-height', '48px')
    await expect(reviewZip).toHaveCSS('font-weight', '700')
    const summary = review.getByLabel('Download summary')
    await expect(summary.locator('dd').first()).toHaveText('1')
    const [summaryBox, buttonBox] = await Promise.all([summary.boundingBox(), reviewZip.boundingBox()])
    const gap = buttonBox.y - (summaryBox.y + summaryBox.height)
    expect(gap).toBeGreaterThanOrEqual(0)
    expect(gap).toBeLessThanOrEqual(12)
    for (const title of [/Select the products/, /Select a download method/, 'Review and download']) {
        const heading = review.getByRole('heading', { name: title })
        await expect(heading).toHaveCSS('font-size', '16px')
        await expect(heading).toHaveCSS('font-weight', '700')
    }
    expect(await review.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    await review.getByRole('button', { name: 'Close download review' }).click()
    await expect(review).toBeHidden()
})

test('desktop keeps the download heading and guides users when nothing is selected', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => localStorage.setItem('ATLAS_CART', JSON.stringify([
        { type: 'file', checked: false, item: { uri: '/bundle/file.img', size: 1048576 } },
    ])))
    await page.goto('/cart')
    const empty = page.getByRole('heading', { name: 'No items selected' })
    await expect(page.getByRole('heading', { name: 'Download Your Products' })).toBeVisible()
    await expect(empty).toBeVisible()
    await expect(page.getByText('Select items in your cart to choose what to download.')).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Primary Product / File' })).toHaveCount(0)
    await page.getByRole('checkbox', { name: 'Select all items' }).check()
    await expect(empty).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: 'Primary Product / File' })).toBeVisible()
})

test('download summary keeps labels and large values on one line at narrow widths', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'query', item: { query: { match_all: {} }, total: 1111111111, related: { src: { size: 45900000000 } } } },
            { type: 'file', item: { uri: '/bundle/unknown.img' } },
        ]))
    })
    await page.goto('/cart')
    await page.getByRole('button', { name: 'Review download options' }).click()
    const review = page.getByRole('dialog', { name: 'Download review' })
    await review.getByRole('checkbox', { name: 'Primary Product / File' }).check()
    await review.getByRole('radio', { name: /^ZIP/ }).check()
    const summary = review.getByLabel('Download summary')
    const individual = review.getByRole('switch', { name: 'Flat folder per cart item' })
    for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 })
        for (const enabled of [false, true]) {
            await individual.setChecked(enabled)
            await expect(summary.locator('dd')).toHaveText(enabled
                ? ['1,111,111,112', '≥ 42.7 GiB'] : ['1,111,111,112', '≥ 42.7 GiB', 'At download'])
            const metricsFit = await summary.evaluate((card) => [...card.querySelectorAll('dt, dd')].every((element) => {
                const range = document.createRange()
                range.selectNodeContents(element)
                const text = range.getBoundingClientRect()
                const bounds = card.getBoundingClientRect()
                return range.getClientRects().length === 1 && text.left >= bounds.left && text.right <= bounds.right
            }))
            expect(metricsFit, `${width}px, individual folders ${enabled ? 'on' : 'off'}`).toBe(true)
        }
    }
})

test('large search and regex counts keep metrics aligned in the cart and history', async ({ page }) => {
    await page.addInitScript(() => {
        const items = [
            { type: 'query', item: { query: { term: { mission: 'mars_2020' } }, related: { src: { count: 123456789, size: 1.56e13 } } } },
            { type: 'regex', item: { query: { regexp: { uri: '.*NAVCAM.*' } }, related: { src: { count: 987654321, size: 2e13 } } } },
            { type: 'directory', item: { uri: '/archive/ncam/' } },
            { type: 'file', item: { uri: '/archive/product.xml' } },
            { type: 'image', item: { uri: '/archive/navcam.img' } },
        ]
        localStorage.setItem('ATLAS_CART', JSON.stringify(items))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'large-query', name: 'large.zip', filename: 'large.zip', method: 'zip',
            date: '2026-12-04T00:18:31Z', items, productKeys: ['src'], status: 'Completed',
        }]))
    })
    await page.goto('/cart')
    const cart = page.locator('#CartViewContent')
    const included = page.getByRole('group', { name: 'Items included' })
    const checkAlignment = async (scope) => {
        const metrics = scope.locator('[data-cart-metrics]')
        await expect(metrics).toHaveCount(5)
        const queryCount = scope.locator('[data-type="query"] [data-cart-metrics] span')
        await expect(queryCount).toHaveText('123.5M files')
        await expect(queryCount).toHaveAttribute('title', '123,456,789 files')
        const edges = await metrics.evaluateAll((columns) => columns.flatMap((column) =>
            [column, ...column.children].map((element) => element.getBoundingClientRect().right)))
        expect(Math.max(...edges) - Math.min(...edges)).toBeLessThan(1)
    }
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 })
        await cartLink(page).click()
        await checkAlignment(cart)
        const cartBars = cart.locator('[data-cart-bar]')
        const barStyle = (bars) => bars.evaluateAll((nodes) => nodes.map((node) => {
            const style = getComputedStyle(node)
            return [style.backgroundColor, style.boxShadow, node.getBoundingClientRect().height]
        }))
        const cartStyles = await barStyle(cartBars)
        await historyLink(page).click()
        await expect(historyLink(page)).toHaveAttribute('aria-current', 'page')
        if (!await included.isVisible()) {
            await page.getByRole('button', { name: /^Show details/ }).click()
        }
        await checkAlignment(included)
        const historyBar = page.locator('[data-history-bar]')
        const background = await historyBar.evaluate((node) => getComputedStyle(node).backgroundColor)
        const divider = await historyBar.evaluate((node) => getComputedStyle(node).borderBottomColor)
        for (const [fill, shadow, height] of [...cartStyles, ...await barStyle(included.locator('[data-cart-bar]'))]) {
            expect(fill).toBe(background)
            expect(shadow).toContain(`${divider} 0px -1px 0px 0px inset`)
            expect(height).toBeGreaterThanOrEqual(28)
        }
    }
})

test('empty history links back to the cart', async ({ page }) => {
    await page.goto('/cart')
    await historyLink(page).click()
    await expect(page.getByRole('heading', { name: 'No download history yet.' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to cart' }).click()
    await expect(cartLink(page)).toHaveAttribute('aria-current', 'page')
})

test('History deep link back arrow falls back to the cart', async ({ page }) => {
    await page.goto('/cart?view=history')
    await page.getByRole('button', { name: 'return', exact: true }).click()
    await expect(page).toHaveURL(/\/cart$/)
})

test('download history has a reloadable URL and the back arrow and cart icon navigate', async ({ page }) => {
    await page.goto('/cart')
    await historyLink(page).click()
    await expect(page).toHaveURL(/\/cart\?view=history$/)
    await page.reload()
    await expect(historyLink(page)).toHaveAttribute('aria-current', 'page')
    await expect(page).toHaveTitle(/Download history/)
    await page.getByRole('button', { name: 'return', exact: true }).click()
    await expect(page).toHaveURL(/\/cart$/)
    await page.goForward()
    await expect(historyLink(page)).toHaveAttribute('aria-current', 'page')
    await page.goBack()
    await expect(cartLink(page)).toHaveAttribute('aria-current', 'page')
    await historyLink(page).click()
    await page.getByRole('link', { name: 'go to cart', exact: true }).click()
    await expect(page).toHaveURL(/\/cart$/)
})

test('restores history settings and cart selection without downloading', async ({ page }) => {
    const file = {
        type: 'file',
        item: { uri: `atlas:pds4:mission:craft:/${'long_archive_directory/'.repeat(5)}product.img`, related: { src: { size: 1024 } } },
    }
    await page.addInitScript((item) => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([item, { type: 'file', item: { uri: '/other.xml' }, checked: true }]))
        const entry = {
            id: 'zip-test', name: 'pdsimg-atlas-zip_stamp.zip', method: 'zip', filename: 'pdsimg-atlas-zip_stamp.zip',
            date: '2026-12-04T00:18:31.439Z', items: [item], productKeys: ['src'], size: 126480000,
            count: 1, union: true, status: 'Completed',
        }
        localStorage.setItem('atlas-download-history', JSON.stringify([entry, {
            ...entry, id: 'new-file', date: '2026-12-03T00:18:31Z',
            items: [{ type: 'file', item: { uri: '/new.xml' } }],
        }]))
    }, file)
    await page.goto('/cart')
    await expect(page.getByText('2 of 2 selected')).toBeVisible()
    await expect(page.getByText(/^Downloaded /)).toBeVisible()
    const card = page.locator('[cart-index="0"]')
    const cardBox = await card.boundingBox()
    const railBox = await card.locator('[data-cart-preview]').boundingBox()
    const checkboxBox = await card.getByRole('checkbox').boundingBox()
    expect(checkboxBox.x - (railBox.x + railBox.width)).toBeLessThan(30)
    expect(checkboxBox.x).toBeGreaterThanOrEqual(railBox.x + railBox.width)
    expect(checkboxBox.y - cardBox.y).toBeLessThan(30)
    await page.getByRole('checkbox', { name: 'Select all items' }).uncheck()
    await expect(page.getByText('0 of 2 selected')).toBeVisible()
    await historyLink(page).click()
    const row = page.getByRole('article', { name: 'ZIP download, Dec 4, 2026 00:18' })
    await expect(page.getByRole('heading', { name: 'Dec 4, 2026' })).toBeVisible()
    await expect(row.getByText('pdsimg-atlas-zip_stamp.zip')).toHaveCount(0)
    await expect(row.getByText('ZIP', { exact: true })).toHaveCSS('background-color', 'rgb(231, 231, 231)')
    await expect(row.getByText('Completed', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Download Your Products' })).toBeHidden()
    await expect(row.getByRole('heading', { name: 'product.img' })).toBeVisible()
    await expect(row.getByText(/^\/long_archive_directory.*product\.img$/)).toBeVisible()
    await expect(row.getByText('File', { exact: true })).toBeVisible()
    await expect(row.locator('[data-history-totals]')).toHaveText('120.6 MiB · 1 file')
    await expect(row.getByText('Primary Product / File', { exact: true })).toBeVisible()
    await expect(row.getByRole('checkbox')).toHaveCount(0)
    await expect(row.getByRole('link')).toHaveCount(0)
    await expect(row.getByRole('button')).toHaveCount(2)
    const details = row.getByRole('region', { name: 'Download details' })
    await expect(details).toHaveCount(0)
    await row.getByRole('button', { name: /^Show details/ }).click()
    await expect(details.getByText('Method: ZIP')).toBeVisible()
    await expect(details.getByText('pdsimg-atlas-zip_stamp.zip', { exact: true })).toBeVisible()
    await expect(details.getByText('Product types: Primary Product / File')).toBeVisible()
    await expect(details.getByText('Folder layout: Archive paths')).toBeVisible()
    await expect(details.getByRole('article')).toHaveCount(0)
    await row.getByRole('button', { name: /^Hide details/ }).click()
    await row.getByRole('button', { name: 'Restore to cart', exact: true }).click()
    const existingItemsToast = page
        .getByRole('status')
        .filter({ hasText: 'Items already in cart' })
    await expect(existingItemsToast).toBeVisible()
    await expect(existingItemsToast).toContainText(
        'Matching cart items keep their current details.'
    )
    await expect(page).toHaveURL(/\/cart\?view=history$/)
    await page.getByRole('link', { name: 'View cart' }).click()
    await expect(page.getByRole('main').getByRole('heading', { name: 'Cart', exact: true })).toBeFocused()
    await expect(page.getByText('1 of 2 selected')).toBeVisible()
    await expect(page.getByRole('radio', { name: /^ZIP/i })).toBeChecked()
    await expect(page.getByRole('switch', { name: 'Flat folder per cart item' })).toHaveCount(0)
    await expect(page.getByLabel('Download summary').locator('dd').last()).toHaveText('1')
    await expect(page.getByText(/^pdsimg-atlas-zip_\d{4}-\d{2}-\d{2}T\d{2}_\d{2}_\d{2}_\d{3}\.zip$/)).toBeVisible()

    await page.setViewportSize({ width: 390, height: 844 })
    await historyLink(page).click()
    await expect(historyLink(page)).toHaveText('History 2')
    await expect(row.getByText('120.6 MiB', { exact: true })).toHaveCSS('white-space', 'nowrap')
    await expect(row).toBeInViewport({ ratio: 1 })
    await page.getByRole('article', { name: 'ZIP download, Dec 3, 2026 00:18' })
        .getByRole('button', { name: 'Restore to cart', exact: true }).click()
    const addedItemsToast = page.getByRole('status').filter({ hasText: 'Added 1 item to cart' })
    await expect(addedItemsToast).toBeVisible()
    await expect(addedItemsToast).toContainText('Only items from this download are selected.')
    await expect(historyLink(page)).toHaveAttribute('aria-current', 'page')
    await page.getByRole('link', { name: 'View cart' }).click()
    await expect(cartLink(page)).toHaveAttribute('aria-current', 'page')
    await expect(cartLink(page)).toHaveText('Cart 3')
    await expect(page.getByText('1 of 3 selected')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'new.xml' })).toBeVisible()
})

test('restored selection and manual checks persist through a reload', async ({ page }) => {
    await page.goto('/cart')
    await page.evaluate(() => {
        const file = (name) => ({ type: 'file', item: { uri: `/bundle/${name}.img` } })
        localStorage.setItem('ATLAS_CART', JSON.stringify([file('unrelated')]))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'saved', name: 'saved.zip', filename: 'saved.zip', method: 'zip',
            date: '2026-12-04', items: [file('restored')], productKeys: ['src'],
        }]))
    })
    await page.reload()
    await historyLink(page).click()
    await page.getByRole('button', { name: 'Restore to cart' }).click()
    await page.getByRole('link', { name: 'View cart' }).click()
    await expect(page.getByText('1 of 2 selected')).toBeVisible()
    await expect(page.locator('#CartViewContent article').first()).toHaveAttribute('cart-index', '1')
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ATLAS_CART'))[1].addedAt)).toBeGreaterThan(0)
    await page.reload()
    await expect(page.getByText('1 of 2 selected')).toBeVisible()
    await expect(page.locator('[cart-index="0"]').getByRole('checkbox')).not.toBeChecked()
    const restored = page.locator('[cart-index="1"]').getByRole('checkbox')
    await expect(restored).toBeChecked()
    await restored.uncheck()
    await page.reload()
    await expect(page.getByText('0 of 2 selected')).toBeVisible()
})

test('Restore can be undone after opening Cart, preserving the original selection on reload', async ({ page }) => {
    await page.goto('/cart')
    await page.evaluate(() => {
        const file = (name, checked, addedAt) => ({ type: 'file', checked, addedAt, item: { uri: `/bundle/${name}.img` } })
        localStorage.setItem('ATLAS_CART', JSON.stringify([file('unrelated', true, 20), file('unchecked', false, 10)]))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'saved', name: 'saved.zip', filename: 'saved.zip', method: 'zip',
            date: '2026-12-04', items: [file('restored', true), file('unchecked', true, 5)], productKeys: ['src'],
        }]))
    })
    await page.reload()
    await historyLink(page).click()
    await page.getByRole('button', { name: 'Restore to cart' }).click()
    await page.getByRole('link', { name: 'View cart' }).click()
    await expect(page.getByText('2 of 3 selected')).toBeVisible()
    const rows = page.locator('#CartViewContent article')
    await expect(rows.locator('h4')).toHaveText(['restored.img', 'unchecked.img', 'unrelated.img'])
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Restore undone.' })).toBeVisible()
    await expect(page.getByText('1 of 2 selected')).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Select unrelated.img' })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: 'Select unchecked.img' })).not.toBeChecked()
    await expect(rows.locator('h4')).toHaveText(['unrelated.img', 'unchecked.img'])
    await page.reload()
    await expect(page.getByText('1 of 2 selected')).toBeVisible()
})

test('download settings survive History and are shared with mobile review', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ATLAS_CART', JSON.stringify([
        { type: 'file', item: { uri: '/bundle/other.img' } },
        { type: 'image', item: { uri: '/bundle/product.img', size: 1048576, related: { browse: { uri: '/bundle/product.jpg', size: 524288 } } } },
    ])))
    await page.goto('/cart')
    await page.getByRole('checkbox', { name: 'Browse Image' }).check()
    await page.getByRole('radio', { name: /^WGET/ }).check()
    const individual = page.getByRole('switch', { name: 'Flat folder per cart item' })
    await expect(individual).not.toBeChecked()
    await individual.check()
    await historyLink(page).click()
    await cartLink(page).click()
    await expect(page.getByRole('radio', { name: /^WGET/ })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: 'Browse Image' })).toBeChecked()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByRole('button', { name: 'Download ZIP', exact: true }))
        .toHaveAccessibleDescription(/512.0 KiB.*Product types from review.*Flat numbered folder per cart item/)
    await expect(individual).toBeChecked()
    await page.getByRole('button', { name: 'Review download options' }).click()
    const review = page.getByRole('dialog', { name: 'Download review' })
    await expect(review.getByRole('radio', { name: /^WGET/ })).toBeChecked()
    await expect(review.getByRole('checkbox', { name: 'Browse Image' })).toBeChecked()
    await expect(review.getByRole('switch', { name: 'Flat folder per cart item' })).toBeChecked()
    await review.getByRole('button', { name: 'Close download review' }).click()
    const other = page.getByRole('checkbox', { name: 'Select other.img' })
    await other.uncheck()
    await expect(individual).toHaveCount(0)
    await other.check()
    await expect(individual).toBeChecked()
    await page.reload()
    await expect(individual).not.toBeChecked()
    await expect(individual).toHaveAccessibleDescription('Original archive paths; duplicates saved once.')
})

test('restoring an older split download turns on individual folders', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('atlas-download-history', JSON.stringify([{
        id: 'older-split', name: 'Older ZIP', method: 'zip', filename: 'older.zip', date: '2026-12-04T00:18:31Z',
        items: ['a.img', 'b.img'].map((name) => ({ type: 'file', item: { uri: `/bundle/${name}` } })),
        productKeys: ['src'], union: false, status: 'Completed',
    }])))
    await page.goto('/cart?view=history')
    const row = page.getByRole('article', { name: /^ZIP download,/ })
    await expect(row.getByText('Primary Product / File', { exact: true })).toBeVisible()
    await expect(row.getByText('Flat folders', { exact: true })).toBeVisible()
    await row.getByRole('button', { name: 'Restore to cart' }).click()
    await page.getByRole('link', { name: 'View cart' }).click()
    await expect(page.getByRole('switch', { name: 'Flat folder per cart item' })).toBeChecked()
    await expect(page.getByLabel('Example file tree')).toContainText('0_file')
})

test('cart restore reports storage failure without changing the cart or claiming success', async ({ page }) => {
    await page.addInitScript(() => {
        const file = (name) => ({ type: 'file', item: { uri: `/bundle/${name}.img` } })
        localStorage.setItem('ATLAS_CART', JSON.stringify([file('current')]))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'zip', name: 'saved.zip', method: 'zip', filename: 'saved.zip', date: '2026-12-04T00:18:31Z',
            items: [file('saved')], productKeys: ['src'], status: 'Completed',
        }]))
        const setItem = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
            if (key === 'ATLAS_CART') { throw new DOMException('Synthetic quota exceeded', 'QuotaExceededError') }
            return setItem.call(this, key, value)
        }
    })
    await page.goto('/cart?view=history')
    await page.getByRole('button', { name: 'Restore to cart' }).click()
    await expect(page.getByText('Could not restore the cart.', { exact: false })).toBeVisible()
    await expect(cartLink(page)).toHaveText('Cart 1')
    await expect(page.getByRole('link', { name: 'View cart' })).toHaveCount(0)
})

test('review discloses partially known download size', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'file', item: { uri: '/bundle/known.img', size: 1048576 } },
            { type: 'file', item: { uri: '/bundle/unknown.img' } },
        ]))
    })
    await page.goto('/cart')
    await page.getByRole('checkbox', { name: 'Primary Product / File' }).check()
    await page.getByRole('radio', { name: /^ZIP/ }).check()
    const summary = page.getByLabel('Download summary')
    await expect(summary).toContainText('≥ 1.0 MiB')
    await expect(summary).toContainText('Size is a minimum. No size available for 1 matched file.')
})

test('a selected product type with no available files cannot enable export', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'image', item: { uri: '/image.img', related: { browse: { uri: '/image.jpg', size: 100 } } } },
            { type: 'file', item: { uri: '/source.img' } },
        ]))
    })
    await page.goto('/cart')
    await page.getByRole('checkbox', { name: 'Browse Image' }).check()
    await page.getByRole('radio', { name: /^ZIP/ }).check()
    await expect(page.getByRole('button', { name: 'Download ZIP', exact: true })).toBeEnabled()
    await page.locator('[data-type="image"]').getByRole('checkbox').uncheck()
    await expect(page.getByRole('checkbox', { name: 'Browse Image' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Download ZIP', exact: true })).toHaveCount(0)
})

test('cart names, shortened paths and responsive layouts keep items readable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const uri = 'atlas:pds4:mission:craft:/bundle/data/sol/long-folder-name/'
    await page.route('https://cart-previews.test/**', (route) => /(?:first|missing)\.svg/.test(route.request().url())
        ? route.fulfill({ status: 404 })
        : route.fulfill({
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
            { type: 'file', item: { uri: folderUri + 'with-preview.jpg', related: {
                browse: { uri: 'https://cart-previews.test/file.svg' },
            } } },
            { type: 'file', item: { uri: folderUri + 'failed.xml', images: ['https://cart-previews.test/missing.svg'] } },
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
    await expect(previews).toHaveCount(1)
    await expect(previews).toHaveAttribute('src', /second\.svg/)
    await expect(previews).toHaveAttribute('alt', '')
    await expect(previews).toHaveAttribute('loading', 'lazy')
    await expect.poll(() => previews.evaluateAll((images) => images.every((image) => image.naturalWidth > 0))).toBe(true)
    await expect(image.locator('[data-cart-preview] img')).toBeVisible()
    const filePreview = grid.locator('[cart-index="3"] [data-cart-preview] img')
    await expect.poll(() => filePreview.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
    const failedFile = grid.locator('[cart-index="4"] [data-cart-preview]')
    await failedFile.scrollIntoViewIfNeeded()
    await expect(failedFile.locator('img')).toHaveCount(0)
    await expect(failedFile.locator('svg')).toBeVisible()
    await first.scrollIntoViewIfNeeded()
    const placeholder = second.locator('[data-cart-preview]')
    await expect(placeholder.locator('img')).toHaveCount(0)
    await expect(placeholder.locator('svg')).toBeVisible()
    await expect(first.locator('[data-cart-bar]').getByRole('link', { name: 'Open query in Search' })).toBeVisible()
    await expect(image.locator('[data-cart-bar]').getByRole('button', { name: 'download product' })).toHaveCount(0)
    const checkRegister = async () => {
        const [strip, folderStrip, imageStrip, name, metrics, folderMetrics, imageMetrics, path, a, b, c] = await Promise.all([
            first.locator('[data-cart-preview]').boundingBox(), placeholder.boundingBox(), image.locator('[data-cart-preview]').boundingBox(), title.boundingBox(),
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
        if (page.viewportSize().width < 600) {
            const bar = await first.locator('[data-cart-bar]').boundingBox()
            expect(strip.width).toBe(56)
            expect(strip.height).toBe(strip.width)
            expect(strip.x - a.x).toBeLessThan(8)
            expect(strip.y).toBeGreaterThanOrEqual(bar.y + bar.height)
            expect(a.height).toBeLessThan(120)
        } else {
            expect(strip.x).toBeCloseTo(a.x + 1)
            expect(strip.y).toBeCloseTo(a.y + 1)
            expect(strip.height).toBeCloseTo(a.height - 2)
            expect(strip.y + strip.height).toBeGreaterThan(path.y + path.height)
        }
        expect(strip.x + strip.width).toBeLessThan(name.x)
        expect(metrics.x + metrics.width).toBeLessThan(a.x + a.width)
        expect(a.height).toBeCloseTo(b.height)
        expect(a.height).toBeCloseTo(c.height)
        expect(a.y - (b.y + b.height)).toBeGreaterThanOrEqual(8)
    }
    await checkRegister()
    await expect(title).toHaveCSS('white-space', 'nowrap')
    await expect(title).toHaveAttribute('title', 'mission=mars_2020 / instrument=navcam')
    expect((await title.boundingBox()).y).toBeGreaterThan((await first.getByText('Search query', { exact: true }).boundingBox()).y)
    for (const label of ['Remove selected items', 'Empty cart']) {
        await page.getByRole('button', { name: label, exact: true }).hover()
        await expect(page.getByRole('tooltip', { name: label, exact: true })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'Download ZIP', exact: true })).toHaveAccessibleDescription(/MiB/)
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
    const rail = await placeholder.boundingBox()
    expect(checkbox.x).toBeGreaterThanOrEqual(rail.x + rail.width)
    expect(checkbox.y).toBeGreaterThanOrEqual(rail.y)
    expect(checkbox.y + checkbox.height).toBeLessThanOrEqual(rail.y + rail.height)
    await second.getByRole('checkbox', { name: 'Select long-folder-name' }).uncheck()
    await expect(second).toHaveAttribute('data-selected', 'false')
    await second.getByRole('checkbox').check()

    await page.setViewportSize({ width: 320, height: 568 })
    const narrowTitle = image.getByRole('heading')
    const narrowMetrics = image.locator('[data-cart-metrics]')
    await expect.poll(async () => (await narrowTitle.boundingBox()).width).toBeGreaterThan(175)
    expect((await narrowTitle.boundingBox()).y).toBeLessThan((await narrowMetrics.boundingBox()).y)
    await expect(image.locator('[data-cart-bar]').getByTitle(/^Downloaded /)).toBeVisible()

    await page.setViewportSize({ width: 1440, height: 900 })
    await checkRegister()
    await expect(previews.last()).toBeVisible()
    await expect(first.getByRole('link', { name: 'Open query in Search' })).toBeVisible()
    await second.getByRole('link', { name: 'Open folder in Archive Explorer' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/archive-explorer' &&
        url.searchParams.get('uri') === uri.slice(0, -1))
    await page.goBack()
    await expect(first).toBeVisible()
    await expect.poll(async () => {
        const [controls, panel] = await Promise.all([navigation(page).boundingBox(), grid.boundingBox()])
        return controls && panel && controls.y + controls.height <= panel.y
    }).toBe(true)
    await second.getByRole('button', { name: 'remove from cart' }).click()
    const confirmation = page.getByRole('dialog')
    await confirmation.getByRole('button', { name: 'no button' }).click()
    await expect(second.getByRole('heading', { name: 'long-folder-name' })).toBeVisible()
    await second.getByRole('button', { name: 'remove from cart' }).click()
    await confirmation.getByRole('button', { name: 'yes button' }).click()
    await expect(grid.getByRole('heading', { name: 'long-folder-name' })).toHaveCount(0)

    await page.setViewportSize({ width: 390, height: 844 })
    await historyLink(page).click()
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
    expect(placeholderBox.height).toBe(placeholderBox.width)
    expect(browseBox.height).toBe(browseBox.width)
})

test('sort and select all align with the cart row rails and checkboxes across widths and with filters', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'image', item: { uri: '/bundle/a.img' } },
            { type: 'file', item: { uri: '/bundle/b.xml' } },
            { type: 'file', item: { uri: '/bundle/c.xml' } },
        ]))
    })
    await page.route('**/_search*', (route) => route.abort())
    await page.goto('/cart')
    const master = page.getByRole('checkbox', { name: /^Select all .*items/ })
    const sort = page.getByRole('combobox', { name: 'Sort cart by time added' })
    const file = page.getByRole('group', { name: 'Item types' }).getByRole('button', { name: 'File 2' })
    const rows = page.locator('#CartViewContent article')
    const centerX = ({ x, width }) => x + width / 2
    const right = ({ x, width }) => x + width
    const checkAlignment = async (count) => {
        await expect(rows).toHaveCount(count)
        const [masterBox, sortBox] = await Promise.all([master.boundingBox(), sort.boundingBox()])
        expect(right(sortBox)).toBeLessThanOrEqual(masterBox.x)
        for (const item of await rows.all()) {
            const [rowBox, railBox] = await Promise.all([
                item.getByRole('checkbox').boundingBox(), item.locator('[data-cart-preview]').boundingBox(),
            ])
            expect(Math.abs(centerX(masterBox) - centerX(rowBox))).toBeLessThanOrEqual(1)
            expect(Math.abs(sortBox.x - railBox.x)).toBeLessThanOrEqual(1)
            expect(Math.abs(right(sortBox) - right(railBox))).toBeLessThanOrEqual(1)
            expect(masterBox.width).toBe(rowBox.width)
            expect(masterBox.height).toBe(rowBox.height)
        }
    }
    for (const width of [1440, 1024, 390, 320]) {
        await page.setViewportSize({ width, height: 900 })
        if (width < 400) {
            const [filtersBox, sortBox] = await Promise.all([
                page.getByRole('group', { name: 'Item types' }).boundingBox(), sort.boundingBox(),
            ])
            expect(filtersBox.y - (sortBox.y + sortBox.height)).toBeGreaterThanOrEqual(10)
        }
        await checkAlignment(3)
        await file.click()
        await expect(master).toHaveAccessibleName('Select all matching items')
        await checkAlignment(2)
        await file.click()
    }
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
    const download = page.getByRole('button', { name: 'Download ZIP', exact: true })
    const master = page.getByRole('checkbox', { name: /^Select all .*items/ })
    const header = page.locator('[data-cart-header]')
    await expect(filters.getByRole('button')).toHaveCount(2)
    await expect(clear).toBeHidden()
    await expect(file).toHaveAttribute('aria-pressed', 'false')
    await expect(download).toHaveAccessibleDescription(/3.0 MiB/)
    await page.evaluate(() => document.fonts.ready)
    await page.setViewportSize({ width: 1440, height: 900 })
    const right = ({ x, width }) => x + width
    const centerY = ({ y, height }) => y + height / 2
    await expect.poll(async () => right(await file.boundingBox()) - right(await filters.boundingBox())).toBeCloseTo(0)
    const desktopFile = await file.boundingBox()
    expect(right(desktopFile)).toBeCloseTo(right(await filters.boundingBox()))
    expect(centerY(desktopFile)).toBeCloseTo(centerY(await master.boundingBox()))
    await page.setViewportSize({ width: 390, height: 844 })
    await expect.poll(async () => (await folder.boundingBox()).x - (await filters.boundingBox()).x).toBeCloseTo(0)
    const initialFile = await file.boundingBox()
    expect(initialFile.y).toBeGreaterThan((await master.boundingBox()).y)
    const { height: unfilteredHeight } = await header.boundingBox()
    await file.click()
    await expect(file).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(2)
    await expect(rows.locator('h4')).toHaveText(['second.img', 'first.img'])
    await expect(page.getByText('3 of 3 selected · 1 hidden')).toBeVisible()
    await expect(page.getByText(/Includes 1 selected item hidden by filters/)).toBeVisible()
    await expect(clear).toBeVisible()
    expect((await header.boundingBox()).height - unfilteredHeight).toBeLessThanOrEqual(28)
    expect((await file.boundingBox()).y - initialFile.y).toBeLessThanOrEqual(28)
    await expect(download).toHaveAccessibleDescription(/3.0 MiB/)
    await master.uncheck()
    await expect(master).not.toBeChecked()
    await expect(page.getByText('1 of 3 selected · 1 hidden')).toBeVisible()
    await expect(download).toHaveAccessibleDescription(/1.0 MiB/)
    await folder.click()
    await expect(folder).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(3)
    await expect(rows.getByRole('checkbox', { name: 'Select folder' })).toBeChecked()
    await expect(rows.getByRole('checkbox', { name: 'Select first.img' })).not.toBeChecked()
    await expect(master).toHaveAttribute('aria-checked', 'mixed')
    await expect(master).toHaveJSProperty('indeterminate', true)
    await folder.click()
    await master.check()
    await expect(page.getByText('3 of 3 selected · 1 hidden')).toBeVisible()
    await clear.click()
    await expect(master).toBeFocused()
    await expect(file).toHaveAttribute('aria-pressed', 'false')
    await expect(rows).toHaveCount(3)
    await file.click()
    await page.reload()
    await expect(file).toHaveAttribute('aria-pressed', 'false')
    await expect(rows).toHaveCount(3)
})

test('cart opens saved filters, records, containing folders and saved regexes', async ({ page }) => {
    const uri = 'atlas:pds4:mars_2020:perseverance:/bundle/data/example.img'
    const suffix = 'pds4:mars_2020:perseverance:/bundle/data/.*'
    const pattern = 'atlas:' + suffix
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
    await page.addInitScript(({ uri, suffix }) => {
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
            { type: 'regex', item: { scope: uri.slice(0, uri.lastIndexOf('/')), query: { bool: { must: [
                { regexp: { uri: { value: 'ATLAS\\:' + suffix, case_insensitive: false } } },
                { match: { 'archive.fs_type': 'file' } },
            ] } } } },
        ]))
    }, { uri, suffix })
    await page.goto('/search?_preset=ml')
    await expect.poll(() => requests.some((body) => body?.size > 0)).toBe(true)
    await expect(page).toHaveURL(/_preset=ml/)
    await page.getByRole('link', { name: 'go to cart' }).click()
    await page.getByRole('link', { name: 'Open query in Search' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/search' &&
        !url.searchParams.has('_preset') && url.searchParams.get('gather.common.mission') === 'mars_2020')
    await expect.poll(() => requests.some((body) => body?.size > 0 &&
        JSON.stringify(body.query).includes('"gather.common.mission":"mars_2020"'))).toBe(true)

    await page.goto('/cart')
    await page.getByRole('link', { name: 'Open record', exact: true }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/record' && url.searchParams.get('uri') === uri + '.xml')

    await page.goto('/cart')
    await page.locator('[data-type="file"]').getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Open containing folder in Archive Explorer' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/archive-explorer' &&
        url.searchParams.get('uri') === uri.slice(0, uri.lastIndexOf('/')))

    await page.goto('/cart')
    await page.getByRole('link', { name: 'Open regex', exact: true }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/regex-search' &&
        url.searchParams.get('pattern') === pattern && url.searchParams.get('case') === '1' &&
        url.searchParams.get('dirs') === '0' && url.searchParams.get('from') === 'cart' &&
        url.searchParams.get('scope') === uri.slice(0, uri.lastIndexOf('/')))
    await expect(page.getByRole('combobox', { name: 'Mission' })).toHaveValue('mars_2020')
    await expect(page.getByRole('combobox', { name: 'Bundle / volume' })).toHaveValue('bundle')
    await expect(page.getByLabel('Remaining path regex')).toHaveValue('/data/.*')
    await expect(page.getByText('Reopened from Cart')).toBeVisible()
    await expect.poll(() => requests.some((body) =>
        JSON.stringify(body?.query).includes(JSON.stringify({ value: pattern, case_insensitive: false })))).toBe(true)
})

test('cart actions distinguish navigation, item details, remove and more', async ({ page }) => {
    const searches = []
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/_mapping', (route) => route.fulfill({ json: {} }))
    await page.route(/_search/, (route) => { searches.push(route.request().url()); return route.abort() })
    await page.route('https://cart-previews.test/**', (route) => route.request().url().endsWith('broken.jpg')
        ? route.abort()
        : route.fulfill({
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="navy"/></svg>',
        }))
    await page.addInitScript(() => localStorage.setItem('ATLAS_CART', JSON.stringify([
        { type: 'image', addedAt: 1796383103000, item: { uri: '/bundle/navcam.img', release_id: 2, images: ['https://cart-previews.test/fallback.svg'],
            related: { src: { size: 1024 }, browse: { uri: 'https://cart-previews.test/broken.jpg' } } } },
        { type: 'file', item: { uri: 'https://archive.test/data/metadata.XML?version=4' } },
        { type: 'file', item: { uri: 'https://archive.test/data/label.LbL' } },
        { type: 'query', item: { name: 'Saved Mars search', query: { bool: { must: [{ term: { mission: 'mars_2020' } }] } } } },
        { type: 'query', item: { name: 'Complex saved search', query: { bool: {
            must: [{ term: { target: 'Mars' } }], must_not: [{ term: { target: 'Phobos' } }],
        } } } },
        { type: 'directory', item: { uri: '/bundle/sol-818/', total: 2, size: 2048 } },
        { type: 'regex', item: { name: 'Filename pattern', query: { bool: { must: [{ regexp: { uri: { value: '.*NAVCAM.*', case_insensitive: true } } }] } } } },
    ])))
    await page.goto('/cart')
    const actions = (name) => page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
        .getByRole('group', { name: 'Item actions' })
    const image = actions('navcam.img')
    const expected = ['Item details', 'Open record', 'remove from cart', 'More actions']
    await expect.poll(() => image.locator('button, a').evaluateAll((elements) => elements.map((element) => element.getAttribute('aria-label')))).toEqual(expected)
    const positions = await image.locator('button, a').evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().x))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    await expect(image.getByRole('link', { name: 'Open record' }).getByTestId('PageviewIcon')).toBeVisible()
    await expect(image.getByRole('button', { name: 'More actions' }).getByTestId('MoreVertIcon')).toBeVisible()
    await expect(page.getByRole('article').getByRole('group', { name: 'Item actions' }).getByRole('button', { name: /download/i })).toHaveCount(0)
    const direct = page.getByRole('link', { name: 'Open file in new tab' })
    await expect(direct).toHaveCount(2)
    for (const path of ['metadata.XML?version=4', 'label.LbL']) {
        const link = direct.and(page.locator(`[href="https://archive.test/data/${path}"]`))
        await expect(link).toHaveAttribute('target', '_blank')
        await expect(link).toHaveAttribute('rel', 'noopener')
        await expect(link.getByTestId('OpenInNewIcon')).toBeVisible()
    }

    const more = image.getByRole('button', { name: 'More actions' })
    await more.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu')).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Download source' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()

    const info = image.getByRole('button', { name: 'Item details' })
    const openRecordHref = await image.getByRole('link', { name: 'Open record' }).getAttribute('href')
    await info.click()
    const imageDetails = page.getByRole('dialog', { name: 'navcam.img' })
    await expect(imageDetails.getByRole('img', { name: 'Preview of navcam.img' })).toHaveAttribute('src', /fallback.svg$/)
    await expect(imageDetails.getByText('1.0 KiB')).toBeVisible()
    await expect(imageDetails.getByText('Added to cart')).toBeVisible()
    await expect(imageDetails.getByLabel('Cart estimate')).toContainText('1.0 KiB')
    await expect(imageDetails.getByRole('list', { name: 'Archive path' })).toContainText('bundle')
    const imageDetailActions = imageDetails.getByRole('group', { name: 'Item actions' })
    const openRecord = imageDetailActions.getByRole('link', { name: 'Open record' })
    const done = imageDetailActions.getByRole('button', { name: 'Done' })
    await expect(imageDetails.getByRole('button', { name: 'Close item details' })).toHaveCSS('height', '36px')
    await expect(imageDetails.getByRole('tab', { name: 'Overview' })).toHaveCSS('height', '36px')
    await expect(imageDetails.getByRole('button', { name: 'Copy URI' })).toHaveCSS('height', '36px')
    for (const control of [openRecord, done]) {
        await expect(control).toHaveCSS('height', '36px')
        await expect(control).toHaveCSS('padding-inline-start', '10px')
    }
    expect((await openRecord.boundingBox()).y).toBe((await done.boundingBox()).y)
    await expect(openRecord).toHaveAttribute('href', openRecordHref)
    await expect(openRecord).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(done).toHaveCSS('background-color', 'rgb(28, 103, 227)')
    const openAlternatives = imageDetailActions.getByRole('button', { name: 'Open alternatives' })
    await openAlternatives.focus()
    await page.keyboard.press('Enter')
    const openMenu = page.getByRole('menu', { name: 'Open alternatives' })
    await expect(openMenu.getByRole('menuitem', { name: 'Open containing folder in Archive Explorer' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(openMenu.getByRole('menuitem', { name: 'Open in new tab', exact: true })).toBeFocused()
    await expect(openMenu.getByRole('menuitem', { name: 'Open in Archive Explorer', exact: true })).toBeVisible()
    await expect(openMenu.getByRole('menuitem', { name: /download/i })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(openAlternatives).toBeFocused()
    await expect(imageDetails).toBeVisible()
    await expect(imageDetails.getByRole('button', { name: /download/i })).toHaveCount(0)
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    const copyTrigger = imageDetailActions.getByRole('button', { name: 'Copy', exact: true })
    await copyTrigger.click()
    const copyMenu = page.getByRole('menu', { name: 'Copy', exact: true })
    await expect(copyMenu.getByRole('menuitem', { name: 'Copy browse URL' })).toBeVisible()
    await expect(copyMenu.getByRole('menuitem', { name: 'Copy source URL' })).toBeVisible()
    await copyMenu.getByRole('menuitem', { name: 'Copy filename' }).click()
    await expect(imageDetails.getByRole('status')).toHaveText('Filename copied.')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('navcam.img')
    await expect(copyTrigger).toBeFocused()
    await done.click()
    await expect(info).toBeFocused()
    await info.click()
    await imageDetails.getByRole('button', { name: 'Close item details' }).click()
    await expect(info).toBeFocused()

    await actions('metadata.XML?version=4').getByRole('button', { name: 'Item details' }).click()
    const fileDetails = page.getByRole('dialog', { name: 'metadata.XML?version=4' })
    const fileOpen = fileDetails.getByRole('link', { name: 'Open file in new tab' })
    await expect(fileOpen).toHaveAttribute('href', 'https://archive.test/data/metadata.XML?version=4')
    await expect(fileOpen).toHaveAttribute('target', '_blank')
    await expect(fileOpen).toHaveAttribute('rel', 'noopener')
    await expect(fileOpen.getByTestId('OpenInNewIcon')).toBeVisible()
    await page.keyboard.press('Escape')
    const searchInfo = actions('Saved Mars search').getByRole('button', { name: 'Item details' })
    await searchInfo.click()
    const query = page.getByRole('dialog', { name: 'Saved Mars search' })
    const overview = query.getByRole('tab', { name: 'Overview' })
    const raw = query.getByRole('tab', { name: 'Raw JSON' })
    await expect(overview).toHaveAttribute('aria-selected', 'true')
    await expect(query.getByText(/Finds products with mission matching/)).toHaveCount(0)
    await expect(query.getByRole('heading', { name: 'What this finds' })).toHaveCount(0)
    await expect(query.getByRole('heading', { name: 'Saved Mars search' })).toHaveCSS('font-size', '18px')
    await expect(query.getByRole('link', { name: 'Open query in Search' })).toBeVisible()
    await expect(query.getByRole('button', { name: 'Open alternatives' })).toHaveCount(0)
    await query.getByRole('button', { name: 'Copy query' }).click()
    await expect(query.getByRole('status')).toHaveText('Query copied.')
    await expect(query.getByRole('tabpanel', { name: 'Overview' }).getByRole('heading').first()).toHaveText('Search filters')
    await expect(query.getByText('mars_2020', { exact: true })).toBeVisible()
    await expect(query.getByLabel('Formatted JSON')).toHaveCount(0)
    await raw.hover()
    await expect(raw).toHaveCSS('background-color', 'rgb(230, 239, 255)')
    await expect(raw).toHaveCSS('opacity', '1')
    await overview.focus()
    await page.keyboard.press('ArrowRight')
    await expect(raw).toBeFocused()
    await expect(raw).toHaveAttribute('aria-selected', 'true')
    await expect(query.getByRole('tabpanel', { name: 'Raw JSON' })).toBeVisible()
    expect(await query.getByLabel('Formatted JSON').textContent()).toBe(JSON.stringify({ bool: { must: [{ term: { mission: 'mars_2020' } }] } }, null, 2))
    await query.getByRole('button', { name: 'Copy JSON' }).click()
    await expect(query.getByRole('status')).toHaveText('JSON copied.')
    expect(await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()))).toEqual({ bool: { must: [{ term: { mission: 'mars_2020' } }] } })
    await raw.focus()
    await page.keyboard.press('ArrowLeft')
    await expect(overview).toBeFocused()
    await expect(overview).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Escape')
    await expect(searchInfo).toBeFocused()

    await actions('Complex saved search').getByRole('button', { name: 'Item details' }).click()
    const complex = page.getByRole('dialog', { name: 'Complex saved search' })
    await expect(complex.getByRole('tabpanel', { name: 'Overview' }).getByRole('heading').first()).toHaveText('Search filters')
    await expect(complex.getByText('Phobos', { exact: true })).toBeVisible()
    await expect(complex.getByText(/how filters are combined or excluded/)).toBeVisible()
    await expect(complex.getByRole('heading', { name: 'What this finds' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    await actions('sol-818').getByRole('button', { name: 'Item details' }).click()
    const folder = page.getByRole('dialog', { name: 'sol-818' })
    await expect(folder.getByRole('list', { name: 'Archive path' })).toContainText('sol-818')
    await expect(folder.getByText('Archive folder', { exact: true })).toBeVisible()
    await expect(folder.getByRole('button', { name: 'Open folder in Archive Explorer' })).toBeVisible()
    await expect(folder.getByRole('button', { name: 'Copy URI' })).toHaveCount(1)
    await page.keyboard.press('Escape')

    await actions('Filename pattern').getByRole('button', { name: 'Item details' }).click()
    const regex = page.getByRole('dialog', { name: 'Filename pattern' })
    await expect(regex.getByText('.*NAVCAM.*', { exact: true })).toBeVisible()
    await expect(regex.getByText(/Case insensitive/)).toBeVisible()
    await expect(regex.getByRole('heading', { name: 'How to read this pattern' })).toBeVisible()
    await expect(regex.getByRole('link', { name: 'Open regex', exact: true })).toBeVisible()
    await expect(regex.getByText('Does not match', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    expect(searches).toHaveLength(0)

    const remove = image.getByRole('button', { name: 'remove from cart' })
    await remove.hover()
    await expect(remove).toHaveCSS('color', 'rgb(198, 40, 40)')
    await remove.click()
    const confirmation = page.getByRole('dialog', { name: 'Remove item from cart?' })
    await expect(confirmation.getByText('navcam.img', { exact: true })).toBeVisible()
    await expect(confirmation).toHaveAccessibleDescription(/download history aren’t changed/)
    await expect(confirmation.getByRole('button', { name: 'yes button' })).toHaveText('Remove')
    await expect(confirmation.getByRole('button', { name: 'yes button' })).toHaveCSS('background-color', 'rgb(198, 40, 40)')
    await expect(confirmation.getByRole('button', { name: 'no button' })).toBeFocused()
    for (const control of ['close modal', 'no button', 'yes button']) {
        await expect(confirmation.getByRole('button', { name: control })).toHaveCSS('height', '36px')
    }
    await confirmation.getByRole('button', { name: 'yes button' }).hover()
    await expect(confirmation.getByRole('button', { name: 'yes button' })).toHaveCSS('background-color', 'rgb(165, 29, 29)')
    await expect(confirmation.getByRole('button', { name: 'yes button' })).toHaveCSS('color', 'rgb(255, 255, 255)')
    await confirmation.getByRole('button', { name: 'no button' }).click()
    await expect(image).toBeVisible()

    await info.click()
    await imageDetails.getByRole('button', { name: 'Remove from cart' }).click()
    await expect(imageDetails).toBeHidden()
    await expect(confirmation.getByRole('button', { name: 'no button' })).toBeFocused()
    await confirmation.getByRole('button', { name: 'no button' }).click()
    await expect(info).toBeFocused()
    await page.setViewportSize({ width: 320, height: 568 })
    await info.click()
    for (const control of [openRecord, openAlternatives, copyTrigger, done, imageDetails.getByRole('button', { name: 'Copy URI' })]) {
        await expect(control).toHaveCSS('height', '44px')
    }
    expect((await openRecord.boundingBox()).y).toBe((await openAlternatives.boundingBox()).y)
    expect((await openRecord.boundingBox()).y).toBe((await done.boundingBox()).y)
    await expect(done).toBeInViewport({ ratio: 1 })
    await openAlternatives.click()
    await expect(openMenu.getByRole('menuitem', { name: 'Open containing folder in Archive Explorer' })).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
    await done.click()
    await expect(info).toBeFocused()
    await actions('sol-818').getByRole('button', { name: 'Item details' }).click()
    const folderOpen = folder.getByRole('button', { name: 'Open folder in Archive Explorer' })
    await expect(folderOpen).toHaveCSS('height', '44px')
    const [folderOpenBounds, folderDoneBounds] = await Promise.all([
        folderOpen.boundingBox(), folder.getByRole('button', { name: 'Done' }).boundingBox(),
    ])
    expect(folderOpenBounds.y).toBe(folderDoneBounds.y)
    expect(folderOpenBounds.x + folderOpenBounds.width).toBeLessThan(folderDoneBounds.x)
    expect(filterCriticalJsErrors(errors)).toEqual([])
})

test('History shows the product label alongside the item type for XML and image downloads', async ({ page }) => {
    await page.addInitScript(() => {
        const entry = {
            id: 'xml', name: 'metadata.zip', method: 'zip', filename: 'metadata.zip',
            date: '2026-12-04T00:18:31Z', status: 'Completed', size: 1024, count: 1,
            items: [{ type: 'file', item: { uri: '/archive/navcam.xml' } }],
            productKeys: ['src'], union: false,
        }
        localStorage.setItem('atlas-download-history', JSON.stringify([entry, {
            ...entry, id: 'image', date: '2026-12-03T00:18:31Z', union: true,
            items: [{ type: 'image', item: { uri: '/archive/navcam.img' } }],
        }]))
    })
    await page.goto('/cart?view=history')
    const xml = page.getByRole('article', { name: /^ZIP download/ }).filter({ has: page.getByRole('heading', { name: 'navcam.xml' }) })
    const image = page.getByRole('article', { name: /^ZIP download/ }).filter({ has: page.getByRole('heading', { name: 'navcam.img' }) })
    for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 844 })
        await expect(xml.locator('[data-history-totals]')).toHaveText('1.0 KiB · 1 file')
        await expect(xml.locator('[data-cart-bar]').getByText('Flat folders', { exact: true })).toBeVisible()
        for (const [card, type] of [[xml, 'File'], [image, 'Single image']]) {
            const bar = card.locator('[data-cart-bar]')
            const itemType = bar.getByText(type, { exact: true })
            const product = bar.getByText('Primary Product / File', { exact: true })
            await expect(product).toBeInViewport({ ratio: 1 })
            const [typeBox, productBox] = await Promise.all([itemType.boundingBox(), product.boundingBox()])
            expect(Math.abs(typeBox.y + typeBox.height / 2 - productBox.y - productBox.height / 2)).toBeLessThan(1)
        }
    }
    await xml.getByRole('button', { name: /^Show details/ }).click()
    await expect(xml.getByRole('region', { name: 'Download details' }).getByText('Product types: Primary Product / File')).toBeVisible()
})

test('shows chronological single and grouped downloads with read-only group details', async ({ page }) => {
    await page.route('https://cart-previews.test/**', (route) => route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="navy"/></svg>',
    }))
    await page.addInitScript(() => {
        const file = { type: 'file', item: { uri: '/archive/product.img', related: { src: { size: 1024 } } } }
        const folder = { type: 'directory', item: { uri: '/archive/ncam/' } }
        const image = { type: 'image', item: { uri: '/archive/navcam.img', related: {
            browse: { uri: 'https://cart-previews.test/image.svg' },
        } } }
        const items = [folder, file, image]
        const shared = { items, productKeys: ['src'], count: 2, size: 1048576 }
        localStorage.setItem('atlas-download-history', JSON.stringify([
            { ...shared, id: 'zip', name: 'Mars archive', method: 'zip', filename: 'mars.zip',
                date: '2026-12-04T00:18:31Z', status: 'Completed' },
            { ...shared, id: 'curl', name: 'Navcam retrieval', method: 'curl', filename: 'navcam.sh', pinned: true,
                date: '2026-12-03T00:18:31Z', union: false, status: 'Script saved' },
            { ...shared, id: 'wget', name: 'wget.sh', method: 'wget', filename: 'wget.sh', items: [image],
                date: '2026-12-03T00:12:31Z', status: 'Script saved' },
            { ...shared, id: 'csv', name: 'export.csv', method: 'csv', filename: 'export.csv',
                date: '2026-12-02T00:18:31Z', status: 'Export saved' },
            { ...shared, id: 'txt', name: 'export.txt', method: 'txt', filename: 'export.txt', items: [file],
                date: '2026-12-02T00:12:31Z', status: 'Export saved' },
        ]))
    })
    await page.goto('/cart')
    await historyLink(page).click()
    await expect(historyLink(page)).toHaveAttribute('aria-current', 'page')
    await expect(historyLink(page)).toHaveText('History 5')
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
    await expect(page.getByRole('heading', { name: 'Pinned' })).toHaveCount(0)
    await expect(retrieval.getByRole('img', { name: 'Pinned' })).toHaveCount(0)
    await expect(retrieval.getByText('Navcam retrieval', { exact: true })).toHaveCount(0)
    await expect(retrieval.getByText('Group · 3 items', { exact: true })).toBeVisible()
    for (const label of ['Folder', 'File', 'Single image', 'ncam, product.img', '+1 more']) {
        await expect(retrieval.getByText(label, { exact: true })).toBeVisible()
    }
    const card = retrieval.locator('[data-history-totals]')
    const [size, count] = await Promise.all([
        card.getByText('1.0 MiB', { exact: true }).boundingBox(), card.getByText('2 files', { exact: true }).boundingBox(),
    ])
    expect(Math.abs(size.y - count.y)).toBeLessThan(2)
    await expect(wget.getByRole('heading', { name: 'navcam.img' })).toBeVisible()
    const wgetPreview = wget.locator('[data-cart-preview] img')
    await expect(wgetPreview).toBeVisible()
    await expect(wgetPreview).toHaveAttribute('alt', '')
    await expect(wget.getByRole('button')).toHaveCount(2)
    for (const row of [archive, retrieval, wget, csv, txt]) {
        await expect(row.getByRole('button', { name: 'Restore to cart' })).toHaveCount(1)
        await expect(row.getByRole('button', { name: /^Show details/ })).toHaveCount(1)
        await expect(row.getByRole('button', { name: /More download actions|More restore options/ })).toHaveCount(0)
        await expect(row.getByRole('region', { name: 'Download details' })).toHaveCount(0)
    }
    for (const exported of [csv, txt]) {
        await expect(exported.getByText(/Flat folders/)).toHaveCount(0)
        await exported.getByRole('button', { name: /^Show details/ }).click()
        const exportDetails = exported.getByRole('region', { name: 'Download details' })
        await expect(exportDetails).toBeVisible()
        await expect(exportDetails.getByText(/Folder layout:/)).toHaveCount(0)
        await exported.getByRole('button', { name: /^Hide details/ }).click()
    }

    for (const width of [1280, 390, 320]) {
        await page.setViewportSize({ width, height: 844 })
        const [controls, cartSegment, historySegment, title, back] = await Promise.all([
            navigation(page).boundingBox(), cartLink(page).boundingBox(), historyLink(page).boundingBox(),
            page.getByRole('heading', { name: 'Download history', exact: true }).boundingBox(),
            page.getByRole('button', { name: 'return', exact: true }).boundingBox(),
        ])
        expect(controls.x + controls.width).toBeLessThan(width)
        expect(Math.abs(cartSegment.width - historySegment.width)).toBeLessThan(1)
        expect(back.x + back.width).toBeLessThan(title.x)
        expect(title.x + title.width).toBeLessThan(controls.x)
        expect(Math.abs(title.y + title.height / 2 - controls.y - controls.height / 2)).toBeLessThan(2)
        await cartLink(page).click()
        await expect(cartLink(page)).toHaveAttribute('aria-current', 'page')
        expect(await navigation(page).boundingBox()).toEqual(controls)
        await historyLink(page).click()
        await expect(historyLink(page)).toHaveAttribute('aria-current', 'page')
        const actions = retrieval.getByRole('group', { name: 'Download actions' })
        const restoreButton = actions.getByRole('button', { name: 'Restore to cart' })
        await expect(restoreButton.locator('svg')).toBeVisible()
        const fullLabelSuffix = restoreButton.getByText('to cart', { exact: true })
        if (width >= 600) {
            await expect(fullLabelSuffix).toBeVisible()
        } else {
            await expect(fullLabelSuffix).toBeHidden()
        }
        await expect(restoreButton).toHaveCSS('border-top-style', 'solid')
        const [cardBounds, bar, restore, expand] = await Promise.all([
            retrieval.boundingBox(), actions.boundingBox(),
            restoreButton.boundingBox(),
            actions.getByRole('button', { name: /^Show details/ }).boundingBox(),
        ])
        expect(bar.x + bar.width).toBeLessThanOrEqual(cardBounds.x + cardBounds.width)
        expect(restore.x + restore.width).toBeLessThanOrEqual(expand.x)
        expect(Math.abs((restore.y + restore.height / 2) - (expand.y + expand.height / 2))).toBeLessThan(2)
        expect(restore.height).toBe(width < 600 ? 44 : 36)
        const singleRestore = await wget.getByRole('button', { name: 'Restore to cart' }).boundingBox()
        expect(singleRestore.x).toBe(restore.x)
        expect(singleRestore.width).toBe(restore.width)
        const [groupTotals, singleTotals] = await Promise.all([
            card.boundingBox(), wget.locator('[data-history-totals]').boundingBox(),
        ])
        expect(Math.abs(groupTotals.x + groupTotals.width - singleTotals.x - singleTotals.width)).toBeLessThan(1)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await retrieval.getByRole('button', { name: /^Show details/ }).click()
    const detail = retrieval.getByRole('region', { name: 'Download details' })
    await expect(detail.getByText('Method: CURL')).toBeVisible()
    await expect(detail.getByText('Product types: Primary Product / File')).toBeVisible()
    await expect(detail.getByText('Folder layout: Flat folder per item')).toBeVisible()
    await expect(detail.getByText('Selected folders kept their own subfolders.')).toBeVisible()
    await expect(detail.getByText('What Atlas saved', { exact: false })).toHaveCount(0)
    await expect(detail.getByLabel('Example file tree')).toHaveCount(0)
    const items = detail.getByRole('group', { name: 'Items included' }).getByRole('article')
    await expect(items).toHaveCount(3)
    const item = items.filter({ has: page.getByRole('heading', { name: 'product.img' }) })
    await item.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    await expect(item).toBeInViewport({ ratio: 1 })
    await expect(item.locator('[data-cart-metrics]')).toHaveText(/1\.0 KiB\s*1 file/)
    await expect(item.locator('[data-cart-preview] svg')).toBeVisible()
    await expect(item.getByRole('checkbox')).toHaveCount(0)
    await expect(item.getByRole('button')).toHaveCount(0)
    await expect(item.getByRole('link')).toHaveCount(0)
    await retrieval.getByRole('button', { name: /^Hide details/ }).click()
    await expect(detail).toHaveCount(0)
})
