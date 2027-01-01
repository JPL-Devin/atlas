import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { waitForAppReady } from '../../helpers/atlas-helpers.js'

/**
 * Error states, status announcements and focus return.
 *
 * Every backend call is mocked. No download or add-to-cart control is clicked:
 * the cart's download error and progress card are shown by setting the same
 * component state a download would set.
 */

const record = {
    uri: 'atlas:pds4:artemis2:artemis2:/bundle/data/art002e031160_saw3_raw_v01.tif',
    gather: {
        common: { mission: 'artemis2', spacecraft: 'artemis2', kind: 'regular', target: ['moon'] },
        pds_archive: { file_name: 'art002e031160_saw3_raw_v01.tif', pds_standard: 'pds4' },
    },
}
const hitsPage = (from, size, total) => ({
    hits: {
        total: { value: total, relation: 'eq' },
        hits: Array.from({ length: Math.min(size, total - from) }, (_, i) => ({
            _index: 'atlas',
            _id: `record-${from + i}`,
            _source: record,
        })),
    },
})
const mockMapping = (page) =>
    page.route(/_mapping/, (route) =>
        route.fulfill({ json: { atlas: { mappings: { properties: {} } } } })
    )

const cartItem = (i) => ({
    type: 'file',
    checked: false,
    // Later items are newer, and the cart lists newest first.
    addedAt: 1_700_000_000_000 + i,
    item: {
        uri: `atlas:pds4:test:test:/bundle/data/file_${i}.img`,
        name: `file_${i}.img`,
        size: 1024,
    },
})
const openCart = async (page, count) => {
    await mockMapping(page)
    await page.route(/_search/, (route) => route.fulfill({ json: hitsPage(0, 0, 0) }))
    await page.addInitScript(
        (items) => {
            if (!sessionStorage.getItem('seeded')) {
                localStorage.setItem('ATLAS_CART', JSON.stringify(items))
                sessionStorage.setItem('seeded', '1')
            }
        },
        Array.from({ length: count }, (_, i) => cartItem(i))
    )
    await page.goto('/cart', { waitUntil: 'domcontentloaded' })
    await waitForAppReady(page)
}

// Selecting what to download shows the download methods; nothing is downloaded.
const chooseProducts = async (page) => {
    await page.getByRole('checkbox', { name: 'Select file_0.img' }).check()
    await page.getByRole('checkbox', { name: 'Primary Product / File' }).check()
}

// Sets a useState value of the nearest component above `locator` holding `match`.
// `pick` chooses among that component's matching values, in declaration order.
const setComponentState = (locator, match, pick, value) =>
    locator.evaluate(
        (el, { match, pick, value }) => {
            const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
            const hooks = []
            for (let fiber = el[key]; fiber && !hooks.length; fiber = fiber.return) {
                if (typeof fiber.type !== 'function') {
                    continue
                }
                // The element may point at either copy of the fiber; take the current one.
                for (const copy of [fiber, fiber.alternate]) {
                    if (!copy || hooks.length) {
                        continue
                    }
                    for (let hook = copy.memoizedState; hook; hook = hook.next) {
                        if (
                            typeof hook.queue?.dispatch === 'function' &&
                            hook.memoizedState === match
                        ) {
                            hooks.push(hook)
                        }
                    }
                }
            }
            hooks.at(pick).queue.dispatch(value)
        },
        { match, pick, value }
    )

const contrastViolations = async (page, selector) => {
    const results = await new AxeBuilder({ page })
        .include(selector)
        .withRules(['color-contrast'])
        .analyze()
    return results.violations
}

test.describe('SH-1: unknown URLs', () => {
    test('a direct unknown URL shows a 404 page with a way back', async ({ page }) => {
        const response = await page.goto('/no-such-page', { waitUntil: 'domcontentloaded' })
        expect(response.status()).toBe(404)
        await expect(
            page.getByRole('heading', { level: 1, name: '404 Lost to the Ghoul' })
        ).toBeVisible()
        await expect(page).toHaveTitle(/Page not found/)
        await expect(page.getByRole('img', { name: /Great Galactic Ghoul/ })).toBeVisible()
        await expect(page.getByText(/G\. W\. Burton, from JPL 605-230/)).toBeVisible()
        await expect(page.getByText(/page at this address, but the ghoul is so cute!/)).toBeVisible()
        await expect(page.getByRole('main').getByRole('link', { name: 'Archive Explorer' })).toBeVisible()
        expect(await contrastViolations(page, '#atlas-main')).toEqual([])
        await page.getByRole('main').getByRole('link', { name: 'Search images' }).click()
        await expect(page).toHaveURL(/\/search/)
        await expect(page.getByRole('heading', { name: /Lost to the Ghoul/ })).toHaveCount(0)
    })

    test('the 404 page fits a phone without sideways scrolling', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 })
        await page.goto('/no-such-page', { waitUntil: 'domcontentloaded' })
        await expect(page.getByRole('main').getByRole('link', { name: 'Search images' })).toBeVisible()
        await expect(page.getByRole('img', { name: /Great Galactic Ghoul/ })).toBeVisible()
        await expect(page.getByText(/G\. W\. Burton, from JPL 605-230/)).toBeVisible()
        await expect(page.getByText(/page at this address, but the ghoul is so cute!/)).toBeVisible()
        const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        )
        expect(overflow).toBeLessThanOrEqual(0)
    })

    test('a missing file still returns a plain 404', async ({ request }) => {
        const response = await request.get('/no-such-file.png')
        expect(response.status()).toBe(404)
        expect(await response.text()).not.toContain('<div id="root"')
    })
})

