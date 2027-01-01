import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { navigateToArchiveExplorer } from '../../helpers/atlas-helpers.js'

const VOLUME_URI = 'atlas:pds3:cassini:iss:/coiss_2001/'
const hit = (name, fsType) => ({
    _source: {
        uri: `${VOLUME_URI}${name}`,
        archive: {
            uri: `${VOLUME_URI}${name}`,
            name,
            parent_uri: VOLUME_URI,
            fs_type: fsType,
            is_directory: fsType === 'directory',
            ...(fsType === 'file' ? { size: 1024 } : {}),
        },
    },
})

// Missions -> volumes -> one directory listing, all mocked.
function mockArchiveSearch(page) {
    return page.route(/_search/, (route) => {
        const body = route.request().postDataJSON() || {}
        const aggKeys = body.aggs ? Object.keys(body.aggs) : []
        if (body.size > 1) {
            const hits = [hit('data', 'directory'), hit('aareadme.txt', 'file'), hit('errata.txt', 'file')]
            return route.fulfill({ json: { hits: { total: { value: hits.length }, hits } } })
        }
        if (aggKeys.includes('1') || aggKeys.includes('1_a')) {
            const volumes = ['coiss_2001', 'coiss_2002']
            return route.fulfill({
                json: {
                    hits: {
                        total: { value: volumes.length },
                        hits: volumes.map((name) => ({
                            _source: {
                                uri: `atlas:pds3:cassini:iss:${name}`,
                                archive: { mission: 'cassini', instrument: 'iss', bundle_id: name },
                            },
                        })),
                    },
                    aggregations: { 1: { buckets: volumes.map((key) => ({ key, doc_count: 1 })) } },
                },
            })
        }
        return route.fulfill({
            json: {
                hits: { total: { value: 2 }, hits: [] },
                aggregations: {
                    0: {
                        buckets: [
                            { key: 'cassini', doc_count: 100 },
                            { key: 'voyager', doc_count: 45 },
                        ],
                    },
                },
            },
        })
    })
}

test.describe('Archive Explorer keyboard access', () => {
    test.beforeEach(async ({ page }) => {
        await mockArchiveSearch(page)
        await navigateToArchiveExplorer(page)
    })

    test('rows are tab stops that open with Enter or Space and move with the arrow keys', async ({ page }) => {
        // The preview panel has copy buttons with the same names, so rows are scoped to the columns.
        const row = (name) => page.locator('[data-filex-row]').and(page.getByRole('button', { name, exact: true }))
        await expect(row('Cassini')).toBeVisible()

        // Tab reaches the first mission row from the top of the page.
        let reached = false
        for (let i = 0; i < 40 && !reached; i++) {
            await page.keyboard.press('Tab')
            reached = await row('Cassini').evaluate((el) => el === document.activeElement)
        }
        expect(reached).toBe(true)
        expect(await row('Cassini').evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')

        await page.keyboard.press('ArrowDown')
        await expect(row('Voyager')).toBeFocused()
        await page.keyboard.press('ArrowUp')
        await expect(row('Cassini')).toBeFocused()

        // Enter drills into the mission and keeps focus on the row.
        await page.keyboard.press('Enter')
        await expect(row('coiss_2001')).toBeVisible()
        await expect(row('Cassini')).toBeFocused()
        await expect(row('Cassini')).toHaveAttribute('aria-current', 'true')

        // Right moves into the new column; Space opens the volume.
        await page.keyboard.press('ArrowRight')
        await expect(row('coiss_2001')).toBeFocused()
        await page.keyboard.press('Space')
        await expect(row('aareadme.txt')).toBeVisible()
        await expect(row('coiss_2001')).toBeFocused()

        await page.keyboard.press('ArrowRight')
        await expect(row('data')).toBeFocused()
        await page.keyboard.press('ArrowDown')
        await expect(row('aareadme.txt')).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(row('aareadme.txt')).toHaveAttribute('aria-current', 'true')
        await expect(page).toHaveURL(/aareadme\.txt/)

        // Left returns to the open row of the previous column.
        await page.keyboard.press('ArrowLeft')
        await expect(row('coiss_2001')).toBeFocused()
    })

    test('the collapsed column filter is not focusable and opens focused, labelled, with an empty message', async ({ page }) => {
        const row = (name) => page.locator('[data-filex-row]').and(page.getByRole('button', { name, exact: true }))
        await row('Cassini').click()
        await row('coiss_2001').click()
        await expect(row('aareadme.txt')).toBeVisible()

        const toggle = page.getByRole('button', { name: 'filter', exact: true })
        const input = page.getByPlaceholder('Filter')
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(await input.evaluate((el) => Boolean(el.closest('[inert]')))).toBe(true)

        // While collapsed, Tab from the toggle never lands in the hidden input.
        await toggle.focus()
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press('Tab')
            expect(await input.evaluate((el) => el === document.activeElement)).toBe(false)
        }

        await toggle.click()
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        const field = page.getByRole('textbox', { name: 'Filter this column' })
        await expect(field).toBeFocused()
        expect(await input.evaluate((el) => Boolean(el.closest('[inert]')))).toBe(false)
        expect(await toggle.getAttribute('aria-controls')).toBe(
            await field.evaluate((el) => el.closest('[id^="filex-column-filter"]').id)
        )

        await page.keyboard.type('zz')
        await expect(row('aareadme.txt')).toHaveCount(0)
        await expect(page.getByRole('status').filter({ hasText: 'No items match the filter.' })).toBeVisible()
        const listViolations = await new AxeBuilder({ page }).withRules(['list']).analyze()
        expect(listViolations.violations.flatMap((v) => v.nodes).filter((n) => n.html.includes('No items match'))).toEqual([])
        await field.fill('readme')
        await expect(row('aareadme.txt')).toBeVisible()
    })

    test('on a phone-width viewport focus follows a keyboard-opened row into the next column', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 })
        const row = (name) => page.locator('[data-filex-row]').and(page.getByRole('button', { name, exact: true }))
        await row('Cassini').focus()
        await page.keyboard.press('Enter')
        await expect(row('coiss_2001')).toBeFocused()
        await expect(row('Cassini')).toHaveCount(0)
        await page.keyboard.press('Space')
        await expect(row('data')).toBeFocused()
    })
})
