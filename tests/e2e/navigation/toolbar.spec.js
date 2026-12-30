import { test, expect } from '@playwright/test'

/**
 * Global shell controls.
 *
 * The left icon rail was removed; the navigation drawer trigger and
 * the Info action now live in the Topbar, and the search workspace
 * controls live in the results heading.
 */
test.describe('Topbar shell controls', () => {
    test('topbar exposes a navigation hamburger button', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
        await expect(page.getByRole('button', { name: 'navigation' })).toBeVisible()
    })

    test('the info button is the last icon on the right of the topbar', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
        const info = page.getByRole('button', { name: 'info button' })
        await expect(info).toBeVisible()

        const infoBox = await info.boundingBox()
        const cartBox = await page.getByRole('link', { name: /go to cart/i }).boundingBox()
        expect(infoBox.x).toBeGreaterThan(cartBox.x)
    })

    test('the removed rail controls are gone', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
        for (const name of [
            'filters panel',
            'Map Panel',
            'Results Panel',
            'Restart search',
            'help button',
            'options',
        ]) {
            await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
        }
    })

    test('the filters sidebar is always shown on desktop', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
        await expect(page.getByRole('button', { name: 'filters', exact: true })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'add filter' })).toBeVisible()
    })

    test('topbar exposes route navigation links to all main routes', async ({ page }) => {
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
        await expect(page.getByRole('link', { name: /go to image search/i })).toBeVisible()
        await expect(page.getByRole('link', { name: /go to archive explorer/i })).toBeVisible()
        await expect(page.getByRole('link', { name: /go to cart/i })).toBeVisible()
        await expect(page.getByRole('link', { name: /go to api documentation/i })).toBeVisible()
    })

    for (const width of [320, 360, 375, 390, 414]) {
        test(`mobile Atlas Topbar fits every control at ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 844 })
            await page.route(/_search/, route =>
                route.fulfill({ json: { hits: { total: { value: 0 }, hits: [] }, aggregations: {} } }))

            for (const [path, title] of [
                ['/regex-search', 'Regex Search'],
                ['/search', 'Image Search'],
                ['/archive-explorer', 'Archive Explorer'],
                ['/cart', 'Cart'],
            ]) {
                await test.step(path, async () => {
                    await page.goto(path)
                    const topbar = page.getByTestId('topbar')
                    const navigation = topbar.getByRole('button', { name: 'navigation', exact: true })
                    const pageTitle = topbar.getByText(title, { exact: true })
                    const switcherLinks = ['api documentation', 'image search', 'archive explorer', 'regex search', 'cart']
                    const icons = [
                        ...switcherLinks.map(name => topbar.getByRole('link', { name: 'go to ' + name, exact: true })),
                        topbar.getByRole('button', { name: 'info button', exact: true }),
                    ]
                    await page.evaluate(() => document.fonts.ready)
                    await expect(pageTitle).toBeVisible()
                    await expect(navigation).toBeInViewport({ ratio: 1 })
                    await expect(topbar.getByRole('img', { name: 'NASA logo' })).toBeInViewport({ ratio: 1 })
                    for (const icon of icons) {
                        await expect(icon).toBeInViewport({ ratio: 1 })
                        await expect(icon.locator('svg')).toBeInViewport({ ratio: 1 })
                    }
                    expect(await pageTitle.evaluate(el => {
                        const range = document.createRange()
                        range.selectNodeContents(el)
                        const textRight = range.getBoundingClientRect().right
                        let parent = el.parentElement
                        while (parent) {
                            if (getComputedStyle(parent).overflowX === 'hidden' &&
                                textRight > parent.getBoundingClientRect().right) {
                                return false
                            }
                            parent = parent.parentElement
                        }
                        return true
                    })).toBe(true)
                    expect(await topbar.evaluate(el => el.scrollWidth)).toBe(width)
                })
            }
        })
    }
})
