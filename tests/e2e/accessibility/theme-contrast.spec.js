import path from 'path'
import { test, expect } from '@playwright/test'
import { waitForAppReady } from '../../helpers/atlas-helpers.js'

/**
 * Colour-contrast regressions for controls that used to be invisible or
 * below WCAG 1.4.3 (text, 4.5:1) / 1.4.11 (non-text, 3:1).
 *
 * Every `_search` call is mocked. Nothing here clicks a download or
 * add-to-cart control.
 */

const MISSION = 'gather.common.mission'
const MAPPING_URL = 'https://pds-imaging.jpl.nasa.gov/api/search/atlas/_mapping'

const routeSearch = async (page) => {
    await page.route(/_mapping/, async (route) => {
        const response = await route.fetch({ url: MAPPING_URL })
        await route.fulfill({
            response,
            headers: { ...response.headers(), 'access-control-allow-origin': '*' },
        })
    })
    await page.route(/_search/, async (route) => {
        const body = route.request().postDataJSON() || {}
        const aggregations = {}
        Object.keys(body.aggs || {}).forEach((key) => {
            if (key.endsWith('__missing')) {aggregations[key] = { doc_count: 0 }}
            else if (key === '_activeMissions' || key === '_geoGrid') {aggregations[key] = { buckets: [] }}
            else
                {aggregations[key] = {
                    buckets: [
                        { key: 'mars_2020', doc_count: 100 },
                        { key: 'cassini', doc_count: 0 },
                    ],
                }}
        })
        await route.fulfill({
            json: {
                took: 1,
                timed_out: false,
                hits: { total: { value: 0, relation: 'eq' }, max_score: null, hits: [] },
                aggregations,
            },
        })
    })
}

// Contrast of an element's colour (CSS `property`) against what is painted
// behind it, with ancestor opacity and translucent backgrounds composited.
// `against` measures against another element's background (thumb vs track).
const contrast = (locator, property = 'color', against) =>
    locator.evaluate(
        (element, { property, against }) => {
            const parse = (value) => {
                const parts = (value.match(/[\d.]+/g) || []).map(Number)
                return { rgb: parts.slice(0, 3), alpha: parts.length > 3 ? parts[3] : 1 }
            }
            const over = (top, alpha, bottom) => top.map((v, i) => v * alpha + bottom[i] * (1 - alpha))
            const backdrop = (start) => {
                const layers = []
                for (let node = start; node; node = node.parentElement) {
                    const { rgb, alpha } = parse(getComputedStyle(node).backgroundColor)
                    if (alpha > 0) {layers.push({ rgb, alpha })}
                    if (alpha === 1) {break}
                }
                return layers.reduceRight((below, layer) => over(layer.rgb, layer.alpha, below), [255, 255, 255])
            }
            const luminance = (rgb) => {
                const [r, g, b] = rgb.map((v) => {
                    const c = v / 255
                    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
                })
                return 0.2126 * r + 0.7152 * g + 0.0722 * b
            }
            const other = against ? document.querySelector(against) : null
            const behind = backdrop(other || (property === 'color' ? element : element.parentElement))
            let opacity = 1
            for (let node = element; node; node = node.parentElement) {opacity *= Number(getComputedStyle(node).opacity)}
            const { rgb, alpha } = parse(getComputedStyle(element)[property])
            const [a, b] = [luminance(over(rgb, alpha * opacity, behind)), luminance(behind)]
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
        },
        { property, against }
    )

const capture = async (target, name) => {
    if (process.env.ATLAS_SCREENSHOT_DIR) {
        await target.screenshot({ path: path.join(process.env.ATLAS_SCREENSHOT_DIR, name + '.png'), animations: 'disabled' })
    }
}

const accordionHeaderFor = (page, fieldName) =>
    page
        .getByRole('button', { name: `information about ${fieldName} filter` })
        .locator('xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]')
        .locator('[aria-expanded]')
        .first()

