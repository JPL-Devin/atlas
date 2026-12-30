import { test, expect } from '@playwright/test'
import {
    navigateToArchiveExplorer,
    filterCriticalJsErrors,
} from '../../helpers/atlas-helpers.js'

function mockArchiveSearch(page, missionBuckets = [{ key: 'cassini', doc_count: 100 }]) {
    const volumeNames = [
        'coiss_2001',
        'coiss_2002',
        'coiss_2003',
        'coiss_2001_long_bundle_name_example',
        'coiss_2002_another_long_bundle_name_example',
        'coiss_2003_long_volume_name_example',
    ]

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
                            buckets: Array.from({ length: 70 }, (_, index) => ({
                                key: volumeNames[index] || `coiss_200${index}_volume`,
                                doc_count: 12,
                            })),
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
                        buckets: missionBuckets,
                    },
                },
            }),
        })
    })
}

function mockSingleItemDirectoryAutoOpen(page) {
    let directoryRequestCount = 0
    const volumeUri = 'atlas:pds3:cassini:iss:/coiss_2001/'
    const directoryHit = (name, parentUri, fsType = 'directory') => ({
        _source: {
            uri: `${parentUri}${parentUri.endsWith('/') ? '' : '/'}${name}`,
            archive: {
                uri: `${parentUri}${parentUri.endsWith('/') ? '' : '/'}${name}`,
                name,
                parent_uri: parentUri,
                fs_type: fsType,
                is_directory: fsType === 'directory',
                ...(fsType === 'file' ? { size: 1024 } : {}),
            },
        },
    })
    const directoryResponses = [
        [
            directoryHit('folder-a', volumeUri),
            directoryHit('folder-b', volumeUri),
            directoryHit('folder-c', volumeUri),
        ],
        [directoryHit('only-child', `${volumeUri}folder-a`)],
        [
            directoryHit(
                'grandchild-a.txt',
                `${volumeUri}folder-a/only-child`,
                'file'
            ),
            directoryHit(
                'grandchild-b.txt',
                `${volumeUri}folder-a/only-child`,
                'file'
            ),
        ],
    ]

    return page.route(/_search/, async (route) => {
        const postData = route.request().postData() || '{}'
        let body = {}
        try {
            body = JSON.parse(postData)
        } catch {
            body = {}
        }

        const aggKeys = body.aggs ? Object.keys(body.aggs) : []

        if (body.size > 1) {
            const hits =
                directoryResponses[
                    Math.min(directoryRequestCount, directoryResponses.length - 1)
                ]
            directoryRequestCount += 1
            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ hits: { total: { value: hits.length }, hits } }),
            })
        }

        if (aggKeys.includes('1') || aggKeys.includes('1_a')) {
            const volumeNames = ['coiss_2001', 'coiss_2002']
            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    hits: {
                        total: { value: volumeNames.length },
                        hits: volumeNames.map((name) => ({
                            _source: {
                                uri: `atlas:pds3:cassini:iss:${name}`,
                                archive: {
                                    mission: 'cassini',
                                    instrument: 'iss',
                                    bundle_id: name,
                                },
                            },
                        })),
                    },
                    aggregations: {
                        1: {
                            buckets: volumeNames.map((key) => ({ key, doc_count: 1 })),
                        },
                    },
                }),
            })
        }

        return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                hits: { total: { value: 2 }, hits: [] },
                aggregations: {
                    0: {
                        buckets: [
                            { key: 'cassini', doc_count: 100 },
                            { key: 'voyager', doc_count: 45 },
                        ],
                    },
                },
            }),
        })
    })
}

function checkboxIconBounds(checkbox) {
    return checkbox.evaluate((input) => {
        const bounds = input.parentElement?.querySelector('svg')?.getBoundingClientRect()
        return bounds ? { left: bounds.left, width: bounds.width } : null
    })
}

