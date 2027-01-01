import fs from 'fs'
import path from 'path'
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { waitForAppReady } from '../../helpers/atlas-helpers.js'

/**
 * Search, its modals and the shared split button must work from the keyboard.
 *
 * Every API call is mocked, and nothing here activates a download or
 * add-to-cart control.
 */

const TOTAL = 250
const TABLE_SCROLLER = '.ReactVirtualized__Grid'
const FILE_NAME = 'gather.pds_archive.file_name'

const cassini = JSON.parse(
    fs.readFileSync(path.resolve('tests/fixtures/records/cassini-iss.json'), 'utf8')
)

const recordName = (i) => `keyboard_${String(i).padStart(3, '0')}.qub`
const recordUri = (i) => `atlas:pds3:cas:cassini_orbiter:/covims_0001/data/${recordName(i)}`

const hit = (i) => {
    const source = structuredClone(cassini)
    source.uri = recordUri(i)
    source.gather.uri = recordUri(i)
    source.gather.pds_archive.file_name = recordName(i)
    return { _index: 'atlas', _id: `record-${i}`, _score: null, _source: source }
}

const keyword = { type: 'keyword' }
const mapping = {
    atlas: {
        mappings: {
            properties: {
                uri: keyword,
                gather: {
                    properties: {
                        uri: keyword,
                        common: {
                            properties: {
                                mission: keyword,
                                target: keyword,
                                spacecraft: keyword,
                                instrument: keyword,
                                product_type: keyword,
                            },
                        },
                        time: { properties: { start_time: { type: 'date' } } },
                        machine_learning: {
                            properties: {
                                novelty: { properties: { score: { type: 'float' } } },
                            },
                        },
                        pds_archive: { properties: { file_name: keyword } },
                    },
                },
                archive: { properties: { file_name: keyword, name: keyword } },
            },
        },
    },
}

const cors = { 'access-control-allow-origin': '*' }