test.describe('R-2: record that cannot be shown', () => {
    // The record panel stays; its actions are disabled, and never clicked here.
    const expectNoActions = async (page) => {
        await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible()
        await expect(page.getByRole('button', { name: 'add record to cart' })).toBeDisabled()
        await expect(page.getByRole('button', { name: 'download record products' })).toBeDisabled()
        await expect(page.getByRole('button', { name: 'button options' })).toBeDisabled()
        await expect(page.getByRole('button', { name: 'copy record filename' })).toBeDisabled()
        // The notice sits in the viewer column, to the right of the panel.
        const tab = await page.getByRole('tab', { name: 'Overview' }).boundingBox()
        const alert = await page.getByRole('alert').boundingBox()
        expect(alert.x).toBeGreaterThan(tab.x + tab.width)
    }

    test('an unknown uri says the record was not found and keeps the panel with its actions disabled', async ({ page }) => {
        await mockMapping(page)
        await page.route(/_search/, (route) => route.fulfill({ json: hitsPage(0, 0, 0) }))
        await page.goto('/record?uri=atlas:pds4:none:none:/missing.img', {
            waitUntil: 'domcontentloaded',
        })
        const alert = page.getByRole('alert').filter({ hasText: 'Record Not Found' })
        await expect(alert).toBeVisible()
        await expect(
            page.getByRole('heading', { level: 1, name: 'Record Not Found' })
        ).toBeVisible()
        await expectNoActions(page)
        expect(await contrastViolations(page, '[role="alert"]')).toEqual([])
    })

    test('a failed lookup says the record could not be loaded and keeps the panel with its actions disabled', async ({
        page,
    }) => {
        await mockMapping(page)
        await page.route(/_search/, (route) => route.fulfill({ status: 500, json: { error: 'x' } }))
        await page.goto('/record?uri=atlas:pds4:none:none:/missing.img', {
            waitUntil: 'domcontentloaded',
        })
        await expect(page.getByRole('alert').filter({ hasText: 'Record Error' })).toBeVisible()
        await expectNoActions(page)
        expect(await contrastViolations(page, '[role="alert"]')).toEqual([])
    })

    test('on a phone the notice stays when a metadata tab hides the viewer', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 })
        await mockMapping(page)
        await page.route(/_search/, (route) => route.fulfill({ json: hitsPage(0, 0, 0) }))
        await page.goto('/record?uri=atlas:pds4:none:none:/missing.img', {
            waitUntil: 'domcontentloaded',
        })
        await expect(page.getByRole('alert').filter({ hasText: 'Record Not Found' })).toBeVisible()
        await page.getByRole('tab', { name: 'Product Label' }).click()
        await expect(page.getByRole('alert').filter({ hasText: 'Record Not Found' })).toBeVisible()
    })
})

test.describe('AE-5: Archive Explorer request failure', () => {
    test('a failed column load shows an error and Retry reloads it', async ({ page }) => {
        let fail = true
        await mockMapping(page)
        await page.route(/_search/, (route) => {
            if (fail) {
                return route.fulfill({ status: 500, json: { error: 'x' } })
            }
            const body = route.request().postDataJSON()
            const aggregations = Object.fromEntries(
                Object.keys(body.aggs || {}).map((key) => [
                    key,
                    { buckets: [{ key: 'mars_2020', doc_count: 1 }] },
                ])
            )
            return route.fulfill({
                json: { aggregations, hits: { total: { value: 0 }, hits: [] } },
            })
        })
        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })

        const alert = page.getByRole('alert').filter({ hasText: 'Could not load this list' })
        await expect(alert).toBeVisible()
        await expect(page.getByRole('progressbar')).toHaveCount(0)
        expect(await contrastViolations(page, '[role="alert"]')).toEqual([])

        fail = false
        await page.getByRole('button', { name: 'Retry' }).click()
        await expect(page.locator('li', { hasText: 'Mars 2020' }).first()).toBeVisible()
        await expect(alert).toHaveCount(0)
    })
})

