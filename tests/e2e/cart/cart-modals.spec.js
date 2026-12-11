import { test, expect } from '@playwright/test'
import { navigateToCart } from '../../helpers/atlas-helpers.js'

/**
 * Cart modal-lifecycle tests.
 *
 * The Cart items header exposes two destructive actions that confirm via
 * `RemoveFromCartModal`:
 *   - "Remove selected items"
 *   - "Empty cart"
 */

test.describe('Cart - Modals', () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('ATLAS_CART', JSON.stringify([
                { type: 'file', item: { uri: '/archive/test.xml' }, checked: true },
            ]))
        })
    })

    test('"empty cart" opens RemoveFromCart modal which can be cancelled', async ({ page }) => {
        await navigateToCart(page)

        const trigger = page.locator('[data-cart-header]').getByRole('button', { name: 'Empty cart' })

        await trigger.click()

        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()

        const noBtn = dialog.getByRole('button', { name: 'no button' })
        await expect(noBtn).toBeVisible()
        await noBtn.click()

        await expect(dialog).toBeHidden()
    })

    test('"remove selected items" modal shows yes/no actions', async ({ page }) => {
        await navigateToCart(page)

        const trigger = page.locator('[data-cart-header]').getByRole('button', { name: 'Remove selected items' })

        await trigger.click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()

        // The yes/no buttons are the canonical confirm/cancel affordances.
        await expect(dialog.getByRole('button', { name: 'yes button' })).toBeVisible()
        await expect(dialog.getByRole('button', { name: 'no button' })).toBeVisible()

        await page.keyboard.press('Escape')
    })

    test('actions share the Cart items title row on desktop and mobile and stay off History', async ({ page }) => {
        await navigateToCart(page)
        await expect(page.getByRole('heading', { name: 'Bulk Download Cart', exact: true })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'return', exact: true })).toBeVisible()
        const heading = page.getByRole('heading', { name: 'Cart items' })
        const actions = page.getByRole('group', { name: 'Cart actions' })
        for (const width of [1440, 390]) {
            await page.setViewportSize({ width, height: 850 })
            const [title, buttons] = await Promise.all([heading.boundingBox(), actions.boundingBox()])
            expect(title.x + title.width).toBeLessThan(buttons.x)
            expect(Math.abs(title.y + title.height / 2 - buttons.y - buttons.height / 2)).toBeLessThan(1)
            expect(buttons.x + buttons.width).toBeLessThan(width)
        }
        await page.getByRole('navigation', { name: 'Cart and download history' }).getByRole('link', { name: /^History/ }).click()
        await expect(actions).toBeHidden()
        await expect(page.getByRole('heading', { name: 'Download history', exact: true })).toBeVisible()
    })
})