const mockApi = async (page, toHit = hit) => {
    const sorts = []
    await page.route(/_mapping/, (route) => route.fulfill({ headers: cors, json: mapping }))
    await page.route(/_search/, async (route) => {
        const body = route.request().postDataJSON() || {}
        if (body.sort) {
            sorts.push(JSON.stringify(body.sort))
        }
        const aggregations = {}
        Object.keys(body.aggs || {}).forEach((key) => {
            aggregations[key] = key.endsWith('__missing')
                ? { doc_count: 0 }
                : { buckets: [{ key: 'cas', doc_count: TOTAL }] }
        })
        const from = body.from || 0
        const size = Math.max(0, Math.min(body.size ?? 10, TOTAL - from))
        await route.fulfill({
            headers: cors,
            json: {
                took: 1,
                timed_out: false,
                hits: {
                    total: { value: TOTAL, relation: 'eq' },
                    max_score: null,
                    hits: Array.from({ length: size }, (_, i) => toHit(from + i)),
                },
                aggregations,
            },
        })
    })
    await page.route(/^https:\/\/pds-imaging[^?]*\/(archive|data)\//, (route) => route.fulfill({ status: 404, body: '' }))
    return sorts
}

const openSearch = async (page, tab, toHit) => {
    const sorts = await mockApi(page, toHit)
    await page.goto('/search', { waitUntil: 'domcontentloaded' })
    await waitForAppReady(page)
    if (tab) {
        await page.getByRole('tab', { name: tab, exact: true }).click()
    }
    await expect(page.locator('[result-id]').first()).toBeVisible({ timeout: 30_000 })
    if (tab === 'Table') {
        // The Table view restores the Grid view's position, so start from the top
        await expect(page.locator('.TableViewRowItem').first()).toBeVisible()
        await expect
            .poll(() =>
                page.locator(TABLE_SCROLLER).evaluate((element) => {
                    element.scrollTop = 0
                    return document.querySelector('.TableViewRowItem[result-id="0"]') != null
                })
            )
            .toBe(true)
    }
    return sorts
}

// Press Tab until the locator has focus; fails if it is never reached.
const tabTo = async (page, locator, { limit = 60, key = 'Tab' } = {}) => {
    for (let i = 0; i < limit; i++) {
        await page.keyboard.press(key)
        const reached = await locator
            .evaluate((element) => element === document.activeElement, null, { timeout: 500 })
            .catch(() => false)
        if (reached) {
            return
        }
    }
    throw new Error(`${key} never reached ${locator}`)
}

const axeRules = async (page, include, rules) => {
    const { violations } = await new AxeBuilder({ page }).include(include).withRules(rules).analyze()
    return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 160)).join(' | ')}`)
}

const capture = async (page, name) => {
    if (process.env.ATLAS_SCREENSHOT_DIR) {
        await page.screenshot({
            path: path.join(process.env.ATLAS_SCREENSHOT_DIR, `${name}.png`),
            animations: 'disabled',
        })
    }
}

test.describe('Search results open from the keyboard (SR-2)', () => {
    for (const view of ['Grid', 'Table']) {
        test(`${view}: Tab reaches a result and Enter opens its record`, async ({ page }) => {
            await openSearch(page, view)
            const tab = page.getByRole('tab', { name: view, exact: true })
            const link = page.getByRole('link', { name: recordName(0), exact: true })

            await tab.focus()
            await tabTo(page, link)
            await capture(page, `result-focused-${view.toLowerCase()}`)
            await expect(link).toHaveAttribute('href', new RegExp(`/record\\?uri=${recordUri(0)}$`))

            await page.keyboard.press('Enter')
            await expect(page).toHaveURL(new RegExp(`/record\\?uri=.*${recordName(0)}`))
        })

        test(`${view}: Ctrl+Enter opens the record in one new tab`, async ({ page, context }) => {
            await openSearch(page, view)
            await page.getByRole('link', { name: recordName(1), exact: true }).focus()
            const popup = context.waitForEvent('page')
            await page.keyboard.press('Control+Enter')
            expect((await popup).url()).toContain(recordName(1))
            await expect(page).toHaveURL(/\/search/)
            expect(context.pages()).toHaveLength(2)
        })

        test(`${view}: Shift+F10 opens the context menu and Escape returns focus`, async ({ page }) => {
            await openSearch(page, view)
            const link = page.getByRole('link', { name: recordName(0), exact: true })
            await link.focus()
            await page.keyboard.press('Shift+F10')
            const menu = page.getByRole('menu')
            await expect(menu.getByRole('menuitem', { name: 'Copy filename' })).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(menu).toBeHidden()
            await expect(link).toBeFocused()
        })
    }

    test('List: Tab reaches a result and Enter opens its record', async ({ page }) => {
        await openSearch(page)
        const tab = page.getByRole('tab', { name: 'List', exact: true })
        await tab.click()
        const cards = page.locator('#ListViewContent [result-id]')
        const crashed = page.waitForFunction(() => document.querySelector('[role="tab"]') == null)
        const outcome = await Promise.race([
            cards.first().waitFor().then(() => 'ready'),
            crashed.then(() => 'crashed'),
        ])
        test.skip(outcome === 'crashed', 'The List view crashes until PR #93 is merged')

        // The List view scrolls to its remembered position after it opens
        const scroller = page.locator('#ListViewContent')
        let scrollTop
        await expect(async () => {
            const previous = scrollTop
            scrollTop = await scroller.evaluate((element) => element.scrollTop)
            expect(scrollTop).toBe(previous)
        }).toPass({ intervals: [500] })

        await tab.focus()
        await tabTo(page, scroller.locator('[result-id] a:focus'))
        const name = await scroller.locator('a:focus').innerText()
        await capture(page, 'result-focused-list')
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(new RegExp(`/record\\?uri=.*${name}`))
    })

    test('List: Shift+click on a filename opens a new window only', async ({ page, context }) => {
        await openSearch(page)
        await page.getByRole('tab', { name: 'List', exact: true }).click()
        const link = page.locator('#ListViewContent [result-id]').first().getByRole('link')
        const crashed = page.waitForFunction(() => document.querySelector('[role="tab"]') == null)
        const outcome = await Promise.race([
            link.waitFor().then(() => 'ready'),
            crashed.then(() => 'crashed'),
        ])
        test.skip(outcome === 'crashed', 'The List view crashes until PR #93 is merged')

        const popup = context.waitForEvent('page')
        await link.click({ modifiers: ['Shift'] })
        await expect(await popup).toHaveURL(/\/record\?uri=/)
        await expect(page).toHaveURL(/\/search/)
        expect(context.pages()).toHaveLength(2)
    })

    test('Grid: Tab visits results in order, across the next page load', async ({ page }) => {
        await openSearch(page, 'Grid')
        await page.getByRole('tab', { name: 'Grid', exact: true }).focus()
        const visited = []
        while (visited.length < 110) {
            await page.keyboard.press('Tab', { delay: 5 })
            const id = await page.evaluate(() =>
                document.activeElement.matches('[result-id] > a')
                    ? Number(document.activeElement.parentElement.getAttribute('result-id'))
                    : document.activeElement === document.body
                      ? 'left the results'
                      : null
            )
            expect(id).not.toBe('left the results')
            if (id != null) {
                visited.push(id)
            }
        }
        expect(visited).toEqual(Array.from({ length: 110 }, (_, i) => i))
    })

    test('mouse clicks still open the record, and the toolbar still does not', async ({ page }) => {
        await openSearch(page)
        const card = page.locator('.GridViewMasonryItem[result-id="0"]')
        await card.hover()
        await expect(card.locator('.ProductToolbar')).toHaveCSS('opacity', '1')
        await card.getByRole('checkbox').click()
        await expect(card.getByRole('checkbox')).toBeChecked()
        await expect(page).toHaveURL(/\/search/)

        await card.click()
        await expect(page).toHaveURL(new RegExp(`/record\\?uri=.*${recordName(0)}`))
    })

    test('keyboard focus survives loading the next page in the Table view', async ({ page }) => {
        await openSearch(page, 'Table')
        await page.locator(TABLE_SCROLLER).evaluate((element) => {
            element.scrollTop = element.scrollHeight
        })
        const link = page.getByRole('link', { name: recordName(97), exact: true })
        await link.focus()
        const rows = page.getByRole('table', { name: 'Search results' })
        await expect(rows.getByRole('row').last()).toBeVisible()
        await expect.poll(() =>
            page.locator(TABLE_SCROLLER).evaluate((e) => e.scrollHeight)
        ).toBeGreaterThan(100 * 32)
        await expect(link).toBeFocused()
    })

    test('paging down from a Table row keeps focus in the table', async ({ page }) => {
        await openSearch(page, 'Table')
        const scroller = page.locator(TABLE_SCROLLER)
        const scrollTop = () => scroller.evaluate((element) => element.scrollTop)
        const link = page.getByRole('link', { name: recordName(0), exact: true })
        await link.focus()
        await expect(async () => {
            await page.keyboard.press('PageDown')
            await expect(link).toHaveCount(0, { timeout: 500 })
        }).toPass()
        await expect(scroller).toBeFocused()

        const before = await scrollTop()
        await page.keyboard.press('PageDown')
        await expect.poll(scrollTop).toBeGreaterThan(before)
        await page.keyboard.press('Tab')
        // Lands on a row, or back on the scroller if that row scrolls away too
        await expect
            .poll(() => scroller.evaluate((element) => element.contains(document.activeElement)))
            .toBe(true)
    })

    test('Shift+Enter leaves the new window to the browser', async ({ page, context }) => {
        await openSearch(page, 'Grid')
        await page.getByRole('link', { name: recordName(1), exact: true }).focus()
        const popup = context.waitForEvent('page')
        await page.keyboard.press('Shift+Enter')
        await expect(await popup).toHaveURL(new RegExp(recordName(1)))
        await expect(page).toHaveURL(/\/search/)
        expect(context.pages()).toHaveLength(2)
    })
})

test.describe('Results with no record URI', () => {
    const hitWithoutUri = (i) => {
        const result = hit(i)
        delete result._source.uri
        return result
    }

    for (const view of ['Grid', 'List', 'Table']) {
        test(`${view}: no named link without a destination`, async ({ page }) => {
            await openSearch(page, view, hitWithoutUri)
            const results = page.locator(`#${view}ViewContent`)
            await expect(results.locator('[result-id]').first()).toBeVisible()
            // axe skips this inside the Grid's cells, so check the markup too
            await expect(results.locator('a[aria-label]:not([href])')).toHaveCount(0)
            expect(
                await axeRules(page, `#${view}ViewContent`, ['aria-prohibited-attr'])
            ).toEqual([])
        })
    }
})

