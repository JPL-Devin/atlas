import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * Filter input flows.
 *
 * The Filename Search (_text) filter has a single text input and inline
 * Clear/Search buttons that switch between disabled and enabled based on
 * input length.
 */

const WILDCARD_PLACEHOLDER = 'Search filenames (wildcards * ?)'

const EMPTY_SEARCH_RESPONSE = {
    hits: { total: { value: 0 }, hits: [] },
    aggregations: {},
}

const hasUriWildcardClause = (searchQueries, expectedValue) =>
    searchQueries.some((must) =>
        must.some((entry) =>
            (entry.bool?.should || [entry]).some(
                (clause) =>
                    clause.wildcard?.uri?.value === expectedValue &&
                    clause.wildcard?.uri?.case_insensitive === true
            )
        )
    )

test.describe('Filter input - Filename Search', () => {
    test('Clear and Search buttons are disabled when input is empty', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByPlaceholder(WILDCARD_PLACEHOLDER)
        await expect(input).toBeVisible()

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

    test('sends a case-insensitive wildcard query on uri and persists _text in the URL', async ({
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
        const searchBtn = page.getByRole('button', { name: 'Search', exact: true }).first()

        await input.fill('NLF_0065*.IMG')
        await searchBtn.click()

        await expect(page).toHaveURL(/[?&]_text=NLF_0065\*\.IMG(?:&|$)/)
        await expect.poll(() =>
            hasUriWildcardClause(searchQueries, '*NLF_0065*.IMG*')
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
