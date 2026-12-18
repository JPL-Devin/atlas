import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

const TOTAL_RESULTS = 103
const PAGE_SIZE = 100

const makeHit = (i) => {
    const uri = `atlas:pds4:m20:navcam:/img_${String(i).padStart(4, '0')}.IMG`
    const fileName = `img_${String(i).padStart(4, '0')}.IMG`
    return {
        _id: `hit-${i}`,
        _source: {
            uri,
            gather: {
                pds_archive: {
                    uri,
                    file_name: fileName,
                    file_extension: 'IMG',
                },
                common: {
                    mission: 'mars2020',
                    spacecraft: 'perseverance',
                    instrument: 'navcam',
                    target: 'mars',
                },
            },
            related: {},
        },
    }
}

const ALL_HITS = Array.from({ length: TOTAL_RESULTS }, (_, i) => makeHit(i))

async function mockSearchApi(page, requestedPages = []) {
    await page.route(/_search/, async (route) => {
        const postData = route.request().postData() || '{}'
        let body = {}
        try {
            body = JSON.parse(postData)
        } catch {
            body = {}
        }

        // Single-record lookup by uri (searchRecordByURI / versions)
        const queryStr = JSON.stringify(body.query || {})
        const uriMatch = queryStr.match(/atlas:pds4:m20:navcam:\/img_\d+\.IMG/)
        if (uriMatch) {
            const hit = ALL_HITS.find((h) => h._source.uri === uriMatch[0])
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    hits: {
                        total: { value: hit ? 1 : 0 },
                        hits: hit ? [hit] : [],
                    },
                }),
            })
            return
        }

        // Paged search query
        const from = Number.isFinite(body.from) ? body.from : 0
        const size = Number.isFinite(body.size) ? body.size : PAGE_SIZE
        if (size > 0) {
            requestedPages.push({ from, size })
        }
        const slice = size > 0 ? ALL_HITS.slice(from, from + size) : []
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                hits: {
                    total: { value: TOTAL_RESULTS },
                    hits: slice,
                },
                aggregations: {},
            }),
        })
    })
}

