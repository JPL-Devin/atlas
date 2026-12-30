import { test, expect } from '@playwright/test'
import { waitForAppReady } from '../../helpers/atlas-helpers.js'

const MISSION = 'gather.common.mission'
const START_TIME = 'gather.time.start_time'
const MAPPING_URL = 'https://pds-imaging.jpl.nasa.gov/api/search/atlas/_mapping'

const hitsResponse = () => ({
    took: 1,
    timed_out: false,
    _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
    hits: { total: { value: 0, relation: 'eq' }, max_score: null, hits: [] },
})

const routeSearch = async (page) => {
    await page.route(/_mapping/, async (route) => {
        const response = await route.fetch({ url: MAPPING_URL })
        await route.fulfill({
            response,
            headers: { ...response.headers(), 'access-control-allow-origin': '*' },
        })
    })
    const requests = []
    await page.route(/_search/, async (route) => {
        const body = route.request().postDataJSON() || {}
        requests.push(body)
        const aggKeys = Object.keys(body.aggs || {})
        const aggregations = {}
        aggKeys.forEach((key) => {
            if (key.endsWith('__missing')) {
                aggregations[key] = { doc_count: key.startsWith(MISSION) ? 42 : 7 }
            } else if (key === '_activeMissions' || key === '_geoGrid') {
                aggregations[key] = { buckets: [] }
            } else if (key === START_TIME) {
                aggregations[key] = {
                    buckets: [
                        { key: Date.UTC(2020, 0, 1), doc_count: 10 },
                        { key: Date.UTC(2024, 0, 1), doc_count: 10 },
                    ],
                }
            } else {
                aggregations[key] = {
                    buckets: [
                        { key: 'mars_2020', doc_count: 100 },
                        ...Array.from({ length: 80 }, (_, idx) => ({
                            key: `extra_value_${idx}`,
                            doc_count: 10,
                        })),
                    ],
                }
            }
        })
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ...hitsResponse(), aggregations }),
        })
    })
    return requests
}

test.describe('Search - basic filter Missing / null', () => {
    test('ListFilter shows Match null footer with count, composes with checked values, updates URL, and survives reload', async ({
        page,
    }) => {
        const requests = await routeSearch(page)

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.getByText('No Records Found')).toBeVisible({ timeout: 30_000 })

        await page.getByText('mission', { exact: true }).first().click()

        const missingSwitch = page.getByRole('checkbox', { name: 'Match null' })
        const missingFooter = page.locator('label').filter({ hasText: 'Match null' })
        await expect(missingSwitch).toBeVisible({ timeout: 15_000 })
        await expect(missingFooter).toContainText('(42)')

        // Verify Match null footer is sticky and visible inside the viewport even with 80+ list items
        const viewport = page.viewportSize()
        await expect
            .poll(async () => {
                const box = await missingFooter.boundingBox()
                return box ? box.y + box.height : Infinity
            })
            .toBeLessThanOrEqual(viewport.height)

        await missingSwitch.click()
        await expect(missingSwitch).toBeChecked()
        await expect(page).toHaveURL(/gather\.common\.mission=__missing/)
        await expect(page.getByText('Mission: Missing / null')).toBeVisible()

        // Compose with a regular checked value
        const marsRow = page.locator('li').filter({ hasText: 'Mars 2020' }).first()
        await marsRow.click()
        await expect(marsRow.getByRole('checkbox')).toBeChecked()
        await expect(page).toHaveURL(/gather\.common\.mission=.*__missing/)

        const composedRequest = requests.find(
            (r) =>
                r.size > 0 &&
                JSON.stringify(r.query).includes('"must_not":[{"exists":{"field":"gather.common.mission"}}]') &&
                JSON.stringify(r.query).includes('"match":{"gather.common.mission":"mars_2020"}')
        )
        expect(composedRequest).toBeTruthy()

        // Reload and verify state persists
        await page.reload({ waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.getByText('Mission: Missing / null')).toBeVisible({ timeout: 15_000 })
        await page.getByText('mission', { exact: true }).first().click()
        await expect(page.getByRole('checkbox', { name: 'Match null' })).toBeChecked()
    })

    test('DateRangeFilter supports Missing / null toggle, URL serialization, and reload preservation', async ({
        page,
    }) => {
        const requests = await routeSearch(page)

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.getByText('No Records Found')).toBeVisible({ timeout: 30_000 })

        await page.getByText('start time', { exact: true }).first().click()

        const missingCheckbox = page.getByRole('checkbox', { name: 'Only null' })
        await expect(missingCheckbox).toBeVisible({ timeout: 15_000 })
        await expect(page.getByText('(7)')).toBeVisible()

        await missingCheckbox.click()
        await expect(missingCheckbox).toBeChecked()
        await expect(page).toHaveURL(/gather\.time\.start_time=__missing/)
        await expect(page.getByText('Start_time: Missing / null')).toBeVisible()

        const missingQueryRequest = requests.find(
            (r) =>
                r.size > 0 &&
                JSON.stringify(r.query).includes('"must_not":[{"exists":{"field":"gather.time.start_time"}}]')
        )
        expect(missingQueryRequest).toBeTruthy()

        await page.reload({ waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.getByText('Start_time: Missing / null')).toBeVisible({ timeout: 15_000 })
        await page.getByText('start time', { exact: true }).first().click()
        await expect(page.getByRole('checkbox', { name: 'Only null' })).toBeChecked()
    })

    test('SliderRangeFilter Missing / null is mutually exclusive with numeric range and survives reload', async ({
        page,
    }) => {
        const requests = await routeSearch(page)

        await page.goto('/search?archive.size=__missing', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.getByText('Size: Missing / null')).toBeVisible({ timeout: 15_000 })

        await page.getByText('size', { exact: true }).first().click()
        const missingCheckbox = page.getByRole('checkbox', { name: 'Only null' })
        await expect(missingCheckbox).toBeChecked()

        // Submitting a numeric range clears Missing / null
        const fromInput = page.getByRole('spinbutton', { name: 'From' })
        const toInput = page.getByRole('spinbutton', { name: 'To' })
        await fromInput.fill('10')
        await toInput.fill('50')
        await page
            .getByRole('region')
            .filter({ has: fromInput })
            .getByRole('button', { name: 'Search', exact: true })
            .click()

        await expect(missingCheckbox).not.toBeChecked()
        await expect(page).toHaveURL(/archive\.size=10_to_50/)

        // Checking Missing / null clears the numeric range and emits must_not exists
        await missingCheckbox.click()
        await expect(missingCheckbox).toBeChecked()
        await expect(fromInput).toHaveValue('')
        await expect(toInput).toHaveValue('')
        await expect(page).toHaveURL(/archive\.size=__missing/)

        const missingReq = requests.find(
            (r) =>
                r.size > 0 &&
                JSON.stringify(r.query).includes('"must_not":[{"exists":{"field":"archive.size"}}]')
        )
        expect(missingReq).toBeTruthy()
    })
})