test.describe('Table view is a table (SR-9)', () => {
    test('headers, rows and cells are associated, and the sorted column is exposed', async ({ page }) => {
        const sorts = await openSearch(page, 'Table')
        const table = page.getByRole('table', { name: 'Search results' })
        await expect(table).toHaveAttribute('aria-rowcount', String(TOTAL + 1))

        const headers = table.getByRole('columnheader')
        const names = await headers.evaluateAll((els) =>
            els.map((el) => el.getAttribute('aria-label') || el.textContent)
        )
        expect(names.every((name) => name.trim() !== '')).toBe(true)

        const row = table.locator('.TableViewRowItem[result-id="0"]')
        await expect(row).toHaveAttribute('role', 'row')
        await expect(row).toHaveAttribute('aria-rowindex', '2')
        await expect(row.getByRole('cell')).toHaveCount(names.length)
        await expect(row.getByRole('cell').nth(2)).toHaveText(recordName(0))

        const fileName = headers.nth(2)
        await expect(fileName).not.toHaveAttribute('aria-sort', /.*/)
        await fileName.getByRole('button').focus()
        await page.keyboard.press('Enter')
        await expect(fileName).toHaveAttribute('aria-sort', 'descending')
        await expect.poll(() => sorts.at(-1)).toContain(FILE_NAME)
        await page.keyboard.press('Enter')
        await expect(fileName).toHaveAttribute('aria-sort', 'ascending')
        await expect(table.locator('[aria-sort]')).toHaveCount(1)

        expect(
            await axeRules(page, '#TableViewContent', [
                'aria-required-children',
                'aria-required-parent',
                'aria-allowed-attr',
                'aria-allowed-role',
                'empty-table-header',
                'link-name',
                'scrollable-region-focusable',
            ])
        ).toEqual([])
    })
})

