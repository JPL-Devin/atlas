import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { filterCriticalJsErrors } from '../../helpers/atlas-helpers.js'

/**
 * Record viewer accessibility: the 3D model viewer (name, keyboard
 * controls, announced loading/error state, shared failure block) and the
 * image viewer (one tab stop, controls kept in fullscreen).
 *
 * Everything is mocked: the record lookup, the data service's
 * `?output=url` redirect lookup, and the asset bytes.
 */

const MODEL_URI = 'atlas:pds4:mock:rover:/mesh/model_0001.obj'
const TEXTURE_URI = 'atlas:pds4:mock:rover:/mesh/model_0001.png'
const IMAGE_URI = 'atlas:pds4:mock:rover:/data/image_0001.IMG'
const BROWSE_URI = 'atlas:pds4:mock:rover:/browse/image_0001.png'
const ASSET_HOST = 'https://assets.mock.test'

const CUBE_OBJ = [
    'v -1 -1 -1',
    'v 1 -1 -1',
    'v 1 1 -1',
    'v -1 1 -1',
    'v -1 -1 1',
    'v 1 -1 1',
    'v 1 1 1',
    'v -1 1 1',
    'vt 0 0',
    'vt 1 0',
    'vt 1 1',
    'vt 0 1',
    'f 1/1 2/2 3/3 4/4',
    'f 5/1 6/2 7/3 8/4',
    'f 1/1 2/2 6/3 5/4',
    'f 2/1 3/2 7/3 6/4',
    'f 3/1 4/2 8/3 7/4',
    'f 4/1 1/2 5/3 8/4',
].join('\n')

const PNG_1PX = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
)

const HITS = {
    [MODEL_URI]: {
        uri: MODEL_URI,
        gather: { pds_archive: { related: { supplemental: [TEXTURE_URI] } } },
    },
    [IMAGE_URI]: {
        uri: IMAGE_URI,
        gather: { pds_archive: { related: { browse: { uri: BROWSE_URI } } } },
    },
}

async function mockRecord(page, { modelStatus = 200, modelDelay = 0 } = {}) {
    await page.route(/_search/, async (route) => {
        const query = route.request().postData() || ''
        const uri = Object.keys(HITS).find((u) => query.includes(u))
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                hits: {
                    total: { value: uri ? 1 : 0 },
                    hits: uri ? [{ _id: uri, _source: HITS[uri] }] : [],
                },
            }),
        })
    })
    // The data service: `?output=url` resolves the redirect, otherwise bytes.
    await page.route(/\/data\/atlas:pds4:mock:/, async (route) => {
        const url = new URL(route.request().url())
        const file = url.pathname.split('/').pop().split('::')[0]
        if (url.searchParams.get('output') === 'url') {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                headers: { 'access-control-allow-origin': '*' },
                body: JSON.stringify({ url: `${ASSET_HOST}/${file}` }),
            })
        } else if (file.endsWith('.png')) {
            await route.fulfill({
                status: 200,
                contentType: 'image/png',
                headers: { 'access-control-allow-origin': '*' },
                body: PNG_1PX,
            })
        } else {
            await route.fulfill({ status: 404, body: '' })
        }
    })
    await page.route(`${ASSET_HOST}/**`, async (route) => {
        const headers = { 'access-control-allow-origin': '*' }
        if (route.request().url().endsWith('.png')) {
            await route.fulfill({ status: 200, contentType: 'image/png', headers, body: PNG_1PX })
        } else if (modelStatus === 200) {
            if (modelDelay) {
                await new Promise((resolve) => setTimeout(resolve, modelDelay))
            }
            await route
                .fulfill({ status: 200, contentType: 'text/plain', headers, body: CUBE_OBJ })
                .catch(() => {})
        } else {
            await route.fulfill({ status: modelStatus, headers, body: '' })
        }
    })
}

const openRecord = (page, uri) =>
    page.goto(`/record?uri=${encodeURIComponent(uri)}`, { waitUntil: 'domcontentloaded' })