test.describe('Theme colour and contrast', () => {
    test('empty cart shows a visible Archive Explorer link (X-1, C-1)', async ({ page }) => {
        await page.addInitScript(() => localStorage.removeItem('ATLAS_CART'))
        await page.goto('/cart')
        const link = page.getByRole('link', { name: 'Archive Explorer', exact: true })
        await expect(link).toBeVisible()
        await capture(link.locator('xpath=ancestor::div[2]'), 'cart-empty')
        // Colours settle after the page's entry transition.
        await expect.poll(() => contrast(link)).toBeGreaterThanOrEqual(4.5)
        await expect.poll(() => contrast(link, 'borderTopColor')).toBeGreaterThanOrEqual(3)
    })

    test('cart layout switch keeps a visible thumb when off and on (C-4)', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 850 })
        await page.addInitScript(() => {
            localStorage.setItem('ATLAS_CART', JSON.stringify([
                { type: 'query', checked: true, item: { query: { match_all: {} }, total: 20, related: { src: { count: 20 } } } },
                { type: 'image', checked: true, item: { uri: '/bundle/a.img', related: { src: { size: 1024 }, browse: { uri: '/bundle/a.jpg' } } } },
            ]))
        })
        await page.goto('/cart')
        await page.getByRole('checkbox', { name: 'Primary Product / File' }).check()
        await page.getByRole('radio', { name: /^ZIP/ }).check()
        const input = page.getByRole('switch', { name: 'Flat folder per cart item' })
        const root = input.locator('xpath=ancestor::*[contains(@class, "MuiSwitch-root")][1]')
        const thumb = root.locator('.MuiSwitch-thumb')
        const track = root.locator('.MuiSwitch-track')
        const row = root.locator('xpath=ancestor::label[1]')
        await track.evaluate((element) => element.setAttribute('data-contrast-track', ''))

        for (const state of ['off', 'on']) {
            if (state === 'on') {await input.check()}
            await page.mouse.move(0, 0)
            await capture(row, `cart-switch-${state}`)
            expect.soft(await contrast(thumb, 'backgroundColor', '[data-contrast-track]'), `thumb on track, ${state}`).toBeGreaterThanOrEqual(3)
            expect.soft(await contrast(track, 'backgroundColor'), `track on row, ${state}`).toBeGreaterThanOrEqual(3)
        }
        const onColour = await track.evaluate((element) => getComputedStyle(element).backgroundColor)
        await input.uncheck()
        await expect(track).not.toHaveCSS('background-color', onColour)
    })

    test('topbar icons meet 3:1 when inactive and active (SH-8)', async ({ page }) => {
        await routeSearch(page)
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        const cart = page.locator('[aria-label="go to cart"]')
        const active = page.locator('[aria-label="go to image search"]')
        await expect(cart).toBeVisible()
        await page.mouse.move(0, 0)
        await capture(cart.locator('xpath=ancestor::div[1]'), 'topbar')
        expect(await contrast(cart)).toBeGreaterThanOrEqual(3)
        expect(await contrast(page.getByRole('button', { name: 'info button' }))).toBeGreaterThanOrEqual(3)
        await expect(active).toBeVisible()
        expect(await contrast(active)).toBeGreaterThanOrEqual(3)
        expect(await contrast(active, 'borderBottomColor')).toBeGreaterThanOrEqual(3)
    })

    test('filter list text, null toggle and selection badge meet 4.5:1 (SF-10)', async ({ page }) => {
        await routeSearch(page)
        await page.goto(`/search?${MISSION}=mars_2020`, { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const header = accordionHeaderFor(page, 'mission')
        await header.click()
        const region = header.locator('xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]')
        const row = region.locator('li').filter({ hasText: 'Mars 2020' }).first()
        const zeroRow = region.locator('li').filter({ hasText: '(0)' }).first()
        const footer = region.locator('label').filter({ hasText: 'Match null' })
        await expect(row).toBeVisible({ timeout: 15_000 })
        await expect(footer).toBeVisible()
        await page.mouse.move(0, 0)
        await capture(region, 'filter-list')

        expect(await contrast(row.getByText('(100)')), 'option count').toBeGreaterThanOrEqual(4.5)
        expect(await contrast(zeroRow.locator('div').first()), 'zero-count name').toBeGreaterThanOrEqual(4.5)
        expect(await contrast(zeroRow.getByText('(0)')), 'zero-count count').toBeGreaterThanOrEqual(4.5)
        expect(await contrast(footer.getByText('Match null')), 'null label').toBeGreaterThanOrEqual(4.5)
        expect(await contrast(footer.getByText('(0)')), 'null count').toBeGreaterThanOrEqual(4.5)
        expect(await contrast(region.locator('.MuiBadge-badge').first()), 'selection badge').toBeGreaterThanOrEqual(4.5)
    })

    test('filter date error and advanced editor comments meet contrast (SF-10)', async ({ page }) => {
        await routeSearch(page)
        await page.goto(
            '/search?gather.time.start_time=2026-04-02T09:00:00.000Z_to_2026-04-02T05:00:00.000Z',
            { waitUntil: 'domcontentloaded' }
        )
        await waitForAppReady(page)

        await accordionHeaderFor(page, 'start_time').click()
        const error = page.getByText('Start Date occurs after End Date!')
        await expect(error).toBeVisible({ timeout: 15_000 })
        await capture(error, 'filter-date-error')
        expect(await contrast(error), 'date order error').toBeGreaterThanOrEqual(4.5)

        const addButton = page.getByRole('button', { name: 'add filter' })
        await addButton.locator('xpath=following::button[@aria-label="menu"][1]').click()
        await page.getByRole('menuitem', { name: /advanced filters/i }).click()
        await page.keyboard.press('Escape')
        const comment = page.locator('.cm-comment').first()
        await expect(comment).toBeVisible({ timeout: 10_000 })
        await capture(page.locator('.CodeMirror').first(), 'filter-advanced-comment')
        // The editor re-renders its lines while it settles.
        await expect.poll(() => contrast(comment).catch(() => 0), { message: 'advanced editor comment' }).toBeGreaterThanOrEqual(4.5)
    })
})
