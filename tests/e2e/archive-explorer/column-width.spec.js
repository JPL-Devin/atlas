import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

const LONG_FILENAME = 'ZLF_0003_0667217739_000MXYLN0010052AUT_04096_034085J02.xmlf.xml'
const WIDE_UPPERCASE_FILENAME = 'WWWW_0003_MMMMMMMM_000MXYLN0010052AUT_04096_034085J02.IMG'

test.describe('Archive Explorer - column width fits long filenames', () => {
    test('directory column widens so long PDS filenames are not truncated', async ({ page }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.route(/_search/, async (route) => {
            const postData = route.request().postData() || ''
            let body = {}
            try {
                body = JSON.parse(postData)
            } catch {
                body = {}
            }

            // 1. Missions filter aggregation (column 0 only)
            if (body.aggs && body.aggs['0'] && !body.aggs['1']) {
                return route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        hits: { total: { value: 1 }, hits: [] },
                        aggregations: {
                            0: {
                                buckets: [{ key: 'mars_2020', doc_count: 1000 }],
                            },
                        },
                    }),
                })
            }

            // 2. Bundles / Volumes aggregation (column 1 = volumes, 1_a = bundles)
            if (body.aggs && (body.aggs['1'] || body.aggs['1_a'])) {
                return route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        hits: {
                            total: { value: 1 },
                            hits: [
                                {
                                    _source: {
                                        uri: 'atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw',
                                        archive: {
                                            mission: 'mars_2020',
                                            spacecraft: 'perseverance',
                                            pds_standard: 'pds4',
                                            parent_uri:
                                                'atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw',
                                        },
                                    },
                                },
                            ],
                        },
                        aggregations: {
                            0: {
                                buckets: [{ key: 'mars_2020', doc_count: 1000 }],
                            },
                            1: { buckets: [] },
                            '1_a': {
                                buckets: [
                                    { key: 'mars2020_mastcamz_ops_raw', doc_count: 500 },
                                    { key: 'mars2020_navcam_ops_calibrated', doc_count: 500 },
                                ],
                            },
                        },
                    }),
                })
            }

            // 3. Directory listing with long filenames
            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    hits: {
                        total: { value: 2 },
                        hits: [
                            {
                                _source: {
                                    uri: `atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw/${LONG_FILENAME}`,
                                    archive: {
                                        name: LONG_FILENAME,
                                        uri: `atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw/${LONG_FILENAME}`,
                                        parent_uri:
                                            'atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw',
                                        fs_type: 'file',
                                        mission: 'mars_2020',
                                        spacecraft: 'perseverance',
                                        pds_standard: 'pds4',
                                    },
                                },
                            },
                            {
                                _source: {
                                    uri: `atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw/${WIDE_UPPERCASE_FILENAME}`,
                                    archive: {
                                        name: WIDE_UPPERCASE_FILENAME,
                                        uri: `atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw/${WIDE_UPPERCASE_FILENAME}`,
                                        parent_uri:
                                            'atlas:pds4:mars_2020:perseverance:/mars2020_mastcamz_ops_raw',
                                        fs_type: 'file',
                                        mission: 'mars_2020',
                                        spacecraft: 'perseverance',
                                        pds_standard: 'pds4',
                                    },
                                },
                            },
                        ],
                    },
                }),
            })
        })

        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // Click Mars 2020 in Missions column
        const mars = page.locator('li', { hasText: 'Mars 2020' }).first()
        await mars.waitFor({ state: 'visible', timeout: 15_000 })
        await mars.click()

        // Click bundle in Bundles column
        const bundle = page.locator('li', { hasText: 'mars2020_mastcamz_ops_raw' }).first()
        await bundle.waitFor({ state: 'visible', timeout: 15_000 })
        await bundle.click()

        // Verify bundle names in the Bundles column render without truncation after transition settles
        for (const bundleName of ['mars2020_mastcamz_ops_raw', 'mars2020_navcam_ops_calibrated']) {
            const bundleLabel = page.locator(`[title="${bundleName}"]`).first()
            await bundleLabel.waitFor({ state: 'visible', timeout: 15_000 })
            await expect
                .poll(
                    () => bundleLabel.evaluate((el) => el.scrollWidth <= el.clientWidth),
                    { timeout: 5_000, message: `bundle "${bundleName}" should not be truncated` }
                )
                .toBe(true)
        }

        // Verify both long filenames render without horizontal truncation after transition settles
        for (const filename of [LONG_FILENAME, WIDE_UPPERCASE_FILENAME]) {
            const label = page.locator(`[title="${filename}"]`).first()
            await label.waitFor({ state: 'visible', timeout: 15_000 })

            await expect
                .poll(
                    () => label.evaluate((el) => el.scrollWidth <= el.clientWidth),
                    { timeout: 5_000, message: `filename "${filename}" should not be truncated` }
                )
                .toBe(true)
        }

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})
