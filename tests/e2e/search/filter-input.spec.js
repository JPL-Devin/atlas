import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * Filter input flows.
 *
 * The Filename Search (_text) filter has a single text input, a compact `.*`
 * regex toggle, and inline Clear/Search buttons that switch between disabled
 * and enabled based on input length.
 */

const WILDCARD_PLACEHOLDER = 'Search filenames (wildcards * ?)'
const REGEX_PLACEHOLDER = 'Search filenames (regex)'

const EMPTY_SEARCH_RESPONSE = {
    hits: { total: { value: 0 }, hits: [] },
    aggregations: {},
}

const hasUriClause = (searchQueries, operator, expectedValue) =>
    searchQueries.some((must) =>
        must.some((entry) =>
            (entry.bool?.should || [entry]).some(
                (clause) =>
                    clause[operator]?.uri?.value === expectedValue &&
                    clause[operator]?.uri?.case_insensitive === true
            )
        )
    )

test.describe('Filter input - Filename Search', () => {
    test('Clear and Search buttons are disabled when input is empty', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByPlaceholder(WILDCARD_PLACEHOLDER)
        await expect(input).toBeVisible()

        const regexToggle = page.getByRole('button', { name: 'Use regular expression', exact: true })
        await expect(regexToggle).toBeVisible()
        await expect(regexToggle).toHaveAttribute('aria-pressed', 'false')

        const clearBtn = page.getByRole('button', { name: 'Clear', exact: true })
        const searchBtn = page.getByRole('button', { name: 'Search', exact: true })

        await expect(clearBtn.first()).toBeDisabled()
        await expect(searchBtn.first()).toBeDisabled()
    })

    test('typing into Filename Search enables the Clear and Search buttons', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByPlaceholder(WILDCARD_PLACEHOLDER)
        await input.fill('mars')
        await expect(input).toHaveValue('mars')

        const clearBtn = page.getByRole('button', { name: 'Clear', exact: true }).first()
        const searchBtn = page.getByRole('button', { name: 'Search', exact: true }).first()

        await expect(clearBtn).toBeEnabled()
        await expect(searchBtn).toBeEnabled()
    })

    test('Clear button empties the Filename Search input and re-disables both buttons', async ({
        page,
    }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByPlaceholder(WILDCARD_PLACEHOLDER)
        await input.fill('curiosity')
        await expect(input).toHaveValue('curiosity')

        const clearBtn = page.getByRole('button', { name: 'Clear', exact: true }).first()
        const searchBtn = page.getByRole('button', { name: 'Search', exact: true }).first()
        await expect(clearBtn).toBeEnabled()

        await clearBtn.click()

        await expect(input).toHaveValue('')
        await expect(clearBtn).toBeDisabled()
        await expect(searchBtn).toBeDisabled()
    })

    test('Search button click does not throw a critical JS error', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByPlaceholder(WILDCARD_PLACEHOLDER)
        await input.fill('mars')

        const searchBtn = page.getByRole('button', { name: 'Search', exact: true }).first()
        await expect(searchBtn).toBeEnabled()
        await searchBtn.click()

        await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('defaults to case-insensitive wildcard query and supports toggling regex mode with URL persistence', async ({
        page,
    }) => {
        const searchQueries = []
        await page.route(/_search/, async (route) => {
            const body = route.request().postDataJSON?.()
            if (body?.query?.bool?.must) {
                searchQueries.push(body.query.bool.must)
            }
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(EMPTY_SEARCH_RESPONSE),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByPlaceholder(WILDCARD_PLACEHOLDER)
        const regexToggle = page.getByRole('button', { name: 'Use regular expression', exact: true })
        const searchBtn = page.getByRole('button', { name: 'Search', exact: true }).first()

        await input.fill('NLF_0065*.IMG')
        await searchBtn.click()

        await expect(page).toHaveURL(/[?&]_text=NLF_0065\*\.IMG(?:&|$)/)
        await expect(page).not.toHaveURL(/_text_regex=/)
        await expect.poll(() =>
            hasUriClause(searchQueries, 'wildcard', '*NLF_0065*.IMG*')
        ).toBe(true)

        // Toggle regex mode on while a search is active -> immediately re-queries with regexp
        searchQueries.length = 0
        await regexToggle.click()
        await expect(regexToggle).toHaveAttribute('aria-pressed', 'true')
        await expect(page.getByPlaceholder(REGEX_PLACEHOLDER)).toBeVisible()
        await expect(page).toHaveURL(/[?&]_text_regex=true(?:&|$)/)
        await expect.poll(() =>
            hasUriClause(searchQueries, 'regexp', '.*NLF_0065*.IMG.*')
        ).toBe(true)

        // Toggle regex mode back off -> drops _text_regex from URL and uses wildcard on next search
        await regexToggle.click()
        await expect(regexToggle).toHaveAttribute('aria-pressed', 'false')
        await expect(page).not.toHaveURL(/_text_regex=/)

        searchQueries.length = 0
        await input.fill('NLF_0066*.IMG')
        await searchBtn.click()
        await expect.poll(() =>
            hasUriClause(searchQueries, 'wildcard', '*NLF_0066*.IMG*')
        ).toBe(true)
    })

    test('restores regex mode from _text_regex=true URL parameter', async ({ page }) => {
        const searchQueries = []
        await page.route(/_search/, async (route) => {
            const body = route.request().postDataJSON?.()
            if (body?.query?.bool?.must) {
                searchQueries.push(body.query.bool.must)
            }
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(EMPTY_SEARCH_RESPONSE),
            })
        })

        await page.goto('/search?_text=NLF_0065.*%5C.IMG&_text_regex=true', {
            waitUntil: 'domcontentloaded',
        })
        await waitForAppReady(page)

        const regexToggle = page.getByRole('button', { name: 'Use regular expression', exact: true })
        await expect(regexToggle).toHaveAttribute('aria-pressed', 'true')
        const input = page.getByPlaceholder(REGEX_PLACEHOLDER)
        await expect(input).toHaveValue('NLF_0065.*\\.IMG')
        await expect(page).toHaveURL(/[?&]_text_regex=true(?:&|$)/)
        await expect.poll(() =>
            hasUriClause(searchQueries, 'regexp', '.*NLF_0065.*\\.IMG.*')
        ).toBe(true)
    })
})

test.describe('Filter input - Reset filters', () => {
    test('clicking "Reset filters" survives without a critical JS error', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByPlaceholder(WILDCARD_PLACEHOLDER)
        await input.fill('voyager')

        await page.getByRole('button', { name: 'reset filters', exact: true }).click()
        await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})

        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})