test.describe('/record - Variant C result navigation', () => {
    test('steps with Prev/Next buttons and ArrowLeft/ArrowRight, and highlights last-viewed on return to Search', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        await mockSearchApi(page)

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const firstCard = page.locator('[result-id="0"]')
        await expect(firstCard).toBeVisible({ timeout: 20_000 })
        await firstCard.click()
        await page.waitForURL(/\/record\?uri=.*img_0000\.IMG/, { timeout: 20_000 })

        const prevBtn = page.getByRole('button', { name: 'previous result' })
        const backBtn = page.getByRole('button', { name: 'back to results' })
        const nextBtn = page.getByRole('button', { name: 'next result' })

        await expect(prevBtn).toBeDisabled()
        await expect(backBtn).toBeVisible()
        await expect(nextBtn).toBeEnabled()
        await expect(page.getByTestId('result-nav-counter')).toContainText('1 / 103')

        // Click Next -> img_0001
        await nextBtn.click()
        await page.waitForURL(/img_0001\.IMG/, { timeout: 10_000 })
        await expect(prevBtn).toBeEnabled()
        await expect(page.getByTestId('result-nav-counter')).toContainText('2 / 103')

        // ArrowRight -> img_0002
        await page.keyboard.press('ArrowRight')
        await page.waitForURL(/img_0002\.IMG/, { timeout: 10_000 })
        await expect(page.getByTestId('result-nav-counter')).toContainText('3 / 103')

        // ArrowLeft -> img_0001
        await page.keyboard.press('ArrowLeft')
        await page.waitForURL(/img_0001\.IMG/, { timeout: 10_000 })
        await expect(page.getByTestId('result-nav-counter')).toContainText('2 / 103')

        // Back to results -> /search with img_0001 highlighted
        await backBtn.click()
        await page.waitForURL(/\/search/, { timeout: 10_000 })

        const highlighted = page.locator('[data-last-viewed="true"]')
        await expect(highlighted).toHaveCount(1, { timeout: 10_000 })
        await expect(highlighted).toHaveAttribute('result-id', '1')

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('fetches next search page when stepping past the last loaded result', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        const requestedPages = []
        await mockSearchApi(page, requestedPages)

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // Switch to Table view so scrolling to index 99 is fast and deterministic.
        await page.getByRole('tab', { name: 'Table', exact: true }).click()
        await expect(page.locator('.TableViewRowItem').first()).toBeVisible({ timeout: 20_000 })

        // Scroll the virtualized table list to the bottom so row 99 renders.
        const grid = page.locator('.ReactVirtualized__Grid').first()
        await grid.evaluate((el) => {
            el.scrollTop = el.scrollHeight
        })
        const row99 = page.locator('.TableViewRowItem[result-id="99"]')
        await expect(row99).toBeVisible({ timeout: 10_000 })
        await row99.click()
        await page.waitForURL(/img_0099\.IMG/, { timeout: 20_000 })

        const nextBtn = page.getByRole('button', { name: 'next result' })
        await expect(nextBtn).toBeEnabled()

        // Step across the page boundary (99 -> 100) — must kick off page 1 (from: 100).
        await nextBtn.click()
        await page.waitForURL(/img_0100\.IMG/, { timeout: 15_000 })
        expect(requestedPages.some((p) => p.from === 100)).toBe(true)

        // Step back to 99 and return to Table view -> row 99 stays highlighted.
        await page.keyboard.press('ArrowLeft')
        await page.waitForURL(/img_0099\.IMG/, { timeout: 10_000 })

        await page.getByRole('button', { name: 'back to results' }).click()
        await page.waitForURL(/\/search/, { timeout: 10_000 })
        await expect(page.locator('[data-last-viewed="true"]')).toHaveAttribute('result-id', '99', {
            timeout: 10_000,
        })

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('disables prev/next and shows Back to Cart when opened from Cart', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        await mockSearchApi(page)

        await page.addInitScript((uri) => {
            localStorage.setItem(
                'ATLAS_CART',
                JSON.stringify([
                    {
                        type: 'image',
                        checked: true,
                        item: {
                            uri,
                            file_name: 'img_0000.IMG',
                            name: 'img_0000.IMG',
                            size: 1024,
                        },
                    },
                ])
            )
        }, ALL_HITS[0]._source.uri)

        await page.goto('/cart', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const openRecord = page.locator('a[href*="/record?uri="]').first()
        await expect(openRecord).toBeVisible({ timeout: 10_000 })
        await openRecord.click()
        await page.waitForURL(/\/record\?uri=.*img_0000\.IMG/, { timeout: 20_000 })

        await expect(page.getByRole('button', { name: 'previous result' })).toBeDisabled()
        await expect(page.getByRole('button', { name: 'next result' })).toBeDisabled()
        const backToCart = page.getByRole('button', { name: 'back to cart' })
        await expect(backToCart).toBeVisible()
        await expect(backToCart).toHaveText('Back to Cart')

        await backToCart.click()
        await page.waitForURL(/\/cart/, { timeout: 10_000 })

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('disables prev/next and shows Back to Archive Explorer when opened from Archive Explorer', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        await mockSearchApi(page)

        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // Simulate SPA navigation from Archive Explorer (as Preview.js does via recordClickHandlers).
        await page.evaluate((uri) => {
            window.history.pushState(
                { idx: 1, usr: { recordSource: 'archive-explorer' } },
                '',
                `/record?uri=${uri}&back=page`
            )
            window.dispatchEvent(new PopStateEvent('popstate'))
        }, ALL_HITS[0]._source.uri)

        await page.waitForURL(/\/record\?uri=.*back=page/, { timeout: 10_000 })
        await expect(page.getByRole('button', { name: 'previous result' })).toBeDisabled()
        await expect(page.getByRole('button', { name: 'next result' })).toBeDisabled()
        const backToArchive = page.getByRole('button', { name: 'back to archive explorer' })
        await expect(backToArchive).toBeVisible()
        await expect(backToArchive).toHaveText('Back to Archive Explorer')

        await backToArchive.click()
        await page.waitForURL(/\/archive-explorer/, { timeout: 10_000 })

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('disables prev/next and omits back link for a direct record URL', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        await mockSearchApi(page)

        await page.goto(`/record?uri=${ALL_HITS[0]._source.uri}`, {
            waitUntil: 'domcontentloaded',
        })
        await waitForAppReady(page)

        await expect(page.getByRole('button', { name: 'previous result' })).toBeDisabled()
        await expect(page.getByRole('button', { name: 'next result' })).toBeDisabled()
        await expect(page.getByRole('button', { name: /back to/i })).toHaveCount(0)

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})
