import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * Deeper /record page coverage:
 *
 *   1. Tab switching (Overview <-> Product Label)
 *   2. OpenSeadragon viewer controls (home / fullscreen / rotate / zoom)
 *   3. The title-row back button navigates from /record to /search,
 *      including a `back=page` link opened in a fresh tab
 *   4. "copy link to record page" button is reachable
 *
 * The record page is opened by clicking a result on /search. We rely
 * on the same pattern as `tests/e2e/integration/search-to-cart.spec.js`
 * — wait for the first `[result-id]` card, click it, wait for
 * `/record?uri=…`. If no result renders within the budget, the test
 * gracefully self-skips so the suite is safe in network-restricted CI.
 */

const SHORT_RESULT_WAIT_MS = 20_000

async function openFirstRecordFromSearch(page) {
    await page.goto('/search', { waitUntil: 'domcontentloaded' })
    await waitForAppReady(page)

    const firstCard = page.locator('[result-id]').first()
    try {
        await firstCard.waitFor({ state: 'visible', timeout: SHORT_RESULT_WAIT_MS })
    } catch {
        test.skip(true, 'No search results rendered — Atlas API likely unreachable.')
    }
    await firstCard.click()
    await page.waitForURL((u) => u.pathname.includes('/record'), { timeout: 30_000 })
}

test.describe('/record - tab switching', () => {
    test('Overview tab is selected by default and Product Label is unselected', async ({
        page,
    }) => {
        await openFirstRecordFromSearch(page)

        const overviewTab = page.getByRole('tab', { name: 'Overview', exact: true })
        const productLabelTab = page.getByRole('tab', { name: 'Product Label', exact: true })

        await expect(overviewTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await expect(overviewTab).toHaveAttribute('aria-selected', 'true')
        await expect(productLabelTab).toHaveAttribute('aria-selected', 'false')
    })

    test('clicking Product Label flips selection from Overview to Product Label', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await openFirstRecordFromSearch(page)

        const overviewTab = page.getByRole('tab', { name: 'Overview', exact: true })
        const productLabelTab = page.getByRole('tab', { name: 'Product Label', exact: true })

        await productLabelTab.click()
        await expect(productLabelTab).toHaveAttribute('aria-selected', 'true')
        await expect(overviewTab).toHaveAttribute('aria-selected', 'false')

        // And back, verifying tab state is bidirectional.
        await overviewTab.click()
        await expect(overviewTab).toHaveAttribute('aria-selected', 'true')

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('clicking Record Metadata displays non-label fields and supports search filtering', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        const recordUri =
            'atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_stereo/data/sol/01357/ids/rdr/zcam/ZRF_1357.IMG'
        await page.route(/_search/, (route) =>
            route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    hits: {
                        total: { value: 1 },
                        hits: [
                            {
                                _source: {
                                    uri: recordUri,
                                    pds_standard: 'pds4',
                                    release_id: 12,
                                    archive: {
                                        size: 7969728,
                                        md5: '817744140b240bfa86a8000ea51307a8',
                                    },
                                    gather: {
                                        common: {
                                            mission: 'mars_2020',
                                            instrument: ['MCZ_RIGHT', 'MCAMZ_BOTH'],
                                        },
                                        pds_archive: {
                                            pds_standard: 'pds4',
                                            file_name: 'ZRF_1357.IMG',
                                            related: {
                                                label: {
                                                    uri: 'atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_stereo/data/sol/01357/ids/rdr/zcam/ZRF_1357.xml',
                                                },
                                            },
                                        },
                                        machine_learning: {
                                            classification: {
                                                classifications: [
                                                    { class: 'crater', confidence: 0.936 },
                                                ],
                                            },
                                        },
                                    },
                                    pds4_label: {
                                        lidvid: 'urn:nasa:pds:secret_pds4_only::1.0',
                                    },
                                    pds3_label: {
                                        PRODUCT_ID: 'SECRET_PDS3_ONLY',
                                    },
                                },
                            },
                        ],
                    },
                }),
            })
        )

        await page.goto(`/record?uri=${encodeURIComponent(recordUri)}`, {
            waitUntil: 'domcontentloaded',
        })
        await waitForAppReady(page)

        const recordMetadataTab = page.getByRole('tab', { name: 'Record Metadata', exact: true })
        await expect(recordMetadataTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await expect(recordMetadataTab).toHaveAttribute('aria-selected', 'false')

        await recordMetadataTab.click()
        await expect(recordMetadataTab).toHaveAttribute('aria-selected', 'true')
        await expect(page.getByRole('link', { name: 'view raw label button' })).toBeVisible()

        const searchInput = page.getByPlaceholder('Search in Record Metadata')
        await expect(searchInput).toBeVisible()
        await expect(page.getByText('mars_2020', { exact: true })).toBeVisible()
        await expect(page.getByText('MCZ_RIGHT, MCAMZ_BOTH', { exact: true })).toBeVisible()
        await expect(page.getByText('crater', { exact: true })).toBeVisible()
        await expect(page.getByText('817744140b240bfa86a8000ea51307a8', { exact: true })).toBeVisible()

        // Label branches must not appear in Record Metadata.
        await expect(page.getByText('pds4_label', { exact: true })).toHaveCount(0)
        await expect(page.getByText('pds3_label', { exact: true })).toHaveCount(0)
        await expect(page.getByText('secret_pds4_only')).toHaveCount(0)
        await expect(page.getByText('SECRET_PDS3_ONLY')).toHaveCount(0)

        // Collapsing a branch hides its children; searching re-expands matching branches
        // and omits non-matching rows from the tree DOM so keyboard navigation skips them.
        await page.getByText('archive', { exact: true }).click()
        await expect(page.getByText('817744140b240bfa86a8000ea51307a8', { exact: true })).toBeHidden()

        await searchInput.fill('817744140b240bfa86a8000ea51307a8')
        await expect(page.getByText('817744140b240bfa86a8000ea51307a8', { exact: true })).toBeVisible()
        await expect(page.getByText('mars_2020', { exact: true })).toHaveCount(0)

        await page.getByRole('button', { name: 'clear search' }).click()
        await expect(page.getByText('mars_2020', { exact: true })).toBeVisible()

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})

