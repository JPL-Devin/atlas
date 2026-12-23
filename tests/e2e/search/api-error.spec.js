import { test, expect } from '@playwright/test'
import { waitForAppReady } from '../../helpers/atlas-helpers.js'

/**
 * Search proxy error / network failure handling.
 *
 * Atlas (the SPA) talks to a separate search proxy service via the
 * `REACT_APP_DOMAIN` env var. The proxy chains through API Gateway →
 * Lambda → OpenSearch and is the only data path used by both
 * `/search` and `/archive-explorer` (different filters, same
 * endpoint at `/_search`). Any link in that chain — proxy, Lambda
 * cold-start, OpenSearch — can fail independently of Atlas itself.
 *
 * The suite filters "Failed to fetch" / "Cannot read properties of
 * undefined" downstream crashes by default (see
 * `filterCriticalJsErrors` in `atlas-helpers.js`). What we actually
 * want to verify here is that:
 *
 *   1. Forcing the search proxy to return 5xx does not white-screen
 *      the SPA shell. The Toolbar / Topbar must remain interactive.
 *   2. The user can still navigate to other routes (/cart,
 *      /archive-explorer) even while /search's data path is failing.
 *
 * We deliberately *don't* assert against `filterCriticalJsErrors`
 * here — that helper is built around exactly the network/Redux noise
 * we are intentionally generating.
 */