test.describe('Archive Explorer Group Select (Option C)', () => {
    test('shows the mission intro status message', async ({ page }) => {
        await mockArchiveSearch(page, [
            { key: 'cassini', doc_count: 100 },
            { key: 'voyager', doc_count: 45 },
        ])
        await navigateToArchiveExplorer(page)

        const intro = page.locator('.ArchiveExplorerIntro')
        await expect(intro).toBeVisible()
        await expect(intro).toHaveAttribute('role', 'status')
        await expect(intro).toHaveClass(/ArchiveExplorerIntro/)
        await expect(intro).toContainText('Choose a mission')
        await expect(intro).toContainText(
            'Pick a mission on the left to browse its bundles, volumes, and files.'
        )
    })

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
        const bundleCheckbox = page.getByRole('checkbox', {
            name: 'select coiss_2001',
            exact: true,
        })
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

    test('keeps the parent Shift-click range when a single-item child column auto-opens', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1366, height: 768 })
        await mockSingleItemDirectoryAutoOpen(page)
        await navigateToArchiveExplorer(page)

        await page.getByText('Cassini', { exact: true }).click()
        await page.getByText('coiss_2001', { exact: true }).click()
        await page.getByText('folder-a', { exact: true }).click()
        await expect(
            page.getByRole('checkbox', { name: 'select only-child', exact: true })
        ).toBeVisible()
        await expect(
            page.getByRole('checkbox', { name: 'select grandchild-a.txt', exact: true })
        ).toBeVisible()
        await expect(
            page.getByRole('checkbox', { name: 'select grandchild-b.txt', exact: true })
        ).toBeVisible()

        await page.getByText('folder-c', { exact: true }).click({ modifiers: ['Shift'] })

        for (const name of ['folder-a', 'folder-b', 'folder-c']) {
            await expect(
                page.getByRole('checkbox', { name: `select ${name}`, exact: true })
            ).toBeChecked()
        }
    })

    test('aligns header checkbox icons and keeps selection buttons compact', async ({ page }) => {
        await page.setViewportSize({ width: 1366, height: 768 })
        await mockArchiveSearch(page)
        await navigateToArchiveExplorer(page)

        const addSelectedButton = page.getByRole('button', {
            name: 'add selected items to cart',
        })

        await page.getByText('Cassini', { exact: true }).click()
        await expect(page.getByText('coiss_2001', { exact: true })).toBeVisible()

        const volumeHeaderCheckbox = page.getByRole('checkbox', {
            name: 'select all in volume column',
        })
        const volumeFirstCheckbox = page.getByRole('checkbox', {
            name: 'select coiss_2001',
            exact: true,
        })
        const volumeHeaderIcon = await checkboxIconBounds(volumeHeaderCheckbox)
        const volumeFirstIcon = await checkboxIconBounds(volumeFirstCheckbox)
        expect(volumeHeaderIcon.width).toBe(16)
        expect(volumeFirstIcon.width).toBe(16)
        expect(Math.abs(volumeHeaderIcon.left - volumeFirstIcon.left)).toBeLessThanOrEqual(1)

        await volumeFirstCheckbox.click()
        await expect(addSelectedButton).toBeEnabled()
        const addSelectedHeight = await addSelectedButton.evaluate(
            (button) => button.getBoundingClientRect().height
        )
        const clearSelectionHeight = await page
            .getByRole('button', { name: 'clear selection' })
            .evaluate((button) => button.getBoundingClientRect().height)
        expect(addSelectedHeight).toBeLessThanOrEqual(26)
        expect(Math.abs(addSelectedHeight - clearSelectionHeight)).toBeLessThanOrEqual(1)

        await page.getByText('coiss_2001', { exact: true }).click()
        await expect(page.getByText('aareadme.txt', { exact: true })).toBeVisible()
        await page.waitForTimeout(350)
        await expect(page.getByText('Missions', { exact: true })).toBeVisible()
        await expect(page.getByRole('button', { name: 'back', exact: true })).toHaveCount(0)

        const openedVolumeHeaderIcon = await checkboxIconBounds(volumeHeaderCheckbox)
        const openedVolumeFirstIcon = await checkboxIconBounds(volumeFirstCheckbox)
        expect(openedVolumeHeaderIcon.width).toBe(16)
        expect(openedVolumeFirstIcon.width).toBe(16)
        expect(
            Math.abs(openedVolumeHeaderIcon.left - openedVolumeFirstIcon.left)
        ).toBeLessThanOrEqual(1)

        const directoryHeaderCheckbox = page.getByRole('checkbox', {
            name: 'select all in directory column',
        })
        const directoryFirstCheckbox = page.getByRole('checkbox', { name: 'Select data' })
        const directoryHeaderIcon = await checkboxIconBounds(directoryHeaderCheckbox)
        const directoryFirstIcon = await checkboxIconBounds(directoryFirstCheckbox)
        expect(directoryHeaderIcon.width).toBe(16)
        expect(directoryFirstIcon.width).toBe(16)
        expect(Math.abs(directoryHeaderIcon.left - directoryFirstIcon.left)).toBeLessThanOrEqual(1)
    })

    for (const viewport of [
        { width: 1280, height: 720 },
        { width: 1366, height: 768 },
        { width: 1440, height: 900 },
        { width: 1536, height: 864 },
        { width: 1920, height: 1080 },
    ]) {
        test(`keeps the volume scrollbar dimensions stable at ${viewport.width}x${viewport.height}`, async ({
            page,
        }) => {
            await page.setViewportSize(viewport)
            await mockArchiveSearch(page)
            await navigateToArchiveExplorer(page)
            await page.getByText('Cassini', { exact: true }).click()

            const grid = page.locator('.ReactVirtualized__Grid').first()
            await expect(grid).toBeVisible()
            await page.waitForTimeout(500)

            const measurements = await page.evaluate(async () => {
                const grid = document.querySelector('.ReactVirtualized__Grid')
                const body = grid?.closest('ul')?.parentElement
                const snapshots = []
                const start = performance.now()

                while (performance.now() - start < 1000) {
                    await new Promise(requestAnimationFrame)
                    snapshots.push({
                        grid: [
                            grid.clientWidth,
                            grid.clientHeight,
                            grid.scrollWidth,
                            grid.scrollHeight,
                        ],
                        body: [
                            body.clientWidth,
                            body.clientHeight,
                            body.scrollWidth,
                            body.scrollHeight,
                        ],
                        autoSizerHeight: grid.clientHeight,
                    })
                }

                const countChanges = (key) =>
                    snapshots
                        .slice(1)
                        .filter((snapshot, index) =>
                            snapshot[key].some(
                                (value, itemIndex) => value !== snapshots[index][key][itemIndex]
                            )
                        ).length

                const styles = getComputedStyle(body)
                return {
                    gridChanges: countChanges('grid'),
                    bodyChanges: countChanges('body'),
                    autoSizerHeightChanges: snapshots
                        .slice(1)
                        .filter(
                            (snapshot, index) =>
                                snapshot.autoSizerHeight !== snapshots[index].autoSizerHeight
                        ).length,
                    first: snapshots[0],
                    last: snapshots[snapshots.length - 1],
                    samples: snapshots.length,
                    bodyOverflow: [styles.overflowX, styles.overflowY],
                    autoSizerHeight: grid.clientHeight,
                }
            })

            console.log(`${viewport.width}x${viewport.height} scrollbar measurements`, measurements)
            expect(measurements.gridChanges).toBe(0)
            expect(measurements.bodyChanges).toBe(0)
            expect(measurements.autoSizerHeightChanges).toBe(0)
            expect(measurements.bodyOverflow).toEqual(['hidden', 'hidden'])
            expect(measurements.last.grid[2]).toBeLessThanOrEqual(measurements.last.grid[0])
        })
    }
})
