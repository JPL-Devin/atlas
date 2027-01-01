import fs from 'fs'
import path from 'path'
import { test, expect } from '@playwright/test'
import { waitForAppReady } from '../../helpers/atlas-helpers.js'

/**
 * Keyboard focus must be visible (WCAG 2.4.7): one shared ring, and controls
 * that are hidden until hover have to appear when they take focus.
 *
 * Every `_search` call is mocked. Controls are focused with the keyboard and
 * nothing here activates a download or add-to-cart control.
 */

const MAPPING_URL = 'https://pds-imaging.jpl.nasa.gov/api/search/atlas/_mapping'
const SOLAR_LONGITUDE = 'gather.lighting_geometry.solar_longitude'
const ACCENT = 'rgb(28, 103, 227)'

const cassini = JSON.parse(
    fs.readFileSync(path.resolve('tests/fixtures/records/cassini-iss.json'), 'utf8')
)

const routeSearch = async (page, source = cassini, count = 6) => {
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
            if (key.endsWith('__missing')) {
                aggregations[key] = { doc_count: 0 }
            } else {
                aggregations[key] = { buckets: [{ key: 'cassini', doc_count: 100 }] }
            }
        })
        const size = Math.min(body.size || 0, count)
        await route.fulfill({
            json: {
                took: 1,
                timed_out: false,
                hits: {
                    total: { value: count, relation: 'eq' },
                    max_score: null,
                    hits: Array.from({ length: size }, (_, i) => ({
                        _index: 'atlas',
                        _id: `record-${i}`,
                        _score: null,
                        _source: source,
                    })),
                },
                aggregations,
            },
        })
    })
}

