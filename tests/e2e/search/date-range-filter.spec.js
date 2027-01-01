import { test, expect } from '@playwright/test'
import { waitForAppReady } from '../../helpers/atlas-helpers.js'

const START_TIME = 'gather.time.start_time'
const MAPPING_URL = 'https://pds-imaging.jpl.nasa.gov/api/search/atlas/_mapping'

const ALL_BOUNDS = {
    min: Date.parse('2021-02-18T20:55:00.000Z'),
    max: Date.parse('2026-04-10T18:30:00.000Z'),
}

const FILTERED_BOUNDS = {
    min: Date.parse('2026-04-02T01:15:00.000Z'),
    max: Date.parse('2026-04-02T22:45:00.000Z'),
}

const hitsResponse = () => ({
    took: 1,
    timed_out: false,
    _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
    hits: { total: { value: 0, relation: 'eq' }, max_score: null, hits: [] },
})

const hasMissionFilter = (body, value) =>
    JSON.stringify(body.query || {}).includes(`"${value}"`)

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
        const body = JSON.parse(route.request().postData() || '{}')
        requests.push(body)
        const aggKeys = Object.keys(body.aggs || {})
        const aggregations = {}
        aggKeys.forEach((key) => {
            if (key === START_TIME) {
                if (hasMissionFilter(body, 'cassini')) {
                    aggregations[key] = {
                        doc_count: 0,
                        min: { value: null },
                        max: { value: null },
                    }
                } else {
                    const bounds = hasMissionFilter(body, 'mars_2020')
                        ? FILTERED_BOUNDS
                        : ALL_BOUNDS
                    aggregations[key] = {
                        doc_count: 10,
                        min: { value: bounds.min },
                        max: { value: bounds.max },
                    }
                }
            } else if (key === '_activeMissions' || key === '_geoGrid') {
                aggregations[key] = { buckets: [] }
            } else {
                aggregations[key] = {
                    buckets: [
                        { key: 'mars_2020', doc_count: 10 },
                        { key: 'cassini', doc_count: 5 },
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

const accordionHeaderFor = (page, fieldName) =>
    page
        .getByRole('button', { name: `information about ${fieldName} filter` })
        .locator('xpath=ancestor::*[.//button[@aria-expanded]][1]//button[@aria-expanded]')

const startEndInputs = (filterRegion) => ({
    startInput: filterRegion.getByRole('textbox').nth(0),
    endInput: filterRegion.getByRole('textbox').nth(1),
})

test.describe('Search - DateRangeFilter pre-population', () => {
    test('pre-fills draft Start/End with exact min/max bounds without auto-submitting and updates when another filter changes', async ({
        page,
    }) => {
        const requests = await routeSearch(page)
        await page.goto('/search')
        await waitForAppReady(page)

        // Expand Start Time filter
        const startTimeHeader = accordionHeaderFor(page, 'start_time')
        await startTimeHeader.click()
        await expect(startTimeHeader).toHaveAttribute('aria-expanded', 'true')

        const filterRegion = startTimeHeader.locator(
            'xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]'
        )
        const { startInput, endInput } = startEndInputs(filterRegion)

        // Draft Start/End pre-populated with exact bounds and exact Min:/Max: helper text (no ~)
        await expect(startInput).toHaveValue('2021-02-18 20:55')
        await expect(endInput).toHaveValue('2026-04-10 18:30')
        await expect(page.getByText('Min: 2021-02-18 20:55 UTC', { exact: true })).toBeVisible()
        await expect(page.getByText('Max: 2026-04-10 18:30 UTC', { exact: true })).toBeVisible()

        // Must NOT auto-submit a date range filter to URL or search query
        expect(page.url()).not.toContain(START_TIME)
        expect(
            requests.some((r) => JSON.stringify(r.query || {}).includes(`"${START_TIME}"`))
        ).toBe(false)

        // Verify the agg request used min/max rather than date_histogram
        const dateAggReq = requests.find((r) => r.aggs?.[START_TIME])
        expect(dateAggReq.aggs[START_TIME]).toEqual({
            filter: { match_all: {} },
            aggs: {
                min: { min: { field: START_TIME } },
                max: { max: { field: START_TIME } },
            },
        })

        // Select a mission filter (narrowing the search)
        const missionHeader = accordionHeaderFor(page, 'mission')
        await missionHeader.click()
        await expect(missionHeader).toHaveAttribute('aria-expanded', 'true')
        const missionRegion = missionHeader.locator(
            'xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]'
        )
        await missionRegion.getByText('Mars 2020', { exact: true }).click()

        // Re-expand Start Time — draft Start/End should automatically update to narrowed bounds
        await startTimeHeader.click()
        await expect(startTimeHeader).toHaveAttribute('aria-expanded', 'true')
        await expect(startInput).toHaveValue('2026-04-02 01:15')
        await expect(endInput).toHaveValue('2026-04-02 22:45')
        await expect(page.getByText('Min: 2026-04-02 01:15 UTC', { exact: true })).toBeVisible()
        await expect(page.getByText('Max: 2026-04-02 22:45 UTC', { exact: true })).toBeVisible()
        expect(page.url()).not.toContain(START_TIME)

        // Clicking Clear on unsaved draft clears inputs without firing a search request
        const requestCountBeforeClear = requests.length
        await filterRegion.getByRole('button', { name: 'Clear', exact: true }).click()
        await expect(startInput).toHaveValue('')
        await expect(endInput).toHaveValue('')
        expect(requests.length).toBe(requestCountBeforeClear)
    })

    test('submitting pre-filled range saves filter to URL/query and clearing saved range re-populates broader bounds', async ({
        page,
    }) => {
        const requests = await routeSearch(page)
        await page.goto('/search?gather.common.mission=mars_2020')
        await waitForAppReady(page)

        const startTimeHeader = accordionHeaderFor(page, 'start_time')
        await startTimeHeader.click()
        await expect(startTimeHeader).toHaveAttribute('aria-expanded', 'true')

        const filterRegion = startTimeHeader.locator(
            'xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]'
        )
        const { startInput, endInput } = startEndInputs(filterRegion)
        await expect(startInput).toHaveValue('2026-04-02 01:15')
        await expect(endInput).toHaveValue('2026-04-02 22:45')

        await filterRegion.getByRole('button', { name: 'Search' }).click()

        await expect.poll(() => page.url()).toContain(START_TIME)
        await expect
            .poll(() =>
                requests.some(
                    (r) =>
                        r.size !== 0 &&
                        JSON.stringify(r.query || {}).includes('2026-04-02T01:15:00.000Z') &&
                        JSON.stringify(r.query || {}).includes('2026-04-02T22:45:59.999Z')
                )
            )
            .toBe(true)

        // Clicking Clear on a saved range clears the URL filter and re-fills with bounds
        await filterRegion.getByRole('button', { name: 'Clear', exact: true }).click()
        await expect.poll(() => page.url()).not.toContain(START_TIME)
        await expect(startInput).toHaveValue('2026-04-02 01:15')
        await expect(endInput).toHaveValue('2026-04-02 22:45')
    })

    test('preserves deeplinked saved range when min/max bounds arrive', async ({ page }) => {
        await routeSearch(page)
        await page.goto(
            '/search?gather.common.mission=mars_2020&gather.time.start_time=2026-04-02T05:00:00.000Z_to_2026-04-02T09:00:00.000Z'
        )
        await waitForAppReady(page)

        const startTimeHeader = accordionHeaderFor(page, 'start_time')
        await startTimeHeader.click()
        await expect(startTimeHeader).toHaveAttribute('aria-expanded', 'true')

        const filterRegion = startTimeHeader.locator(
            'xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]'
        )
        const { startInput, endInput } = startEndInputs(filterRegion)

        // Helper text shows exact search bounds, while inputs keep the deeplinked saved range
        await expect(page.getByText('Min: 2026-04-02 01:15 UTC', { exact: true })).toBeVisible()
        await expect(page.getByText('Max: 2026-04-02 22:45 UTC', { exact: true })).toBeVisible()
        await expect(startInput).toHaveValue('2026-04-02 05:00')
        await expect(endInput).toHaveValue('2026-04-02 09:00')
    })

    test('clears populated drafts and hides Min/Max helper text when bounds become null', async ({
        page,
    }) => {
        await routeSearch(page)
        await page.goto('/search')
        await waitForAppReady(page)

        const startTimeHeader = accordionHeaderFor(page, 'start_time')
        await startTimeHeader.click()
        await expect(startTimeHeader).toHaveAttribute('aria-expanded', 'true')

        const filterRegion = startTimeHeader.locator(
            'xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]'
        )
        const { startInput, endInput } = startEndInputs(filterRegion)
        await expect(startInput).toHaveValue('2021-02-18 20:55')
        await expect(endInput).toHaveValue('2026-04-10 18:30')

        // Switch to Cassini (mocked to return null min/max bounds)
        const missionHeader = accordionHeaderFor(page, 'mission')
        await missionHeader.click()
        await expect(missionHeader).toHaveAttribute('aria-expanded', 'true')
        const missionRegion = missionHeader.locator(
            'xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]'
        )
        await missionRegion.getByText('Cassini', { exact: true }).click()

        await startTimeHeader.click()
        await expect(startTimeHeader).toHaveAttribute('aria-expanded', 'true')
        await expect(startInput).toHaveValue('')
        await expect(endInput).toHaveValue('')
        await expect(filterRegion.getByText(/^Min:/)).toHaveCount(0)
        await expect(filterRegion.getByText(/^Max:/)).toHaveCount(0)
    })
})