test.describe('/record - OpenSeadragon viewer controls', () => {
    const VIEWER_CONTROLS = [
        'image view home',
        'image view rotate counter clockwise',
        'image view rotate clockwise',
        'image view zoom in',
        'image view zoom out',
    ]

    for (const label of VIEWER_CONTROLS) {
        test(`viewer control "${label}" is reachable and survives a click`, async ({ page }) => {
            const errors = []
            page.on('pageerror', (e) => errors.push(e.message))

            await openFirstRecordFromSearch(page)

            const btn = page.getByRole('button', { name: label })
            await expect(btn).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
            await btn.click()

            expect(filterCriticalJsErrors(errors)).toEqual([])
        })
    }

    test('image view fullscreen button is reachable (NOT clicked to avoid Playwright fullscreen flakiness)', async ({
        page,
    }) => {
        await openFirstRecordFromSearch(page)
        await expect(page.getByRole('button', { name: 'image view fullscreen' })).toBeVisible({
            timeout: SHORT_RESULT_WAIT_MS,
        })
    })
})

test.describe('/record - secondary controls', () => {
    test('back button is visible and navigates from /record to /search', async ({ page }) => {
        await openFirstRecordFromSearch(page)

        // Opened from /search (no `back=page`), so this is the
        // 'return to search' variant; match either label to be safe.
        const back = page
            .getByRole('button', { name: 'return to search' })
            .or(page.getByRole('button', { name: 'go back a page' }))
        await expect(back.first()).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await back.first().click()
        await page.waitForURL((u) => u.pathname.includes('/search'), { timeout: 30_000 })
        expect(page.url()).toContain('/search')
    })

    test('a `back=page` link opened in a fresh tab falls back to /search', async ({
        page,
        context,
    }) => {
        await openFirstRecordFromSearch(page)
        const sharedUrl = `${page.url()}&back=page`

        // A new tab has no earlier Atlas page to go back to.
        const fresh = await context.newPage()
        await fresh.goto(sharedUrl, { waitUntil: 'domcontentloaded' })
        await waitForAppReady(fresh)

        const back = fresh.getByRole('button', { name: 'return to search' })
        await expect(back).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await expect(fresh.getByRole('button', { name: 'go back a page' })).toHaveCount(0)
        await back.click()
        await fresh.waitForURL((u) => u.pathname.includes('/search'), { timeout: 30_000 })
        expect(fresh.url()).toContain('/search')
    })

    test('"copy link to record page" button is reachable', async ({ page }) => {
        // Don't actually assert clipboard contents — that requires
        // additional Chrome permissions that vary by environment. We
        // verify the affordance exists.
        await openFirstRecordFromSearch(page)
        await expect(page.getByRole('button', { name: 'copy link to record page' })).toBeVisible()
    })

    test('Download dropdown trigger is visible but is NOT clicked', async ({ page }) => {
        // Same safety rule as elsewhere — the Download button on /record
        // can fetch the underlying product file, which may be very
        // large. Confirm it renders, never click it.
        await openFirstRecordFromSearch(page)
        await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeVisible()
    })
})