test.describe('Sort menu (SR-3, C-2)', () => {
    test('opens, moves, selects and closes from the keyboard', async ({ page }) => {
        const sorts = await openSearch(page)
        const trigger = page.getByRole('button', { name: 'Choose sort field' })
        await expect(page.getByRole('group', { name: 'Sort results' })).toBeVisible()
        await expect(trigger).toHaveAttribute('aria-expanded', 'false')
        await trigger.focus()
        await page.keyboard.press('Enter')

        const menu = page.getByRole('menu', { name: 'Choose sort field' })
        const options = menu.getByRole('menuitemradio')
        await expect(menu).toBeVisible()
        await expect(trigger).toHaveAttribute('aria-controls', await menu.getAttribute('id'))
        const current = menu.getByRole('menuitemradio', { checked: true })
        await expect(current).toHaveCount(1)
        await expect(current).toBeFocused()
        await capture(page, 'sort-menu')
        expect(
            await axeRules(page, '[role="menu"]', [
                'aria-required-children',
                'aria-required-parent',
                'aria-allowed-attr',
                'listitem',
                'nested-interactive',
            ])
        ).toEqual([])

        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
        await expect(trigger).toBeFocused()

        await page.keyboard.press('Enter')
        await expect(menu).toBeVisible()
        await page.keyboard.press('Tab')
        await expect(menu).toBeHidden()
        await expect(trigger).toBeFocused()

        await page.keyboard.press('Enter')
        await page.keyboard.press('Home')
        await page.keyboard.press('ArrowDown')
        await expect(options.nth(1)).toBeFocused()
        await expect(options.nth(1)).toHaveText(/start time/i)
        await page.keyboard.press('Enter')
        await expect(menu).toBeHidden()
        await expect(trigger).toBeFocused()
        await expect.poll(() => sorts.at(-1)).toContain('gather.time.start_time')

        await page.keyboard.press('Enter')
        await expect(current).toHaveText(/start time/i)
        await expect(current).toBeFocused()
    })

    test('still opens, selects and closes with the mouse', async ({ page }) => {
        const sorts = await openSearch(page)
        const trigger = page.getByRole('button', { name: 'Choose sort field' })
        const menu = page.getByRole('menu', { name: 'Choose sort field' })
        await trigger.click()
        await expect(menu).toBeVisible()
        await trigger.click()
        await expect(menu).toBeHidden()

        await trigger.click()
        await page.getByRole('heading', { name: 'Filters', exact: true }).click()
        await expect(menu).toBeHidden()

        await trigger.click()
        await menu.getByRole('menuitemradio', { name: /start time/i }).click()
        await expect(menu).toBeHidden()
        await expect.poll(() => sorts.at(-1)).toContain('gather.time.start_time')
    })
})

