const { test, expect } = require('@playwright/test')
const { waitForAppReady } = require('../../helpers/atlas-helpers')

const RECORD_URI = 'atlas:pds4:mars2020:perseverance:/data/sol0001/navcam_001.img'
const RECORD_V2_URI = 'atlas:pds4:mars2020:perseverance:/data/sol0001/navcam_001_v2.img'
const FOLDER_URI = 'atlas:pds4:mars2020:perseverance:/data/sol0001/'

const mockRecordHit = (uri, version = '1.0') => ({
    _id: uri,
    _source: {
        uri,
        gather: {
            uri,
            machine_learning: {},
            common: {
                mission: 'Mars 2020',
                spacecraft: 'Perseverance',
                instrument: 'NAVCAM',
                target: 'Mars',
                product_type: 'EDR',
            },
            pds_archive: {
                pds_standard: 'pds4',
                file_name: uri.split('/').pop(),
                size: 2048,
                release_id: '1',
                product_version_id: version,
                lidvid: `urn:nasa:pds:mars2020_navcam:data:navcam_001::${version}`,
                related: {
                    src: { uri },
                    browse: { uri: `${uri}.png` },
                    label: { uri: `${uri}.xml` },
                },
            },
        },
        pds4_label: {
            lidvid: `urn:nasa:pds:mars2020_navcam:data:navcam_001::${version}`,
            version_id: version,
        },
    },
})

async function expectPopupOnCtrlClick(page, locator, expectedUrlPattern) {
    const [popup] = await Promise.all([
        page.context().waitForEvent('page'),
        locator.click({ modifiers: ['Control'] }),
    ])
    await expect(popup).toHaveURL(expectedUrlPattern, { timeout: 10000 })
    await popup.close()
}

