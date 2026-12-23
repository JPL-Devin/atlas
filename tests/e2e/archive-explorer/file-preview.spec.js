import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * Archive Explorer - column items expose quick-download / add-to-cart.
 *
 * `column-drilling.spec.js` covers Mission -> Bundle navigation. This
 * spec drills one level deeper: after the second column populates,
 * each item should expose two affordances - "quick download" and
 * "add to cart" (per Columns.js lines 1240 & 1439). These are the
 * regression surfaces a user notices first when the per-item
 * affordances disappear.
 *
 * Per the bulk-download rule, we only assert the buttons are visible
 * and reachable. We never click "quick download" because it would
 * trigger a real transfer.
 *
 * Drilling depends on the upstream PDS API. If the second column
 * never populates within the budget, the test gracefully self-skips.
 */

const COLUMN_WAIT_MS = 20_000
const KNOWN_MISSION = 'Mars 2020'

test('selected file retains the Archive Explorer properties and product actions', async ({ page }) => {
    const root = 'atlas:pds4:mars_2020:perseverance:/'
    const bundle = { uri: root + 'fixture_bundle', name: 'fixture_bundle', fs_type: 'directory', pds_standard: 'pds4' }
    const file = { uri: bundle.uri + '/collection.xml', name: 'collection.xml', fs_type: 'file', size: 10044, instrument: 'cachecam' }
    const hit = (archive) => ({ _source: { uri: archive.uri, archive } })
    await page.route('**/_mapping', (route) => route.fulfill({ json: { atlas: { mappings: { properties: {} } } } }))
    await page.route(/_search/, (route) => {
        const body = route.request().postDataJSON()
        const aggs = body.aggs || {}
        const aggregations = Object.fromEntries(Object.entries(aggs).map(([key, agg]) => [
            key,
            { buckets: agg.terms.field.endsWith('mission') ? [{ key: 'mars_2020', doc_count: 1 }] :
                agg.terms.field.endsWith('bundle_id') ? [{ key: bundle.name, doc_count: 1 }] : [] },
        ]))
        const related = body.query?.bool?.must?.some((clause) => clause.exists?.field === 'gather.common')
        const hits = related ? [] : [hit(Object.keys(aggs).length ? bundle : file)]
        return route.fulfill({ json: { aggregations, hits: { total: { value: hits.length }, hits } } })
    })
    await page.goto('/archive-explorer')
    await page.locator('li', { hasText: KNOWN_MISSION }).first().click()
    await page.locator('li', { hasText: bundle.name }).first().click()
    await page.getByText(file.name, { exact: true }).first().click()
    await expect(page.getByRole('heading', { name: file.name, exact: true })).toBeVisible()
    await expect(page.getByText('Properties', { exact: true })).toBeVisible()
    await expect(page.getByText('cachecam', { exact: true })).toBeVisible()
    await expect(page.getByText(/CacheCam is used inside the sample caching system/)).toBeVisible()
    await expect(page.locator('.InstrumentBlurbCard')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    const actions = page.getByLabel('product actions', { exact: true })
    await expect(actions.getByRole('button', { name: 'view', exact: true })).toBeDisabled()
    await expect(actions.getByRole('link', { name: 'open', exact: true })).toHaveAttribute('target', '_blank')
    await expect(actions.getByRole('button', { name: 'quick download', exact: true })).toBeEnabled()
    await expect(actions.getByRole('button', { name: 'add to cart', exact: true })).toBeEnabled()
})

test.describe('Archive Explorer - per-item affordances', () => {
    test('items in the bundles/volumes column expose "add to cart" affordance (NOT clicked)', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))

        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const mars = page.locator('li', { hasText: KNOWN_MISSION }).first()
        try {
            await mars.waitFor({ state: 'visible', timeout: COLUMN_WAIT_MS })
        } catch {
            test.skip(true, 'Missions column never populated — API likely down.')
        }
        await mars.click()

        // Wait for the second column heading to render.
        const bundlesHeader = page.getByRole('heading', { name: 'Bundles(PDS4)' })
        const volumesHeader = page.getByRole('heading', { name: 'Volumes(PDS3)' })
        try {
            await expect(bundlesHeader.or(volumesHeader).first()).toBeVisible({
                timeout: COLUMN_WAIT_MS,
            })
        } catch {
            test.skip(true, 'Second column never populated — API likely down.')
        }

        // The "add to cart" affordance is rendered on each item in
        // the second column. We only assert *some* exist.
        const addToCart = page.getByRole('button', { name: 'add to cart', exact: true })
        await expect(addToCart.first()).toBeVisible({ timeout: COLUMN_WAIT_MS })

        // Bulk-download rule: we deliberately do NOT click any
        // "quick download" button — those would trigger real bytes.
        const quickDownload = page.getByRole('button', { name: 'quick download' })
        // visibility-only assertion
        await expect(quickDownload.first()).toBeVisible({ timeout: COLUMN_WAIT_MS })

        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})