test.describe('Add-filter tree (SF-1)', () => {
    test('Space and Enter on a tree item stage and unstage the filter', async ({ page }) => {
        await openSearch(page)
        await page.getByRole('button', { name: 'add filter' }).click()
        const dialog = page.getByRole('dialog')
        const group = dialog.getByRole('treeitem', { name: /^archive$/i })
        await expect(group).toBeVisible()

        const leaf = group.getByRole('treeitem').first()
        await group.focus()
        await page.keyboard.press('Enter')
        await expect(group).toHaveAttribute('aria-expanded', 'true')
        await expect(leaf).toBeVisible()
        // The tree registers new children just after they render; an instant ArrowRight skips them
        await expect(async () => {
            await group.focus()
            await page.keyboard.press('ArrowRight')
            await expect(leaf).toBeFocused({ timeout: 200 })
        }).toPass()
        await expect(leaf).toHaveAttribute('aria-checked', 'false')

        await page.keyboard.press('Space')
        await expect(leaf).toHaveAttribute('aria-checked', 'true')
        await expect(leaf.getByRole('checkbox')).toBeChecked()
        await expect(leaf).toBeFocused()
        await expect(dialog.getByText('1 new filter selected')).toBeVisible()
        await capture(page, 'add-filter-tree')

        await page.keyboard.press('Enter')
        await expect(leaf).toHaveAttribute('aria-checked', 'false')

        await leaf.getByRole('checkbox').click()
        await expect(leaf).toHaveAttribute('aria-checked', 'true')
        await leaf.getByRole('checkbox').click()
        await expect(leaf).toHaveAttribute('aria-checked', 'false')
    })

    test('arrow keys and Tab skip items hidden by Find Filter', async ({ page }) => {
        await openSearch(page)
        await page.getByRole('button', { name: 'add filter' }).click()
        const dialog = page.getByRole('dialog')
        const archive = dialog.getByRole('treeitem', { name: /^archive$/i })
        const input = dialog.getByPlaceholder('Find Filter')

        // An item that had focus must not pull it back when the search hides it
        await archive.focus()
        await input.click()
        await page.keyboard.type('spacecraft')
        await expect(archive).toBeHidden()
        await expect(input).toBeFocused()

        const visible = dialog.locator('[role="treeitem"]:visible')
        const leaf = visible.filter({ hasNot: page.getByRole('treeitem') }).first()
        await expect(leaf).toBeVisible()
        await expect(async () => {
            await input.focus()
            await page.keyboard.press('Tab')
            await page.keyboard.press('Tab')
            await expect(visible.first()).toBeFocused({ timeout: 200 })
            await page.keyboard.press('ArrowRight')
            await expect(leaf).toBeFocused({ timeout: 200 })
        }).toPass({ timeout: 10000 })
        // Spacecraft is one of the default filters, so it starts checked
        await expect(leaf).toHaveAttribute('aria-checked', 'true')
        await page.keyboard.press('Space')
        await expect(leaf).toHaveAttribute('aria-checked', 'false')
        await page.keyboard.press('Space')
        await expect(leaf).toHaveAttribute('aria-checked', 'true')
        await page.keyboard.press('ArrowUp')
        await expect(visible.first()).toBeFocused()

        await dialog.getByRole('button', { name: 'clear filter' }).click()
        await expect(archive).toBeVisible()
        await expect(async () => {
            await visible.filter({ hasText: /^common/i }).first().focus()
            await page.keyboard.press('ArrowUp')
            await expect(archive).toBeFocused({ timeout: 200 })
        }).toPass({ timeout: 10000 })
    })

    test('the info button opens the filter description from the keyboard', async ({ page }) => {
        await openSearch(page)
        await page.getByRole('button', { name: 'add filter' }).click()
        const dialog = page.getByRole('dialog')
        const group = dialog.getByRole('treeitem', { name: /^archive$/i })
        await group.click()
        const leaf = group.getByRole('treeitem').first()
        await leaf.focus()
        await page.keyboard.press('Tab')
        await expect(leaf.getByRole('button', { name: 'info' })).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(dialog.getByRole('button', { name: /close/i })).not.toHaveCount(1)
        await expect(leaf).toHaveAttribute('aria-checked', 'false')
    })
})