test.describe('Search - API error handling', () => {
    test('forcing the search proxy to 500 does not white-screen the SPA shell', async ({
        page,
    }) => {
        await page.route(/_search/, async (route) => {
            await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: 'forced 500 for test', status: 500 }),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // Topbar and Toolbar must still be reachable even though the
        // search API is failing.
        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
        await expect(page.getByRole('link', { name: /go to cart/i })).toBeVisible()

        // Body has rendered content (no white screen).
        const bodyHasContent = await page.evaluate(
            () => document.body && document.body.innerHTML.length > 100,
        )
        expect(bodyHasContent).toBeTruthy()
    })

    test('user can still navigate to /cart while the search proxy is failing', async ({
        page,
    }) => {
        await page.route(/_search/, async (route) => {
            await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: 'forced 500 for test', status: 500 }),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // The Topbar cart button is the most reliable click-nav target.
        await page.getByRole('link', { name: /go to cart/i }).click()
        await page.waitForURL((u) => u.pathname.includes('/cart'), { timeout: 30_000 })
        expect(page.url()).toContain('/cart')

        // /cart route renders normally — its own UI does not depend on
        // the broken _search endpoint.
        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
    })

    test('forcing the search proxy to a network error does not crash the SPA shell', async ({
        page,
    }) => {
        // Simulate a hard network failure (DNS / connection reset).
        await page.route(/_search/, async (route) => {
            await route.abort('failed')
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
        await expect(page.getByRole('link', { name: /go to cart/i })).toBeVisible()
    })

    test('forcing the search proxy to 500 does not white-screen /archive-explorer', async ({
        page,
    }) => {
        // /archive-explorer hits the same `/api/search/atlas/_search`
        // endpoint as /search (with different filters), so this also
        // exercises the FileExplorer's resilience to the search proxy
        // being unhealthy.
        await page.route(/_search/, async (route) => {
            await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: 'forced 500 for test', status: 500 }),
            })
        })

        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
        const bodyHasContent = await page.evaluate(
            () => document.body && document.body.innerHTML.length > 100,
        )
        expect(bodyHasContent).toBeTruthy()
    })

    test('HTTP 200 OpenSearch regex error renders friendly message and collapsible technical details', async ({
        page,
    }) => {
        await page.route(/_search/, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    error: {
                        root_cause: [
                            {
                                type: 'query_shard_exception',
                                reason: "failed to create query: expected ']' at position 9",
                            },
                        ],
                        type: 'search_phase_execution_exception',
                        reason: 'all shards failed',
                    },
                    status: 400,
                }),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        await expect(
            page.getByText('Invalid search pattern — check brackets or switch off Regex mode.')
        ).toBeVisible({ timeout: 30_000 })

        // Technical details are collapsed by default
        await expect(page.getByText("expected ']' at position 9")).toHaveCount(0)

        const toggle = page.getByRole('button', { name: 'Technical details' })
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await toggle.click()

        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByText(/Status: 400/)).toBeVisible()
        await expect(page.getByText(/expected '\]' at position 9/)).toBeVisible()

        await toggle.click()
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await expect(page.getByText("expected ']' at position 9")).toHaveCount(0)
    })

    test('HTTP 504 timeout shows actionable timeout message in ResultsStatus', async ({ page }) => {
        await page.route(/_search/, async (route) => {
            await route.fulfill({
                status: 504,
                contentType: 'application/json',
                body: JSON.stringify({ message: 'Endpoint request timed out' }),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        await expect(
            page.getByText(
                'Search timed out — try narrowing your filters (e.g. Mission, Instrument, or Start Time) and retry.'
            )
        ).toBeVisible({ timeout: 30_000 })
    })

    test('filter agg OpenSearch error shows friendly message and collapsible details in FacetsStatus', async ({
        page,
    }) => {
        await page.route(/_mapping/, async (route) => {
            const response = await route.fetch({
                url: 'https://pds-imaging.jpl.nasa.gov/api/search/atlas/_mapping',
            })
            await route.fulfill({
                response,
                headers: { ...response.headers(), 'access-control-allow-origin': '*' },
            })
        })
        await page.route(/_search/, async (route) => {
            const body = JSON.parse(route.request().postData() || '{}')
            const aggKeys = Object.keys(body.aggs || {})
            if (aggKeys.includes('gather.common.mission')) {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        error: {
                            root_cause: [
                                {
                                    type: 'too_many_clauses',
                                    reason: 'maxClauseCount is set to 1024',
                                },
                            ],
                            type: 'search_phase_execution_exception',
                            reason: 'all shards failed',
                        },
                        status: 400,
                    }),
                })
                return
            }
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    timed_out: false,
                    _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
                    hits: { total: { value: 0 }, hits: [] },
                    aggregations: {},
                }),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.getByText('No Records Found')).toBeVisible({ timeout: 30_000 })

        await page.getByText('mission', { exact: true }).first().click()

        await expect(
            page.getByText(
                'Search pattern is too broad or complex — try a more specific pattern or narrow your filters.'
            )
        ).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
        await expect(page.getByText(/maxClauseCount/)).toHaveCount(0)

        const toggle = page.getByRole('button', { name: 'Technical details' })
        await toggle.click()
        await expect(page.getByText(/too_many_clauses/)).toBeVisible()
    })

    test('new search returning identical error diagnostics resets Technical details to collapsed', async ({
        page,
    }) => {
        await page.route(/_mapping/, async (route) => {
            const response = await route.fetch({
                url: 'https://pds-imaging.jpl.nasa.gov/api/search/atlas/_mapping',
            })
            await route.fulfill({
                response,
                headers: { ...response.headers(), 'access-control-allow-origin': '*' },
            })
        })
        let searchCount = 0
        await page.route(/_search/, async (route) => {
            searchCount += 1
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    error: {
                        root_cause: [
                            {
                                type: 'too_many_clauses',
                                reason: 'maxClauseCount is set to 1024',
                            },
                        ],
                        type: 'search_phase_execution_exception',
                        reason: 'all shards failed',
                    },
                    status: 400,
                }),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const toggle = page.getByRole('button', { name: 'Technical details' })
        await expect(toggle).toBeVisible({ timeout: 30_000 })
        await toggle.click()
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByText(/maxClauseCount is set to 1024/)).toBeVisible()

        const prevCount = searchCount
        const textInput = page.getByPlaceholder(/search/i).first()
        await textInput.fill('atlas-qa-repeat')
        await textInput.press('Enter')

        await expect.poll(() => searchCount).toBeGreaterThan(prevCount)
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await expect(page.getByText(/maxClauseCount is set to 1024/)).toHaveCount(0)
    })

})
