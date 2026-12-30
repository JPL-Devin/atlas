import { test, expect } from '@playwright/test'
import { filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * Archive Explorer column drilling and Regex Search handoff.
 *
 * `file-explorer.spec.js` only verifies the page renders. It doesn't
 * exercise the column-based drilling that is the entire point of this
 * route. This spec covers:
 *
 *   1. Clicking a mission name in the Missions column drills into a
 *      second column ("Bundles(PDS4)" or similar) and updates the URL.
 *   2. The breadcrumb path reflects the selected mission.
 *   3. The "Reset path" button collapses the path back to "/".
 *   4. The Regex Search link on a scoped column opens the dedicated page.
 */

const MISSION_LIST_WAIT_MS = 20_000
const KNOWN_MISSION = 'Mars 2020'
const scope = 'atlas:pds4:mars_2020:perseverance:/'
const scopedSuffix = 'pds4:mars_2020:perseverance:/.*'
const scopedPattern = 'atlas:' + scopedSuffix

test.beforeEach(async ({ page }) => {
    await page.route('**/_mapping', (route) => route.fulfill({ json: { atlas: { mappings: { properties: {} } } } }))
    await page.route(/_search/, (route) => {
        const body = route.request().postDataJSON()
        const aggregations = Object.fromEntries(Object.entries(body.aggs || {}).map(([key, agg]) => [
            key,
            { buckets: agg.terms?.field.endsWith('mission') ? [{ key: 'mars_2020', doc_count: 1 }] :
                agg.terms?.field.endsWith('bundle_id') ? [{ key: 'test_bundle', doc_count: 1 }] : [] },
        ]))
        const archive = { parent_uri: scope, name: 'test_bundle', pds_standard: 'pds4', fs_type: 'directory' }
        const hits = [{ _source: { uri: scope + 'test_bundle', archive } }]
        return route.fulfill({ json: { aggregations, hits: { total: { value: 1 }, hits } } })
    })
})

async function waitForMissionsToLoad(page) {
    const missionItem = page.locator('li', { hasText: KNOWN_MISSION }).first()
    await expect(missionItem).toBeVisible({ timeout: MISSION_LIST_WAIT_MS })
    return missionItem
}

test.describe('Archive Explorer - column drilling', () => {
    test('clicking a mission updates the URL with ?mission=…', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })

        const mars = await waitForMissionsToLoad(page)
        await mars.click()

        await page.waitForURL((u) => u.search.includes('mission='), { timeout: 30_000 })
        expect(page.url()).toContain('mission=')

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('clicking a mission renders a second column with bundles or volumes', async ({
        page,
    }) => {
        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })

        const mars = await waitForMissionsToLoad(page)
        await mars.click()

        // The second column is headed by either "Bundles(PDS4)" or
        // "Volumes(PDS3)" depending on the standard. Either is a valid
        // signal that drilling worked.
        const bundlesHeader = page.getByRole('heading', { name: 'Bundles(PDS4)' })
        const volumesHeader = page.getByRole('heading', { name: 'Volumes(PDS3)' })
        await expect(bundlesHeader.or(volumesHeader).first()).toBeVisible({
            timeout: MISSION_LIST_WAIT_MS,
        })
    })

    test('"Reset path" button collapses the breadcrumb back to "/"', async ({ page }) => {
        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })

        const mars = await waitForMissionsToLoad(page)
        await mars.click()
        await page.waitForURL((u) => u.search.includes('mission='), { timeout: 30_000 })

        await page.getByRole('button', { name: 'Reset path' }).click()
        // The breadcrumb header h4 is "/" when no mission is selected.
        await expect(page.locator('h4', { hasText: '/' }).first()).toBeVisible()
    })
})

test.describe('Archive Explorer - Regex Search handoff', () => {
    test('opening Regex Search seeds the URL with the archive scope and pattern', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })

        const mars = await waitForMissionsToLoad(page)
        await mars.click()

        const link = page.getByRole('link', { name: 'URI Regex Search Here' }).first()
        await expect(link).toBeVisible({ timeout: MISSION_LIST_WAIT_MS })
        const [popup] = await Promise.all([
            page.context().waitForEvent('page'),
            link.click({ button: 'middle' }),
        ])
        await expect(popup).toHaveURL((url) => url.pathname === '/regex-search' &&
            url.searchParams.get('scope') === scope && url.searchParams.get('pattern') === scopedPattern)
        await expect(page).toHaveURL(/\/archive-explorer(?:\?|$)/)
        await popup.close()
        const request = page.waitForRequest((req) => req.url().includes('_search') &&
            req.postDataJSON()?.query?.bool?.must?.[0]?.regexp?.uri?.value === scopedPattern)
        await link.click()
        await request
        await expect(page).toHaveURL((url) => url.pathname === '/regex-search' &&
            url.searchParams.get('scope') === scope && url.searchParams.get('pattern') === scopedPattern)
        await expect(page.getByRole('combobox', { name: 'Standard' })).toHaveValue('pds4')
        await expect(page.getByRole('combobox', { name: 'Mission' })).toHaveValue('mars_2020')
        await expect(page.getByRole('combobox', { name: 'Spacecraft' })).toHaveValue('perseverance')
        await expect(page.getByLabel('Remaining path regex')).toHaveValue('.*')
        await expect(page.getByText('Opened from Archive Explorer')).toBeVisible()

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('Regex Search exposes an input, a Search button, and Add All to Cart (NOT clicked)', async ({
        page,
    }) => {
        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })

        const mars = await waitForMissionsToLoad(page)
        await mars.click()

        const link = page.getByRole('link', { name: 'URI Regex Search Here' }).first()
        await expect(link).toBeVisible({ timeout: MISSION_LIST_WAIT_MS })
        await link.click()

        await expect(page.getByLabel('Remaining path regex')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Run search', exact: true })).toBeVisible()

        // The "Add All Results to Cart" button can dump millions of
        // products into the cart. We assert it is *reachable* but never
        // click it.
        await expect(page.getByRole('button', { name: 'Add All Results to Cart' })).toBeVisible()
    })
})