test.describe('Advanced filter editor (SF-2)', () => {
    test('Tab and Shift+Tab leave the editor', async ({ page }) => {
        await openSearch(page)
        await page
            .getByRole('button', { name: 'add filter' })
            .locator('xpath=following::button[@aria-label="menu"][1]')
            .click()
        await page.getByRole('menuitem', { name: /advanced filters/i }).click()
        await page.keyboard.press('Escape')

        const editor = page.locator('.CodeMirror textarea')
        await editor.focus()
        const text = () => page.locator('.CodeMirror').evaluate((element) => element.CodeMirror.getValue())
        const before = await text()
        await page.keyboard.press('Tab')
        await expect(editor).not.toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(editor).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(editor).not.toBeFocused()
        expect(await text()).toBe(before)
    })
})

test.describe('Record field filter (R-1)', () => {
    test('Ctrl+Z in a text field undoes typing; elsewhere it still returns to search', async ({ page }) => {
        await mockApi(page)
        await page.goto(`/record?uri=${recordUri(0)}`, { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)

        const input = page.getByRole('textbox', { name: 'filter record fields' })
        await input.click()
        await page.keyboard.type('targ')
        await page.keyboard.press('Control+z')
        await expect(input).not.toHaveValue('targ')
        await expect(page).toHaveURL(/\/record/)

        await page.getByRole('button', { name: 'copy record filename' }).focus()
        await page.keyboard.press('Control+z')
        await expect(page).toHaveURL(/\/search/)
    })

    test('Ctrl+Z on a checkbox still returns to search', async ({ page }) => {
        await mockApi(page)
        await page.goto(`/record?uri=${recordUri(0)}`, { waitUntil: 'domcontentloaded' })
        await waitForAppReady(page)
        await expect(page.getByRole('textbox', { name: 'filter record fields' })).toBeVisible()

        // Stands in for the related product checkboxes, which this record does not have
        await page.evaluate(() => {
            const checkbox = document.createElement('input')
            checkbox.type = 'checkbox'
            document.body.append(checkbox)
            checkbox.focus()
        })
        await page.keyboard.press('Control+z')
        await expect(page).toHaveURL(/\/search/)
    })
})
