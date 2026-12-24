import { test, expect } from '@playwright/test'
import {
    navigateToArchiveExplorer,
    filterCriticalJsErrors,
} from '../../helpers/atlas-helpers.js'

function mockArchiveSearch(page) {
    return page.route(/_search/, async (route) => {
        const postData = route.request().postData() || '{}'
        let body = {}
        try {
            body = JSON.parse(postData)
        } catch {
            body = {}
        }

        const aggKeys = body.aggs ? Object.keys(body.aggs) : []

        // Directory column queries request size > 1 (pageSize), while filter/volume queries request size === 1
        if (body.size > 1) {
            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    hits: {
                        total: { value: 5 },
                        hits: [
                            {
                                _source: {
                                    uri: 'atlas:pds3:cassini:iss:coiss_2001:/data',
                                    archive: {
                                        name: 'data',
                                        is_directory: true,
                                        parent_uri: 'atlas:pds3:cassini:iss:coiss_2001:/',
                                        fs_type: 'directory',
                                    },
                                },
                            },
                            {
                                _source: {
                                    uri: 'atlas:pds3:cassini:iss:coiss_2001:/aareadme.txt',
                                    archive: {
                                        name: 'aareadme.txt',
                                        is_directory: false,
                                        size: 4096,
                                        fs_type: 'file',
                                    },
                                },
                            },
                            {
                                _source: {
                                    uri: 'atlas:pds3:cassini:iss:coiss_2001:/errata.txt',
                                    archive: {
                                        name: 'errata.txt',
                                        is_directory: false,
                                        size: 2048,
                                        fs_type: 'file',
                                    },
                                },
                            },
                            {
                                _source: {
                                    uri: 'atlas:pds3:cassini:iss:coiss_2001:/voldesc.cat',
                                    archive: {
                                        name: 'voldesc.cat',
                                        is_directory: false,
                                        size: 1024,
                                        fs_type: 'file',
                                    },
                                },
                            },
                            {
                                _source: {
                                    uri: 'atlas:pds3:cassini:iss:coiss_2001:/index.lbl',
                                    archive: {
                                        name: 'index.lbl',
                                        is_directory: false,
                                        size: 512,
                                        fs_type: 'file',
                                    },
                                },
                            },
                        ],
                    },
                }),
            })
        }

        // Column 1: Volumes / Bundles (query includes aggs['0'], aggs['1'], aggs['1_a'])
        if (aggKeys.includes('1') || aggKeys.includes('1_a')) {
            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    hits: {
                        total: { value: 3 },
                        hits: [
                            {
                                _source: {
                                    uri: 'atlas:pds3:cassini:iss:coiss_2001',
                                    archive: {
                                        mission: 'cassini',
                                        instrument: 'iss',
                                        bundle_id: 'coiss_2001',
                                    },
                                },
                            },
                        ],
                    },
                    aggregations: {
                        1: {
                            buckets: [
                                { key: 'coiss_2001', doc_count: 42 },
                                { key: 'coiss_2002', doc_count: 18 },
                                { key: 'coiss_2003', doc_count: 12 },
                            ],
                        },
                    },
                }),
            })
        }

        // Column 0: Missions filter
        return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                hits: { total: { value: 2 }, hits: [] },
                aggregations: {
                    0: {
                        buckets: [{ key: 'cassini', doc_count: 100 }],
                    },
                },
            }),
        })
    })
}

test.describe('Archive Explorer Group Select (Option C)', () => {
    test('supports checkboxes, Shift-click ranges, single-column selection, Select All, and Option C topbar actions', async ({
        page,
    }) => {
        const jsErrors = []
        page.on('pageerror', (err) => jsErrors.push(err.message))

        await mockArchiveSearch(page)
        await navigateToArchiveExplorer(page)

        const addSelectedBtn = page.getByRole('button', {
            name: 'Add selected items to cart',
        })
        await expect(addSelectedBtn).toBeVisible()
        await expect(addSelectedBtn).toBeDisabled()

        // Drill into mission -> volume/bundle
        await page.getByText('Cassini', { exact: true }).click()
        await expect(page.getByText('coiss_2001', { exact: true })).toBeVisible()

        // 1. Select a bundle via its left-aligned checkbox
        const bundleCheckbox = page.getByRole('checkbox', { name: 'Select coiss_2001' })
        await expect(bundleCheckbox).toBeVisible()
        await bundleCheckbox.click()

        await expect(addSelectedBtn).toBeEnabled()
        await expect(addSelectedBtn).toContainText('Add Selected (1)')
        await expect(page.getByRole('button', { name: 'Clear selection' })).toContainText(
            'Clear (1)'
        )
        await expect(page.getByText('1 selected')).toBeVisible()

        // 2. Drill into bundle directory by clicking row label
        await page.getByText('coiss_2001', { exact: true }).click()
        await expect(page.getByText('aareadme.txt', { exact: true })).toBeVisible()

        // 3. Selecting in directory column clears the bundle column selection (one column at a time)
        const dirFirstCheckbox = page.getByRole('checkbox', { name: 'Select data' })
        await dirFirstCheckbox.click()
        await expect(bundleCheckbox).not.toBeChecked()
        await expect(dirFirstCheckbox).toBeChecked()
        await expect(addSelectedBtn).toContainText('Add Selected (1)')

        // 4. Shift+click on 4th sorted item ('index.lbl') selects contiguous range of 4 items
        await page.getByText('index.lbl', { exact: true }).click({ modifiers: ['Shift'] })
        await expect(addSelectedBtn).toContainText('Add Selected (4)')
        await expect(page.getByText('4 selected')).toBeVisible()
        await expect(page.getByRole('checkbox', { name: 'Select data' })).toBeChecked()
        await expect(page.getByRole('checkbox', { name: 'Select aareadme.txt' })).toBeChecked()
        await expect(page.getByRole('checkbox', { name: 'Select errata.txt' })).toBeChecked()
        await expect(page.getByRole('checkbox', { name: 'Select index.lbl' })).toBeChecked()
        await expect(page.getByRole('checkbox', { name: 'Select voldesc.cat' })).not.toBeChecked()

        // 5. Header Select All toggles all 5 items on, then clears all on second click
        const selectAllDir = page.getByRole('checkbox', {
            name: 'select all in directory column',
        })
        await selectAllDir.click()
        await expect(addSelectedBtn).toContainText('Add Selected (5)')
        await expect(page.getByRole('checkbox', { name: 'Select voldesc.cat' })).toBeChecked()

        await selectAllDir.click()
        await expect(addSelectedBtn).toBeDisabled()

        // 6. Escape clears selection
        await page.getByRole('checkbox', { name: 'Select aareadme.txt' }).click()
        await expect(addSelectedBtn).toBeEnabled()
        await page.keyboard.press('Escape')
        await expect(addSelectedBtn).toBeDisabled()

        // 7. Clear button clears selection
        await page.getByRole('checkbox', { name: 'Select errata.txt' }).click()
        await page.getByRole('button', { name: 'Clear selection' }).click()
        await expect(addSelectedBtn).toBeDisabled()

        expect(filterCriticalJsErrors(jsErrors)).toHaveLength(0)
    })
})
