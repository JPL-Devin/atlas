import { test, expect } from '@playwright/test'
import { waitForAppReady, filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * localStorage corruption recovery.
 *
 * `src/core/redux/store/initial.js` wraps the JSON.parse of
 * `localStorage.ATLAS_CART` in a try/catch and falls back to `[]` on
 * failure. It also normalizes the result to an array if the parsed
 * value is not one. We verify both fallback paths:
 *
 *   1. Malformed JSON ("{not json") -> empty cart, no white-screen.
 *   2. Valid JSON but wrong shape (a string, a number, an object)
 *      -> empty cart, no white-screen.
 *
 * The user-visible regression is "I had a cart yesterday, the SPA
 * crashed and now I can't even reach /cart".
 */

const CORRUPTION_CASES = [
    { name: 'malformed JSON', value: '{not json at all' },
    { name: 'JSON string (not array)', value: '"a string"' },
    { name: 'JSON number (not array)', value: '42' },
    { name: 'JSON object (not array)', value: '{"foo":"bar"}' },
]

test.describe('Cart - localStorage corruption recovery', () => {
    for (const c of CORRUPTION_CASES) {
        test(`${c.name} in ATLAS_CART does not white-screen the SPA`, async ({
            page,
            context,
        }) => {
            const errors = []
            page.on('pageerror', (e) => errors.push(e.message))

            await context.addInitScript(
                ({ key, raw }) => {
                    // Set the raw string directly without re-encoding.
                    window.localStorage.setItem(key, raw)
                },
                { key: 'ATLAS_CART', raw: c.value },
            )

            await page.goto('/search', { waitUntil: 'domcontentloaded' })
            await waitForAppReady(page)

            // SPA shell rendered, no white screen, navigation works.
            await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()

            // Cart is empty (badge is empty / not rendered as digit).
            // The Topbar Badge component hides the count when 0; we
            // can navigate to /cart and assert the empty-state message.
            await page.goto('/cart', { waitUntil: 'domcontentloaded' })
            await waitForAppReady(page)
            await expect(page.getByText("Your Cart's Empty", { exact: false })).toBeVisible({
                timeout: 10_000,
            })
            await expect(page.getByRole('alert')).toContainText('Some saved cart data could not be loaded.')

            // No critical JS errors fired during recovery.
            expect(filterCriticalJsErrors(errors)).toEqual([])
        })
    }

    test('malformed entries do not crash cart or history and valid entries are kept', async ({ page }) => {
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        await page.addInitScript(() => {
            localStorage.setItem('ATLAS_CART', JSON.stringify([
                { type: 'file', item: { uri: '/bundle/valid.img' } },
                { type: 'query', item: { images: 'wrong' } },
            ]))
            localStorage.setItem('atlas-download-history', JSON.stringify([{
                id: 'invalid', name: 'Invalid saved download', method: 'zip', filename: 'archive.zip', date: '2026-12-04',
                productKeys: ['src'], items: [{ type: 'file', item: { uri: 12345 } }],
            }]))
        })
        await page.goto('/cart?view=history')
        await expect(page.getByRole('heading', { name: 'Download history', exact: true })).toBeVisible()
        await expect(page.getByText('Invalid saved download')).toHaveCount(0)
        await page.getByRole('link', { name: 'Cart 1', exact: true }).click()
        await expect(page.getByRole('checkbox', { name: 'Select valid.img' })).toBeChecked()
        expect(filterCriticalJsErrors(errors)).toEqual([])
    })
})