const routeArchive = (page) =>
    page.route(/_search/, async (route) => {
        const body = route.request().postDataJSON() || {}
        const aggKeys = Object.keys(body.aggs || {})
        let json = {
            hits: { total: { value: 1 }, hits: [] },
            aggregations: { 0: { buckets: [{ key: 'cassini', doc_count: 100 }] } },
        }
        if (body.size > 1) {
            json = {
                hits: {
                    total: { value: 2 },
                    hits: ['aareadme.txt', 'errata.txt'].map((name) => ({
                        _source: {
                            uri: `atlas:pds3:cassini:iss:coiss_2001:/${name}`,
                            archive: { name, is_directory: false, size: 4096, fs_type: 'file' },
                        },
                    })),
                },
            }
        } else if (aggKeys.includes('1') || aggKeys.includes('1_a')) {
            json = {
                hits: {
                    total: { value: 1 },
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
                aggregations: { 1: { buckets: [{ key: 'coiss_2001', doc_count: 1 }] } },
            }
        }
        await route.fulfill({ json })
    })

// Focus the way a keyboard user would: after a key press, so `:focus-visible` applies.
// The filter's expand control, found through its info button
const filterHeader = (page, infoName) =>
    page
        .getByRole('button', { name: infoName })
        .first()
        .locator('xpath=ancestor::*[contains(@class, "MuiAccordion-root")][1]')
        .locator('[aria-expanded]')
        .first()

const keyboardFocus = async (page, locator) => {
    await page.keyboard.press('Shift')
    await locator.focus()
    await expect(locator).toBeFocused()
}

const outline = (locator) =>
    locator.evaluate((element) => {
        const style = getComputedStyle(element)
        return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`
    })

// Opacity as painted: the product of the element's and its ancestors' opacity.
const paintedOpacity = (locator) =>
    locator.evaluate((element) => {
        let opacity = 1
        for (let node = element; node; node = node.parentElement) {
            opacity *= Number(getComputedStyle(node).opacity)
        }
        return opacity
    })

// Smallest side of the area that hit-tests to the control, bounding box or `::after` overlay.
const targetSize = (locator) =>
    locator.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const after = getComputedStyle(element, '::after')
        const overlay =
            after.content === 'none' ? [0, 0] : [parseFloat(after.width), parseFloat(after.height)]
        return Math.min(Math.max(box.width, overlay[0] || 0), Math.max(box.height, overlay[1] || 0))
    })

const capture = async (target, name, options = {}) => {
    if (process.env.ATLAS_SCREENSHOT_DIR) {
        await target.screenshot({
            path: path.join(process.env.ATLAS_SCREENSHOT_DIR, name + '.png'),
            animations: 'disabled',
            ...options,
        })
    }
}

test.describe('Keyboard focus is visible', () => {
    test('topbar buttons, tabs and accordion headers share one focus ring (X-2, SH-9)', async ({
        page,
    }) => {
        await routeSearch(page)
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.locator('[result-id]').first()).toBeVisible({ timeout: 30_000 })

        const controls = {
            'topbar navigation': page.getByRole('button', { name: 'navigation', exact: true }),
            'topbar cart': page.getByRole('link', { name: /go to cart/i }),
            'results tab': page.getByRole('tab', { name: 'Table', exact: true }),
            'filter accordion header': filterHeader(page, /information about .* filter/),
        }
        for (const [name, control] of Object.entries(controls)) {
            await keyboardFocus(page, control)
            expect.soft(await outline(control), name).toBe(`solid 2px ${ACCENT}`)
            await capture(page, 'ring-' + name.replace(/ /g, '-'), {
                clip: { x: 0, y: 0, width: 1280, height: 200 },
            })
        }
    })

    test('a focused filter header control is the only thing outlined in its row', async ({
        page,
    }) => {
        await routeSearch(page)
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const info = page.getByRole('button', { name: /information about .* filter/ }).first()
        const title = filterHeader(page, /information about .* filter/)
        const row = title.locator(
            'xpath=ancestor::*[contains(@class, "MuiAccordionSummary-root")][1]'
        )
        for (const [name, control] of Object.entries({ title, info })) {
            await keyboardFocus(page, control)
            expect.soft(await outline(control), name).toBe(`solid 2px ${ACCENT}`)
            expect.soft(await outline(row), `row while ${name} is focused`).toMatch(/^none /)
            await capture(row, `filter-row-${name}-focus`)
        }
        // The open option search and its submit button are accent-filled, so their ring is white.
        await filterHeader(page, /information about .*mission filter/).click()
        const search = page.getByRole('button', { name: /^search .* options$/ }).first()
        await search.click()
        for (const control of [page.getByRole('button', { name: 'submit filter down' }), search]) {
            await keyboardFocus(page, control)
            expect.soft(await outline(control)).toBe('solid 2px rgb(255, 255, 255)')
        }
        await capture(
            search.locator('xpath=ancestor::*[contains(@class, "MuiAccordionSummary-root")][1]'),
            'filter-option-search-focus'
        )
    })

    test('grid result toolbar appears when a control in it is focused (SR-5)', async ({ page }) => {
        await routeSearch(page)
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const card = page.locator('[result-id]').first()
        await expect(card).toBeVisible({ timeout: 30_000 })
        const button = card.getByRole('button', { name: 'add to cart' })
        expect(await paintedOpacity(button), 'hidden until hover or focus').toBe(0)

        await keyboardFocus(page, button)
        await expect.poll(() => paintedOpacity(button)).toBe(1)
        expect(await outline(button)).toMatch(/^solid 2px /)
        await capture(card, 'grid-toolbar-focus')
    })

    test('Tab reaches the controls of a carted grid result and shows them (SR-5)', async ({
        page,
    }) => {
        const uri = 'atlas:pds3:cassini:iss:coiss_2001:/focus-visible.img'
        await routeSearch(page, { ...cassini, uri })
        await page.addInitScript((uri) => {
            localStorage.setItem(
                'ATLAS_CART',
                JSON.stringify([{ type: 'image', item: { uri, size: 0 }, checked: true }])
            )
        }, uri)
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const card = page.locator('[result-id]').first()
        await expect(card).toBeVisible({ timeout: 30_000 })
        const button = card.getByRole('button', { name: 'remove from cart' })
        const controls = card.locator('.ProductToolbarInner')
        const marker = card.locator('.ProductToolbarInCart')
        await expect(controls, 'only marked as carted').toHaveCSS('opacity', '0')
        await expect(marker).toHaveCSS('opacity', '1')

        await card.hover()
        await expect(controls).toHaveCSS('opacity', '1')
        await page.mouse.move(0, 0)
        await expect(controls).toHaveCSS('opacity', '0')

        await card.getByRole('link').focus()
        for (let i = 0; i < 3; i++) {
            await page.keyboard.press('Tab')
        }
        await expect(button).toBeFocused()
        await expect(controls).toHaveCSS('opacity', '1')
        await expect(marker).toHaveCSS('opacity', '0')
    })

    test('table sort buttons show on focus, are 24px and expose sort state (SR-8)', async ({
        page,
    }) => {
        await routeSearch(page)
        await page.goto('/search', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await page.getByRole('tab', { name: 'Table', exact: true }).click()

        const sort = page.getByRole('button', { name: /^sort .* column/ }).first()
        await expect(sort).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 })
        expect(
            await sort.getAttribute('aria-label'),
            'named by column label, not field path'
        ).not.toContain('.')
        expect(await paintedOpacity(sort), 'hidden until hover or focus').toBe(0)

        await keyboardFocus(page, sort)
        await expect.poll(() => paintedOpacity(sort)).toBe(1)
        expect(await outline(sort)).toBe(`solid 2px ${ACCENT}`)
        expect(await targetSize(sort)).toBeGreaterThanOrEqual(24)
        await capture(page, 'table-sort-focus', {
            clip: { x: 300, y: 80, width: 700, height: 120 },
        })

        await page.keyboard.press('Enter')
        const sorted = page.locator('.tableViewSortButton[aria-pressed="true"]')
        await expect(sorted).toHaveCount(1)
        await expect(sorted).toHaveAttribute('aria-label', /, sorted (ascending|descending)$/)
    })

    test('range slider thumb shows the focus ring (SF-6)', async ({ page }) => {
        await routeSearch(page)
        await page.goto(`/search?${SOLAR_LONGITUDE}=0_to_100`, { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const header = filterHeader(page, 'information about solar_longitude filter')
        await expect(header).toBeVisible({ timeout: 30_000 })
        if ((await header.getAttribute('aria-expanded')) !== 'true') {
            await header.click()
        }

        const slider = page.getByRole('slider').first()
        await keyboardFocus(page, slider)
        const thumb = slider.locator('xpath=ancestor::*[contains(@class, "MuiSlider-thumb")][1]')
        expect(await outline(thumb)).toBe(`solid 2px ${ACCENT}`)
        await capture(
            thumb.locator('xpath=ancestor::*[contains(@class, "MuiSlider-root")][1]'),
            'slider-thumb-focus'
        )
    })

    test('record copy buttons show on focus with a 24px target; viewer shows a ring (R-9, R-6)', async ({
        page,
    }) => {
        await routeSearch(page, cassini, 1)
        // The viewer needs a browse image; do not depend on the live archive for it.
        await page.route(/\/browse\/.*\.jpeg/, (route) =>
            route.fulfill({
                contentType: 'image/png',
                headers: { 'access-control-allow-origin': '*' },
                body: Buffer.from(
                    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
                    'base64'
                ),
            })
        )
        await page.goto(`/record?uri=${encodeURIComponent(cassini.uri)}`, {
            waitUntil: 'domcontentloaded',
        })
        await waitForAppReady(page)

        const rowCopy = page.getByRole('button', { name: /^copy (?!record|label|link)/ }).first()
        await expect(rowCopy).toBeAttached({ timeout: 30_000 })
        expect(await paintedOpacity(rowCopy), 'hidden until hover or focus').toBe(0)
        await keyboardFocus(page, rowCopy)
        await expect.poll(() => paintedOpacity(rowCopy)).toBe(1)
        expect(await outline(rowCopy)).toBe(`solid 2px ${ACCENT}`)
        expect(await targetSize(rowCopy)).toBeGreaterThanOrEqual(24)
        await capture(rowCopy.locator('xpath=ancestor::*[3]'), 'record-row-copy-focus')

        const captionCopy = page.getByRole('button', { name: 'copy record caption' })
        expect(await targetSize(captionCopy)).toBeGreaterThanOrEqual(24)

        // An empty filter has nothing to clear, so its clear button is not a tab stop.
        const clear = page.getByRole('button', { name: 'clear field filter', includeHidden: true })
        await expect(clear).toBeHidden()
        await page.getByLabel('filter record fields').fill('target')
        await expect(clear).toBeVisible()
        await keyboardFocus(page, clear)
        await page.keyboard.press('Enter')
        await expect(clear).toBeHidden()
        await expect(page.getByLabel('filter record fields')).toBeFocused()

        const canvas = page.locator('#openSeadragon .openseadragon-canvas[tabindex="0"]').first()
        await expect(canvas).toBeAttached({ timeout: 30_000 })
        await keyboardFocus(page, canvas)
        const ring = await canvas.evaluate((element) => {
            const after = getComputedStyle(element, '::after')
            return `${after.borderTopStyle} ${after.borderTopWidth} ${after.borderTopColor}`
        })
        expect(ring).toBe(`solid 2px ${ACCENT}`)
        await capture(page, 'record-viewer-focus')
    })

    test('Archive Explorer row actions appear when focused (AE-3)', async ({ page }) => {
        await routeArchive(page)
        await page.goto('/archive-explorer', { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await page.getByText('Cassini', { exact: true }).click()

        await page.mouse.move(0, 0)
        const action = page
            .locator('.listItemButtons')
            .last()
            .getByRole('button', { name: 'add to cart', exact: true })
        await expect(action).toBeAttached({ timeout: 30_000 })
        expect(await paintedOpacity(action), 'hidden until hover or focus').toBe(0)

        const rowName = page.locator('[data-filex-row]:not([aria-current])').first()
        await keyboardFocus(page, rowName)
        expect(await outline(rowName), 'row name').toBe(`solid 2px ${ACCENT}`)
        await capture(rowName.locator('xpath=ancestor::li[1]'), 'archive-row-name-focus')
        // The open row has the accent background, so its ring is white instead.
        const activeRowName = page.locator('[data-filex-row][aria-current="true"]').first()
        await keyboardFocus(page, activeRowName)
        expect(await outline(activeRowName), 'active row name').toBe('solid 2px rgb(255, 255, 255)')
        await capture(
            activeRowName.locator('xpath=ancestor::li[1]'),
            'archive-active-row-name-focus'
        )

        await keyboardFocus(page, action)
        await expect.poll(() => paintedOpacity(action)).toBe(1)
        expect(await outline(action)).toMatch(/^solid 2px /)
        await capture(action.locator('xpath=ancestor::li[1]'), 'archive-row-action-focus')
    })
})