test.describe('Ctrl+click and middle-click navigation', () => {
    test('Topbar and Navigation Drawer internal links open in a new tab on Ctrl+click', async ({
        page,
    }) => {
        await page.route(/_search/, (route) =>
            route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ hits: { total: { value: 0 }, hits: [] } }),
            })
        )
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // Topbar API docs is a native external link
        const apiDocs = page.getByRole('link', { name: /go to api documentation/i })
        await expect(apiDocs).toHaveAttribute('target', '_blank')
        await expect(apiDocs).toHaveAttribute('href', /\/documentation\//)

        // Topbar internal links open in a new tab on Ctrl+click without changing current tab
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('link', { name: /go to archive explorer/i }),
            /\/archive-explorer/
        )
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('link', { name: /go to cart/i }),
            /\/cart/
        )
        expect(page.url()).toContain('/search')

        // Navigation Drawer internal links open in a new tab on Ctrl+click
        await page.getByRole('button', { name: 'navigation' }).click()
        const browseArchive = page.getByRole('link', { name: 'Browse Archive' })
        await expect(browseArchive).not.toHaveAttribute('target', '__blank')
        await expectPopupOnCtrlClick(page, browseArchive, /\/archive-explorer/)
        expect(page.url()).toContain('/search')
    })

    test('Cart empty state, active segment, back button, folder, query, regex, and alternatives support Ctrl+click', async ({
        page,
    }) => {
        await page.route(/_search/, (route) =>
            route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ hits: { total: { value: 0 }, hits: [] } }),
            })
        )

        // Empty state buttons are native links
        await page.goto('/cart', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('link', { name: 'search images button' }),
            /\/search/
        )
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('link', { name: 'Archive Explorer', exact: true }),
            /\/archive-explorer/
        )

        // Active Cart segment duplicates tab on Ctrl+click
        const activeCartTab = page.getByRole('link', { name: /^Cart\b/ })
        await expect(activeCartTab).toHaveAttribute('aria-current', 'page')
        await expectPopupOnCtrlClick(page, activeCartTab, /\/cart/)

        // Back button opens Search in a new tab on Ctrl+click
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('button', { name: 'return' }),
            /\/search/
        )

        // Seed folder, saved query, saved regex, and product items
        await page.evaluate(
            ({ folderUri, recordUri }) => {
                localStorage.setItem(
                    'ATLAS_CART',
                    JSON.stringify([
                        {
                            type: 'directory',
                            item: { uri: folderUri, size: 0 },
                            checked: true,
                        },
                        {
                            type: 'query',
                            item: {
                                query: {
                                    bool: {
                                        must: [{ term: { 'gather.common.mission': 'Mars 2020' } }],
                                    },
                                },
                                total: 5,
                            },
                            checked: true,
                        },
                        {
                            type: 'regex',
                            item: {
                                query: {
                                    bool: {
                                        must: [{ regexp: { uri: { value: '.*NAVCAM.*', case_insensitive: true } } }],
                                    },
                                },
                                total: 3,
                            },
                            checked: true,
                        },
                        {
                            type: 'image',
                            item: {
                                uri: recordUri,
                                release_id: '1',
                                related: {
                                    src: { uri: recordUri, size: 1024 },
                                    browse: { uri: `${recordUri}.png` },
                                    label: { uri: `${recordUri}.xml` },
                                },
                            },
                            checked: true,
                        },
                    ])
                )
            },
            { folderUri: FOLDER_URI, recordUri: RECORD_URI }
        )

        await page.goto('/cart', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        // Folder "Open folder in Archive Explorer"
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('link', { name: 'Open folder in Archive Explorer' }),
            /\/archive-explorer\?uri=/
        )

        // Saved query "Open query in Search"
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('link', { name: 'Open query in Search' }),
            /\/search\?.*mission=/
        )

        // Saved regex opens the dedicated page in a new tab without leaving Cart.
        const [regexPopup] = await Promise.all([
            page.context().waitForEvent('page'),
            page
                .getByRole('link', { name: 'Open regex', exact: true })
                .click({ modifiers: ['Control'] }),
        ])
        await expect(regexPopup).toHaveURL(url => url.pathname === '/regex-search' &&
            url.searchParams.get('pattern') === 'atlas:.*NAVCAM.*' && url.searchParams.get('from') === 'cart')
        await expect(regexPopup.getByLabel('URI pattern (custom)')).toHaveValue('.*NAVCAM.*')
        await expect(page).toHaveURL(/\/cart$/)
        await regexPopup.close()

        // Item Details "Open alternatives" menu items have href and support Ctrl+click
        const productCard = page.locator('[cart-index="3"]')
        await productCard.getByRole('button', { name: 'Item details' }).click()
        const dialog = page.getByRole('dialog')
        await dialog.getByRole('button', { name: 'Open alternatives' }).click()
        const containingFolder = page.getByRole('menuitem', {
            name: 'Open containing folder in Archive Explorer',
        })
        await expect(containingFolder).toHaveAttribute('href', /\/archive-explorer\?uri=/)
        await expectPopupOnCtrlClick(page, containingFolder, /\/archive-explorer\?uri=/)
    })

    test('Record header Archive Explorer, Back button, and version dropdown support Ctrl+click', async ({
        page,
    }) => {
        await page.route(/_search/, (route) => {
            const body = route.request().postData() || ''
            const hits = body.includes('lidvid')
                ? [mockRecordHit(RECORD_V2_URI, '2.0'), mockRecordHit(RECORD_URI, '1.0')]
                : [mockRecordHit(RECORD_URI, '1.0')]
            route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ hits: { total: { value: hits.length }, hits } }),
            })
        })

        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        const firstResult = page.locator('[result-id]').first()
        await expect(firstResult).toBeVisible({ timeout: 10000 })
        await firstResult.click()
        await expect(page).toHaveURL(/\/record\?uri=/, { timeout: 10000 })

        // Record header "Archive Explorer" link
        const archiveLink = page.getByRole('link', { name: 'open record in archive explorer' })
        await expect(archiveLink).toBeVisible({ timeout: 10000 })
        await expectPopupOnCtrlClick(page, archiveLink, /\/archive-explorer\?uri=/)

        // Record Back breadcrumb opens Search in new tab on Ctrl+click
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('button', { name: 'back to results' }),
            /\/search/
        )

        // Version dropdown Ctrl+click opens the other version in a new tab without switching this tab
        const versionSelect = page.getByLabel('record version').locator('[role="combobox"]')
        await expect(versionSelect).toBeVisible({ timeout: 10000 })
        await versionSelect.click()
        await expectPopupOnCtrlClick(
            page,
            page.getByRole('option', { name: '2.0' }),
            new RegExp(`/record\\?uri=${encodeURIComponent(RECORD_V2_URI).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|navcam_001_v2\\.img`)
        )
        expect(page.url()).toContain('navcam_001.img')
        expect(page.url()).not.toContain('navcam_001_v2.img')
    })

    test('Archive Explorer column rows open deep-link URL in new tab on Ctrl+click', async ({
        page,
    }) => {
        await page.route(/_search/, (route) => {
            const body = route.request().postData() || ''
            if (body.includes('"aggs"')) {
                return route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        hits: { total: { value: 1 }, hits: [] },
                        aggregations: {
                            0: {
                                buckets: [{ key: 'Mars 2020', doc_count: 10 }],
                            },
                        },
                    }),
                })
            }
            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ hits: { total: { value: 0 }, hits: [] } }),
            })
        })

        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const missionRow = page.locator('li').filter({ hasText: 'Mars 2020' }).first()
        await expect(missionRow).toBeVisible({ timeout: 10000 })
        await expectPopupOnCtrlClick(page, missionRow, /\/archive-explorer\?mission=Mars%2020/)
        expect(page.url()).not.toContain('mission=Mars')
    })
})