test.describe('SR-12: search status announcements', () => {
    test('the result count and the empty state are in status regions', async ({ page }) => {
        let total = 1000
        await mockMapping(page)
        await page.route(/_search/, (route) => {
            const body = route.request().postDataJSON() || {}
            if (body.size === 0) {
                return route.fulfill({ json: { ...hitsPage(0, 0, total), aggregations: {} } })
            }
            return route.fulfill({ json: hitsPage(body.from || 0, body.size, total) })
        })
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.locator('[result-id]').first()).toBeVisible({ timeout: 30_000 })
        await expect(page.getByRole('status').filter({ hasText: /100\s+of\s+1\.0K/ })).toBeVisible()

        total = 0
        await page.goto('/search?_text=nothing', { waitUntil: 'domcontentloaded' })
        await expect(page.getByRole('status').filter({ hasText: 'No Records Found' })).toBeVisible()
        await expect(page.getByRole('alert').filter({ hasText: 'No Records Found' })).toHaveCount(0)
    })

    test('a search failure is in an alert region', async ({ page }) => {
        await mockMapping(page)
        await page.route(/_search/, (route) => route.fulfill({ status: 500, json: { error: 'x' } }))
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await expect(page.getByRole('alert').filter({ hasText: 'Search Error' })).toBeVisible({
            timeout: 30_000,
        })
    })

    test('loading the next page is announced as text', async ({ page }) => {
        await mockMapping(page)
        await page.route(/_search/, async (route) => {
            const body = route.request().postDataJSON() || {}
            if (body.size === 0) {
                return route.fulfill({ json: { ...hitsPage(0, 0, 1000), aggregations: {} } })
            }
            if (body.from > 0) {
                await new Promise((resolve) => setTimeout(resolve, 3_500))
            }
            return route.fulfill({ json: hitsPage(body.from || 0, body.size, 1000) })
        })
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        const rows = page.locator('[result-id]')
        await expect(rows.first()).toBeVisible({ timeout: 30_000 })
        // The grid grows as it renders, so keep scrolling until the next page is asked for
        await expect(async () => {
            await rows.last().evaluate((el) => {
                for (let node = el.parentElement; node; node = node.parentElement) {
                    if (node.scrollHeight > node.clientHeight) {
                        node.scrollTop = node.scrollHeight
                    }
                }
            })
            await expect(
                page.getByRole('status').filter({ hasText: 'Loading more results' })
            ).toHaveCount(1, { timeout: 300 })
        }).toPass({ timeout: 10_000 })
    })
})

test.describe('C-5: cart download error', () => {
    const message = 'Download failed (mocked)'

    test('each desktop download tab announces its error with readable text', async ({ page }) => {
        await openCart(page, 1)
        await chooseProducts(page)
        for (const name of ['ZIP', 'WGET', 'CURL', 'CSV', 'TXT']) {
            await page.getByRole('radio', { name: new RegExp(`^${name} `) }).check()
            const alert = page.getByRole('main').getByRole('alert')
            await expect(alert).toBeEmpty()
            await setComponentState(alert, null, -1, message)
            await expect(alert).toHaveText(message)
            expect(await contrastViolations(page, '[role="alert"]')).toEqual([])
        }
    })

    test('the mobile download bar announces its error with readable text', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 })
        await openCart(page, 1)
        const alert = page.getByRole('alert').filter({ has: page.locator(':scope:empty') })
        await setComponentState(alert.first(), null, -1, message)
        await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
        await expect(page.getByRole('button', { name: 'close error' })).toBeVisible()
        expect(await contrastViolations(page, '[role="alert"]')).toEqual([])
    })
})