test.describe('/record - 3D model viewer accessibility', () => {
    test('the model has a name, an announced load state and keyboard-operable controls', async ({
        page,
    }) => {
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        await mockRecord(page)
        await openRecord(page, MODEL_URI)

        const model = page.getByRole('img', { name: '3D model of model_0001.obj' })
        await expect(model).toBeVisible({ timeout: 20_000 })
        await expect(page.getByRole('status').filter({ hasText: '3D model loaded' })).toHaveCount(
            1,
            { timeout: 20_000 }
        )

        const names = [
            'model view home',
            'model view rotate left',
            'model view rotate right',
            'model view tilt up',
            'model view tilt down',
            'model view zoom in',
            'model view zoom out',
        ]
        await expect(page.getByText('LOADING', { exact: true })).toHaveCount(0)
        for (const name of names) {
            await expect(page.getByRole('button', { name, exact: true })).toBeEnabled()
        }

        // Each control changes what is drawn, and Home restores the opening view.
        // Compare the part of the canvas clear of the overlaid buttons.
        const box = await model.boundingBox()
        const clip = { x: box.x + 80, y: box.y, width: box.width - 80, height: box.height }
        const frame = () => page.screenshot({ clip })
        let home = await frame()
        await expect
            .poll(async () => {
                const previous = home
                home = await frame()
                return home.equals(previous)
            })
            .toBe(true)
        for (const name of [
            'model view tilt down',
            'model view rotate right',
            'model view zoom in',
        ]) {
            const before = await frame()
            await page.getByRole('button', { name, exact: true }).focus()
            await page.keyboard.press('Enter')
            await expect.poll(async () => (await frame()).equals(before)).toBe(false)
        }
        await page.getByRole('button', { name: 'model view home', exact: true }).focus()
        await page.keyboard.press('Enter')
        await expect.poll(async () => (await frame()).equals(home)).toBe(true)

        const axe = await new AxeBuilder({ page })
            .include('canvas#three')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
        expect(axe.violations).toEqual([])
        expect(filterCriticalJsErrors(errors)).toEqual([])
    })

    test('a model that fails to load shows the shared "Preview unavailable" block', async ({
        page,
    }) => {
        await mockRecord(page, { modelStatus: 404 })
        await openRecord(page, MODEL_URI)

        const alert = page.getByRole('alert').filter({ hasText: 'Preview unavailable' })
        await expect(alert).toBeVisible({ timeout: 20_000 })
        await expect(alert).toContainText('The file could not be loaded for inline preview.')
        await expect(page.getByText('ERROR', { exact: true })).toHaveCount(0)
        await expect(page.locator('canvas#three')).toHaveCount(0)
    })

    test('the failure block is also shown in the stacked (narrow) layout', async ({ page }) => {
        await page.setViewportSize({ width: 800, height: 900 })
        await mockRecord(page, { modelStatus: 404 })
        await openRecord(page, MODEL_URI)

        await expect(
            page.getByRole('alert').filter({ hasText: 'Preview unavailable' })
        ).toBeVisible({ timeout: 20_000 })
    })
})

test.describe('/record - image viewer accessibility', () => {
    test('only the visible image buffer is a tab stop', async ({ page }) => {
        await mockRecord(page)
        await openRecord(page, IMAGE_URI)
        await expect(page.getByRole('button', { name: 'image view home' })).toBeVisible({
            timeout: 20_000,
        })

        const stops = page.locator('.openseadragon-canvas[tabindex="0"]')
        await expect(stops).toHaveCount(1)
        await expect(
            page.locator('[data-osd-slot] .openseadragon-canvas[tabindex="0"]')
        ).toHaveCount(1)
        expect(await page.locator('[data-osd-slot]').count()).toBe(2)
        const opacity = await stops.evaluate(
            (el) => getComputedStyle(el.closest('[data-osd-slot]')).opacity
        )
        expect(opacity).toBe('1')
    })

    test('fullscreen keeps the viewer controls and exposes its state', async ({ page }) => {
        await mockRecord(page)
        await openRecord(page, IMAGE_URI)

        const fullscreen = page.getByRole('button', { name: 'image view fullscreen' })
        await expect(fullscreen).toBeVisible({ timeout: 20_000 })
        await expect(fullscreen).toHaveAttribute('aria-pressed', 'false')

        await fullscreen.focus()
        await page.keyboard.press('Enter')
        await expect(fullscreen).toHaveAttribute('aria-pressed', 'true')

        const controlsInFullscreen = await page.evaluate(() =>
            Array.from(
                document.fullscreenElement.querySelectorAll('button[aria-label^="image view"]')
            ).map((b) => b.getAttribute('aria-label'))
        )
        expect(controlsInFullscreen.sort()).toEqual([
            'image view fullscreen',
            'image view home',
            'image view rotate clockwise',
            'image view rotate counter clockwise',
            'image view zoom in',
            'image view zoom out',
        ])

        await page.keyboard.press('Enter')
        await expect(fullscreen).toHaveAttribute('aria-pressed', 'false')
        expect(await page.evaluate(() => document.fullscreenElement)).toBeNull()
    })
})

test.describe('/record - viewer loading spinner', () => {
    const spinnerViolations = async (page) => {
        const results = await new AxeBuilder({ page })
            .withRules(['aria-progressbar-name'])
            .analyze()
        return results.violations
    }

    test('the spinner is named while a 3D model loads', async ({ page }) => {
        await mockRecord(page, { modelDelay: 8000 })
        await openRecord(page, MODEL_URI)
        await expect(page.getByRole('status').filter({ hasText: 'Loading 3D model' })).toHaveCount(
            1,
            { timeout: 20_000 }
        )
        await expect(page.getByRole('progressbar', { name: 'loading' })).toHaveCount(1)
        expect(await spinnerViolations(page)).toEqual([])
    })

    test('the spinner is named in the image viewer', async ({ page }) => {
        await mockRecord(page)
        await openRecord(page, IMAGE_URI)
        await expect(page.getByRole('button', { name: 'image view home' })).toBeVisible({
            timeout: 20_000,
        })
        await expect(page.locator('[role="progressbar"][aria-label="loading"]')).toHaveCount(1)
        expect(await spinnerViolations(page)).toEqual([])
    })
})
