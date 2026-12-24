import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * AddFilter modal — actually using it.
 *
 * `tests/e2e/search/modals.spec.js` already verifies the modal opens
 * and closes via the "add filter" trigger and Escape. This spec
 * exercises the *interactive* path: typing into the "Find Filter"
 * input narrows the tree, and the modal exposes a "Add Selected
 * Filters" submit button. We verify:
 *
 *   1. The Find Filter input accepts text and the typed value sticks.
 *   2. The "Add Selected Filters" submit button exists and is reachable.
 *   3. Clicking the modal's close (aria-label="close") dismisses the
 *      dialog cleanly.
 *
 * We deliberately don't pick a *specific* filter to add — the
 * available filter tree depends on the upstream PDS schema and
 * varies. Asserting the input + submit affordances exist covers the
 * regression surface (silent breakage of the modal's primary
 * behavior).
 */

test.describe('Search - AddFilter modal interactive path', () => {
    test('Find Filter input accepts text and the dialog has a submit button', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // Open the AddFilter modal via the FiltersPanel "+" button.
        await page.getByRole('button', { name: 'add filter' }).click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible({ timeout: 10_000 })

        // The "Find Filter" input is identified by its placeholder.
        const findInput = page.getByPlaceholder('Find Filter')
        await expect(findInput).toBeVisible()
        await findInput.fill('mission')
        await expect(findInput).toHaveValue('mission')

        // The submit button rendering implies the modal is fully
        // interactive — when no filters are staged its label still
        // says "Add Selected Filters".
        await expect(
            page.getByRole('button', { name: /add selected filters/i }),
        ).toBeVisible()

        // Close the dialog cleanly.
        await page.getByRole('button', { name: 'close' }).first().click()
        await expect(dialog).not.toBeVisible({ timeout: 5_000 })

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('searching auto-expands matching ancestor groups and clearing restores manual expansion', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.addInitScript(() => {
            let config = {}
            Object.defineProperty(window, 'APP_CONFIG', {
                get: () => ({ ...config, APP_INSTANCE: 'atlas', DOMAIN: location.origin + '/mock' }),
                set: (value) => {
                    config = value
                },
            })
        })
        await page.route('**/search/atlas/_mapping', (route) =>
            route.fulfill({
                json: {
                    atlas: {
                        mappings: {
                            properties: {
                                gather: {
                                    properties: {
                                        uri: { type: 'keyword' },
                                        common: {
                                            properties: {
                                                mission: { type: 'keyword' },
                                                target: { type: 'keyword' },
                                            },
                                        },
                                    },
                                },
                                archive: {
                                    properties: {
                                        file_name: { type: 'keyword' },
                                    },
                                },
                                pds4_label: {
                                    properties: {
                                        mars2020_science: {
                                            properties: {
                                                observation_information: {
                                                    properties: {
                                                        activity_id: { type: 'keyword' },
                                                        sequence_id: { type: 'keyword' },
                                                    },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            }),
        )
        await page.route('**/search/atlas/_search', (route) =>
            route.fulfill({
                json: { hits: { total: { value: 0 }, hits: [] }, aggregations: {} },
            }),
        )

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        await page.getByRole('button', { name: 'add filter' }).click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible({ timeout: 10_000 })

        const archiveGroup = dialog.getByRole('treeitem', { name: /^archive$/i })
        const pds4Group = dialog.getByRole('treeitem', { name: /^pds4 label$/i })
        await expect(archiveGroup).toBeVisible()
        await expect(pds4Group).toHaveAttribute('aria-expanded', 'false')

        // Manually expand one group before searching.
        await archiveGroup.click()
        await expect(archiveGroup).toHaveAttribute('aria-expanded', 'true')

        // Search for a deeply nested filter; all matching ancestor groups should auto-expand.
        const findInput = dialog.getByPlaceholder('Find Filter')
        await findInput.fill('activity_id')

        await expect(pds4Group).toHaveAttribute('aria-expanded', 'true')
        await expect(
            dialog.getByRole('treeitem', { name: /mars2020 science/i }),
        ).toHaveAttribute('aria-expanded', 'true')
        await expect(
            dialog.getByRole('treeitem', { name: /observation information/i }),
        ).toHaveAttribute('aria-expanded', 'true')
        await expect(dialog.getByText('activity_id')).toBeVisible()

        // Users can still collapse and re-expand a group while searching.
        const obsGroup = dialog.getByRole('treeitem', { name: /observation information/i })
        const obsGroupLabel = dialog.getByText('Observation Information')
        await obsGroupLabel.click()
        await expect(obsGroup).toHaveAttribute('aria-expanded', 'false')
        await obsGroupLabel.click()
        await expect(obsGroup).toHaveAttribute('aria-expanded', 'true')

        // Clearing the search should restore the pre-search manual expansion state.
        await dialog.getByRole('button', { name: /clear filter/i }).click()
        await expect(findInput).toHaveValue('')
        await expect(archiveGroup).toHaveAttribute('aria-expanded', 'true')
        await expect(pds4Group).toHaveAttribute('aria-expanded', 'false')

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})