test.describe('C-6: download progress card', () => {
    const status = {
        overall: {
            percent: 40,
            buffer: 50,
            current: 4,
            total: 10,
            estimatedTimeRemaining: 60_000,
            elapsedTime: 30_000,
        },
    }

    test('the download card labels progress, announces state changes and removes completed controls', async ({
        page,
    }) => {
        await openCart(page, 1)
        await chooseProducts(page)
        await page.getByRole('radio', { name: /^ZIP / }).check()
        const alert = page.getByRole('main').getByRole('alert')
        await setComponentState(alert, null, 0, status)

        const progress = page.getByRole('progressbar', { name: 'Download progress' })
        await expect(progress).toBeVisible()
        await expect(page.locator('[data-download-card]')).toContainText('ZIP download')
        await expect(page.locator('[data-download-card]')).toContainText('Downloading')
        await expect(page.locator('[data-download-card]')).toContainText(
            '4 of 10 files · 00:00:30 elapsed · 00:01:00 left'
        )
        const pause = page.getByRole('button', { name: 'Pause' })
        const stop = page.getByRole('button', { name: 'Stop' })
        await expect(pause).toBeEnabled()
        await expect(stop).toBeEnabled()
        expect(await contrastViolations(page, '[data-download-card]')).toEqual([])

        const announcement = page.getByRole('status').filter({ hasText: /^Download / })
        await setComponentState(progress, 'running', 0, 'paused')
        await expect(progress).toBeVisible()
        await expect(announcement).toHaveText('Download paused')
        await expect(page.locator('[data-download-card]')).toContainText('Paused')
        await expect(page.locator('[data-download-card]')).toContainText('4 of 10 files · paused')
        await expect(page.getByRole('button', { name: 'Resume' })).toBeEnabled()
        expect(await contrastViolations(page, '[data-download-card]')).toEqual([])

        await setComponentState(stop, 'paused', 0, 'stopped')
        await expect(progress).toBeVisible()
        await expect(announcement).toHaveText('Download stopped')
        await expect(page.locator('[data-download-card]')).toContainText('Stopped')
        await expect(page.locator('[data-download-card]')).toContainText(
            'Stopped after 4 of 10 files'
        )
        await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Resume' })).toHaveCount(0)
        await expect(stop).toHaveCount(0)
        expect(await contrastViolations(page, '[data-download-card]')).toEqual([])
    })

    test('a completed download shows the done state without controls', async ({ page }) => {
        await openCart(page, 1)
        await chooseProducts(page)
        await page.getByRole('radio', { name: /^ZIP / }).check()
        const alert = page.getByRole('main').getByRole('alert')
        await setComponentState(alert, null, 0, {
            overall: {
                ...status.overall,
                percent: 100,
                current: 10,
                total: 10,
            },
        })

        const card = page.locator('[data-download-card]')
        await expect(page.getByRole('progressbar', { name: 'Download progress' })).toBeVisible()
        await expect(card).toContainText('Done')
        await expect(card).toContainText('10 of 10 files')
        await expect(page.getByRole('status').filter({ hasText: /^Download done$/ })).toBeVisible()
        await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Resume' })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0)
        expect(await contrastViolations(page, '[data-download-card]')).toEqual([])
    })

    test('mobile Stop remains announced after the download card unmounts', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 })
        await openCart(page, 1)
        await page.getByRole('checkbox', { name: 'Select file_0.img' }).check()
        const alert = page.getByRole('alert').filter({ has: page.locator(':scope:empty') }).first()
        await expect(page.getByRole('button', { name: 'Download ZIP' })).toBeVisible()
        await setComponentState(alert, false, 0, true)
        await expect(page.getByRole('button', { name: 'Download ZIP' })).toHaveCount(0)
        await setComponentState(alert, null, 0, status)

        const card = page.locator('[data-download-card]')
        await expect(card).toBeVisible()
        await page.getByRole('button', { name: 'Stop' }).click()
        await expect(card).toHaveCount(0)
        await expect(
            page.getByRole('status').filter({ hasText: 'Download stopped' })
        ).toHaveText('Download stopped')
    })
})

test.describe('C-7: focus after removing from the cart', () => {
    const remove = async (page, name) => {
        await page
            .locator('[cart-index]')
            .filter({ hasText: name })
            .getByRole('button', { name: /remove/i })
            .click()
        await page.getByRole('button', { name: 'yes button' }).click()
        await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    const expectFocused = (page, name) =>
        expect(page.getByRole('checkbox', { name: `Select ${name}` })).toBeFocused()

    test("focus moves to the row that took the removed row's place", async ({ page }) => {
        await openCart(page, 3)
        // Rows are listed file_2, file_1, file_0.
        await remove(page, 'file_2.img')
        await expectFocused(page, 'file_1.img')
        await expect(page.getByRole('status').filter({ hasText: /^Removed/ })).toHaveText(
            'Removed file_2.img from cart'
        )
        await remove(page, 'file_1.img')
        await expectFocused(page, 'file_0.img')
        await expect(page.getByRole('status').filter({ hasText: /^Removed/ })).toHaveText(
            'Removed file_1.img from cart'
        )
    })

    test('removing the last row focuses the new last row', async ({ page }) => {
        await openCart(page, 2)
        await remove(page, 'file_0.img')
        await expectFocused(page, 'file_1.img')
    })

    test('removing the only row focuses the empty cart heading', async ({ page }) => {
        await openCart(page, 1)
        await remove(page, 'file_0.img')
        await expect(page.getByRole('heading', { name: "Your Cart's Empty" })).toBeFocused()
    })
})
