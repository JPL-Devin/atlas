import { test, expect } from '@playwright/test'
import record from '../../fixtures/records/mars2020-navcam.json'

/**
 * Phone layouts: nothing interactive is clipped or unreachable at the two
 * phone sizes the a11y audit used (375x667, and 320x568 as the 400% zoom
 * equivalent of 1280px).
 *
 * Every `_search` is mocked. No download or add-to-cart control is clicked.
 */

const PHONES = [
    { width: 375, height: 667 },
    { width: 320, height: 568 },
]

const emptySearch = (page) =>
    page.route(/_search/, (route) =>
        route.fulfill({ json: { hits: { total: { value: 0 }, hits: [] } } })
    )

// Controls that start left of the viewport, end right of it, or clip their own label.
const clippedControls = (scope) =>
    scope.evaluateAll((elements) => {
        const width = document.documentElement.clientWidth
        return elements
            .filter((el) => el.getClientRects().length)
            .map((el) => ({
                name: (el.getAttribute('aria-label') || el.textContent || '').trim(),
                rect: el.getBoundingClientRect(),
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
            }))
            .filter(
                (el) =>
                    el.rect.left < 0 || el.rect.right > width || el.scrollWidth > el.clientWidth + 1
            )
            .map((el) => el.name)
    })

for (const viewport of PHONES) {
    const size = `${viewport.width}x${viewport.height}`

    test.describe(`Phone layouts at ${size}`, () => {
        test.use({ viewport })

        test('Edit Columns modal fits the viewport', async ({ page }) => {
            await emptySearch(page)
            await page.goto('/search')
            await page.getByRole('tab', { name: 'Table', exact: true }).click()
            await page.getByRole('button', { name: 'menu' }).last().click()
            await page.getByRole('menuitem', { name: /edit columns/i }).click()

            const dialog = page.getByRole('dialog')
            await expect(dialog).toBeVisible()
            const box = await dialog.boundingBox()
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
            for (const name of ['close', 'Reset to Defaults', 'Cancel', 'Apply Changes']) {
                await expect(dialog.getByRole('button', { name, exact: true })).toBeInViewport({
                    ratio: 1,
                })
            }
        })

        test('record actions wrap and the view tabs scroll instead of clipping', async ({
            page,
        }) => {
            await page.route(/_search/, (route) =>
                route.fulfill({
                    json: {
                        hits: {
                            total: { value: 1 },
                            hits: [{ _id: record.gather.uri, _source: record }],
                        },
                    },
                })
            )
            await page.goto(`/record?uri=${encodeURIComponent(record.gather.uri)}`)

            const actions = page.getByLabel('record actions', { exact: true })
            await expect(actions).toBeVisible()
            expect(await clippedControls(actions.locator('button, a'))).toEqual([])

            const tabs = page.getByRole('tab')
            await expect(tabs.first()).toBeVisible()
            // Every label is laid out in full, and the last tab can be scrolled to and used.
            expect(
                await tabs.evaluateAll(
                    (els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length
                )
            ).toBe(0)
            const last = tabs.last()
            await last.scrollIntoViewIfNeeded()
            await expect(last).toBeInViewport({ ratio: 1 })
            await last.click()
            await expect(last).toHaveAttribute('aria-selected', 'true')
        })

        test('arrow keys scroll the focused record tab into view', async ({ page }) => {
            await page.route(/_search/, (route) =>
                route.fulfill({
                    json: {
                        hits: {
                            total: { value: 1 },
                            hits: [{ _id: record.gather.uri, _source: record }],
                        },
                    },
                })
            )
            await page.goto(`/record?uri=${encodeURIComponent(record.gather.uri)}`)

            const tabs = page.getByRole('tab')
            await expect(tabs.first()).toBeVisible()
            await tabs.first().focus()
            const count = await tabs.count()
            for (let i = 1; i < count; i++) {
                await page.keyboard.press('ArrowRight')
                await expect(tabs.nth(i)).toBeFocused()
                await expect(tabs.nth(i)).toBeInViewport({ ratio: 1 })
            }
            // Focus moved without selecting, and walking back shows the first tab again.
            await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
            for (let i = count - 2; i >= 0; i--) {
                await page.keyboard.press('ArrowLeft')
                await expect(tabs.nth(i)).toBeInViewport({ ratio: 1 })
            }
        })

        test('Archive Explorer file preview covers the columns and takes focus', async ({
            page,
        }) => {
            const root = 'atlas:pds4:mars_2020:perseverance:/'
            const bundle = {
                uri: root + 'fixture_bundle',
                name: 'fixture_bundle',
                fs_type: 'directory',
                pds_standard: 'pds4',
            }
            const file = {
                uri: bundle.uri + '/collection.xml',
                name: 'collection.xml',
                fs_type: 'file',
                size: 10044,
            }
            const hit = (archive) => ({ _source: { uri: archive.uri, archive } })
            await page.route('**/_mapping', (route) =>
                route.fulfill({ json: { atlas: { mappings: { properties: {} } } } })
            )
            await page.route(/_search/, (route) => {
                const body = route.request().postDataJSON()
                const aggs = body.aggs || {}
                const aggregations = Object.fromEntries(
                    Object.entries(aggs).map(([key, agg]) => [
                        key,
                        {
                            buckets: agg.terms.field.endsWith('mission')
                                ? [{ key: 'mars_2020', doc_count: 1 }]
                                : agg.terms.field.endsWith('bundle_id')
                                  ? [{ key: bundle.name, doc_count: 1 }]
                                  : [],
                        },
                    ])
                )
                const related = body.query?.bool?.must?.some(
                    (clause) => clause.exists?.field === 'gather.common'
                )
                const hits = related ? [] : [hit(Object.keys(aggs).length ? bundle : file)]
                return route.fulfill({
                    json: { aggregations, hits: { total: { value: hits.length }, hits } },
                })
            })
            await page.goto('/archive-explorer')
            await page.locator('li', { hasText: 'Mars 2020' }).first().click()
            await page.locator('li', { hasText: bundle.name }).first().click()
            await page.getByText(file.name, { exact: true }).first().click()

            await expect(
                page.getByRole('heading', { name: file.name, exact: true })
            ).toBeInViewport({ ratio: 1 })
            // The columns under the preview leave the tab order.
            const column = page.locator('li', { hasText: file.name }).first()
            expect(await column.evaluate((el) => !!el.closest('[inert]'))).toBe(true)
            await expect(page.getByText('Properties', { exact: true })).toBeInViewport()
            await expect(page.getByLabel('product actions', { exact: true })).toBeInViewport({
                ratio: 1,
            })
            // The column header under the preview has its own back button; the preview's is last.
            const back = page.getByRole('button', { name: 'back', exact: true }).last()
            await expect(back).toBeFocused()

            await back.click()
            await expect(page.getByRole('heading', { name: file.name, exact: true })).toHaveCount(0)
            await expect(page.getByText(file.name, { exact: true }).first()).toBeInViewport()
        })

        test('cart header scrolls away with the list and the download bar stays pinned', async ({
            page,
        }) => {
            await page.addInitScript(() => {
                localStorage.setItem(
                    'ATLAS_CART',
                    JSON.stringify(
                        Array.from({ length: 8 }, (_, i) => ({
                            type: 'file',
                            item: { uri: `/bundle/product-${i}.img` },
                        }))
                    )
                )
            })
            await page.goto('/cart')
            const rows = page.locator('#CartViewContent article')
            await expect(rows).toHaveCount(8)
            const selectAll = page.getByRole('checkbox', { name: 'Select all items' })
            const review = page.getByRole('button', { name: 'Review download options' })
            await expect(selectAll).toBeInViewport()

            await rows.last().scrollIntoViewIfNeeded()
            await expect(rows.last()).toBeInViewport({ ratio: 1 })
            await expect(selectAll).not.toBeInViewport()
            await expect(review).toBeInViewport({ ratio: 1 })
            // With the header scrolled away, at least one whole card fits above the download bar.
            const [card, bar] = [await rows.last().boundingBox(), await review.boundingBox()]
            expect(card.y + card.height).toBeLessThanOrEqual(bar.y)
        })

        test('filters sheet takes focus, hides the covered results, and closes on Escape', async ({
            page,
        }) => {
            await emptySearch(page)
            await page.goto('/search')
            const trigger = page.getByRole('button', { name: 'filters view' })
            await expect(trigger).toHaveAttribute('aria-expanded', 'false')
            await trigger.click()

            const sheet = page.getByRole('region', { name: 'Filters' })
            await expect(sheet).toBeVisible()
            await expect(trigger).toHaveAttribute('aria-expanded', 'true')
            await expect(sheet.getByRole('heading', { name: 'Filters', exact: true })).toBeFocused()
            // The results under the sheet leave the tab order and accessibility tree.
            const gridTab = page.locator('[role="tab"]', { hasText: 'Grid' })
            expect(await gridTab.evaluate((el) => !!el.closest('[inert]'))).toBe(true)

            await page.keyboard.press('Tab')
            expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true)

            await page.keyboard.press('Escape')
            await expect(sheet).toHaveCount(0)
            await expect(trigger).toBeFocused()
            expect(await gridTab.evaluate((el) => !!el.closest('[inert]'))).toBe(false)

            await trigger.click()
            await page.getByRole('button', { name: 'close filters' }).click()
            await expect(trigger).toBeFocused()

            // Safari does not focus a tapped button: focus still returns to the trigger.
            await trigger.evaluate((el) => {
                el.blur()
                el.click()
            })
            await expect(sheet).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(trigger).toBeFocused()
        })
    })
}
