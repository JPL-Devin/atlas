import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * Results panel view-mode tabs and inline controls.
 *
 * The ResultsPanel offers four rendering modes — Grid, List, Table
 * and Map — switched by a tab strip at the top of the panel, plus a
 * Split toggle that pairs the active view with the map. It also
 * exposes:
 *
 *   - three image-size buttons (small / medium / large)
 *   - a "rotate images" button
 *   - a "Sort" menu
 *
 * These controls all dispatch Redux state changes and a regression in
 * any of them would silently degrade the search UX. We don't assert on
 * the resulting content (which depends on API data) — we only assert
 * the click survives without a critical JS error and that the visual
 * `aria-selected` state moves to the new tab.
 */

const SHORT_RESULT_WAIT_MS = 20_000

test.describe('Results panel - view modes', () => {
    test('Grid view tab is selected by default', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const gridTab = page.getByRole('tab', { name: 'Grid', exact: true })
        await expect(gridTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await expect(gridTab).toHaveAttribute('aria-selected', 'true')
    })

    test('clicking the List tab marks List as selected and Grid as unselected', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const listTab = page.getByRole('tab', { name: 'List', exact: true })
        await expect(listTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })

        await listTab.click()
        await expect(listTab).toHaveAttribute('aria-selected', 'true')
        await expect(page.getByRole('tab', { name: 'Grid', exact: true })).toHaveAttribute(
            'aria-selected',
            'false',
        )

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('List view renders results instead of blanking the app', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        // Mocked hits so the List cards (where the crash was) always render.
        await page.route(/_search/, async (route) => {
            const body = JSON.parse(route.request().postData() || '{}')
            const hits = Array.from({ length: body.size ? 3 : 0 }, (_, i) => ({
                _index: 'atlas',
                _id: `record-${i}`,
                _score: null,
                _source: {
                    gather: {
                        common: { mission: 'artemis2', spacecraft: 'artemis2', kind: 'regular' },
                        pds_archive: { file_name: `list_view_${i}.tif`, pds_standard: 'pds4' },
                    },
                },
            }))
            await route.fulfill({
                json: {
                    took: 1,
                    timed_out: false,
                    _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
                    hits: { total: { value: 3, relation: 'eq' }, max_score: null, hits },
                    ...(body.size ? {} : { aggregations: {} }),
                },
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const listTab = page.getByRole('tab', { name: 'List', exact: true })
        await expect(listTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await listTab.click()

        await expect(page.locator('[result-id]').first()).toBeVisible({
            timeout: SHORT_RESULT_WAIT_MS,
        })
        await expect(listTab).toHaveAttribute('aria-selected', 'true')
        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
        expect(errors.filter((e) => /is not defined/.test(e))).toEqual([])
        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('clicking the Table tab marks Table as selected', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const tableTab = page.getByRole('tab', { name: 'Table', exact: true })
        await expect(tableTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await tableTab.click()
        await expect(tableTab).toHaveAttribute('aria-selected', 'true')

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('cycling through Grid -> List -> Table -> Map -> Grid leaves the page interactive', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        for (const name of ['List', 'Table', 'Map', 'Grid']) {
            const tab = page.getByRole('tab', { name, exact: true })
            await tab.waitFor({ state: 'visible', timeout: SHORT_RESULT_WAIT_MS })
            await tab.click()
            await expect(tab).toHaveAttribute('aria-selected', 'true')
        }

        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})

test.describe('Results panel - inline controls', () => {
    test('image-size buttons (small / medium / large) are present and clickable', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        for (const label of ['small image size', 'medium image size', 'large image size']) {
            const btn = page.getByRole('button', { name: label })
            await expect(btn).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
            await btn.click()
        }

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('rotate images button is reachable and survives a click', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const rotate = page.getByRole('button', { name: 'rotate images' })
        await expect(rotate).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await rotate.click()

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('"Add All to Cart" button is reachable but is NOT clicked (would queue bulk download)', async ({
        page,
    }) => {
        // Deliberately *only* assert visibility. Clicking this button
        // would stage every result in the cart, which is exactly the
        // class of action we were asked to keep out of the test suite.
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const addAll = page.getByRole('button', { name: 'add all query results to cart' })
        await expect(addAll).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
    })
})

test.describe('Results panel - Table view navigation', () => {
    // Table row children: [toolbar, thumbnail, first label column (file name), ...]
    const FIRST_LABEL_CELL = 2

    test('Table view selection survives a /record round trip', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const tableTab = page.getByRole('tab', { name: 'Table', exact: true })
        await expect(tableTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await tableTab.click()
        await expect(tableTab).toHaveAttribute('aria-selected', 'true')

        const firstRow = page.locator('.TableViewRowItem').first()
        try {
            await firstRow.waitFor({ state: 'visible', timeout: SHORT_RESULT_WAIT_MS })
        } catch {
            test.skip(true, 'Upstream Atlas API not returning results in this environment')
        }

        await firstRow.locator(':scope > div').nth(FIRST_LABEL_CELL).click()
        await page.waitForURL(/\/record\?uri=/, { timeout: SHORT_RESULT_WAIT_MS })
        await waitForAppReady(page)

        await page.goBack()
        await page.waitForURL(/\/search/, { timeout: SHORT_RESULT_WAIT_MS })
        await waitForAppReady(page)

        await expect(page.getByRole('tab', { name: 'Table', exact: true })).toHaveAttribute(
            'aria-selected',
            'true',
            { timeout: SHORT_RESULT_WAIT_MS },
        )
        await expect(page.locator('.TableViewRowItem').first()).toBeVisible({
            timeout: SHORT_RESULT_WAIT_MS,
        })

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('clicking the Table view toolbar selection checkbox does not navigate to /record', async ({
        page,
    }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const tableTab = page.getByRole('tab', { name: 'Table', exact: true })
        await expect(tableTab).toBeVisible({ timeout: SHORT_RESULT_WAIT_MS })
        await tableTab.click()

        const firstRow = page.locator('.TableViewRowItem').first()
        try {
            await firstRow.waitFor({ state: 'visible', timeout: SHORT_RESULT_WAIT_MS })
        } catch {
            test.skip(true, 'Upstream Atlas API not returning results in this environment')
        }

        const checkbox = firstRow.getByRole('checkbox')
        await expect(checkbox).not.toBeChecked()
        await checkbox.click()
        await expect(checkbox).toBeChecked()
        expect(page.url()).toMatch(/\/search/)

        await checkbox.click()
        await expect(checkbox).not.toBeChecked()
        expect(page.url()).toMatch(/\/search/)
    })
})
