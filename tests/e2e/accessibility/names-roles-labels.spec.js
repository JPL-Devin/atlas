import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

/**
 * Accessible names, roles and states of controls. The API is mocked, so nothing here depends on
 * live data. Rules are limited to the ones each control is about.
 */

const keyword = { type: 'keyword' }
const CONFIDENCE = 'gather.machine_learning.classification.classifications.confidence'
const START_TIME = 'gather.time.start_time'
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
)

const makeRecord = (name) => {
    const uri = `atlas:pds4:mars_2020:perseverance:/bundle/sol_1/${name}`
    return {
        uri,
        gather: {
            uri,
            common: { mission: 'mars_2020', target: 'Mars', instrument: 'navcam' },
            pds_archive: {
                uri,
                file_name: name,
                file_extension: 'png',
                related: { browse: { uri } },
            },
        },
        archive: { uri, name, fs_type: 'file' },
    }
}

const properties = (fields) => ({ properties: fields })
const mapping = {
    atlas: {
        mappings: properties({
            gather: properties({
                uri: keyword,
                common: properties({ mission: keyword, target: keyword, instrument: keyword }),
                time: properties({ start_time: { type: 'date' } }),
                machine_learning: properties({
                    classification: properties({
                        classifications: properties({ confidence: { type: 'float' } }),
                    }),
                }),
            }),
        }),
    },
}

const aggregation = (key) => {
    if (key.startsWith('_')) {
        return { buckets: [] }
    }
    if (key === START_TIME) {
        return {
            doc_count: 2,
            min: { value: Date.UTC(2021, 1, 18) },
            max: { value: Date.UTC(2026, 3, 10) },
        }
    }
    if (key === CONFIDENCE) {
        return { buckets: [0, 50, 100].map((value) => ({ key: value, doc_count: 1 })) }
    }
    return {
        buckets: [
            { key: 'mars_2020', doc_count: 12 },
            { key: 'cassini', doc_count: 5 },
        ],
    }
}

const openSearch = async (page, names = ['image_one.png']) => {
    const records = names.map(makeRecord)
    await page.route(/\/data\/atlas:/, (route) =>
        route.fulfill({
            contentType: 'image/png',
            headers: { 'access-control-allow-origin': '*' },
            body: PNG,
        })
    )
    await page.route(/_mapping/, (route) => route.fulfill({ json: mapping }))
    await page.route(/_search/, (route) => {
        const body = route.request().postDataJSON() || {}
        const aggregations = Object.fromEntries(
            Object.keys(body.aggs || {}).map((key) => [key, aggregation(key)])
        )
        const query = JSON.stringify(body.query || {})
        const requested = records.filter(({ uri }) => query.includes(uri))
        const matches = requested.length ? requested : records
        const hits =
            body.size === 0 ? [] : matches.map((_source) => ({ _id: _source.uri, _source }))
        return route.fulfill({
            json: {
                hits: { total: { value: matches.length, relation: 'eq' }, hits },
                aggregations,
            },
        })
    })
    await page.goto('/search')
    await expect(page.locator('[result-id="0"]')).toBeVisible({ timeout: 20_000 })
}

const expectNoViolations = async (page, selector, rules) => {
    const { violations } = await new AxeBuilder({ page })
        .include(selector)
        .withRules(rules)
        .analyze()
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html}`))).toEqual([])
}

const filterHeader = (page, name) => page.getByRole('button', { name, exact: true })

test.describe('Search filters', () => {
    test.beforeEach(async ({ page }) => {
        await openSearch(page)
    })

    test('the filter title is a named disclosure button for a named region', async ({ page }) => {
        const header = filterHeader(page, 'mission')
        await expect(header).toHaveAttribute('aria-expanded', 'false')
        await expect(header).toHaveAccessibleDescription('gather.common.mission')

        await header.focus()
        await page.keyboard.press('Enter')
        await expect(header).toHaveAttribute('aria-expanded', 'true')
        const region = page.getByRole('region', { name: 'mission', exact: true })
        await expect(region).toBeVisible()
        await expect(region).toHaveAttribute('id', await header.getAttribute('aria-controls'))

        await expectNoViolations(page, '.MuiAccordion-root', [
            'aria-allowed-attr',
            'aria-allowed-role',
            'aria-roles',
            'nested-interactive',
        ])

        await page.keyboard.press('Space')
        await expect(header).toHaveAttribute('aria-expanded', 'false')
        // The rest of the row still toggles the panel for the mouse.
        await header.locator('xpath=ancestor::*[contains(@class, "MuiAccordionSummary-root")]').click({
            position: { x: 5, y: 5 },
        })
        await expect(header).toHaveAttribute('aria-expanded', 'true')
    })

    test('list options are checkboxes named by their value and count', async ({ page }) => {
        await filterHeader(page, 'mission').click()
        const option = page.getByRole('checkbox', { name: 'Mars 2020 (12)', exact: true })
        await expect(option).not.toBeChecked()
        await expect(page.getByRole('checkbox', { name: 'Cassini (5)', exact: true })).toBeVisible()
        await expectNoViolations(page, '.MuiAccordion-root', ['label', 'aria-prohibited-attr'])

        await option.focus()
        await page.keyboard.press('Space')
        await expect(option).toBeChecked()
    })

    test('range slider thumbs have a name and a value text', async ({ page }) => {
        await filterHeader(page, 'confidence').click()
        const minimum = page.getByRole('slider', { name: 'confidence minimum', exact: true })
        await expect(minimum).toBeVisible()
        await expect(minimum).toHaveAttribute('aria-valuetext', /^\d/)
        await expect(
            page.getByRole('slider', { name: 'confidence maximum', exact: true })
        ).toHaveAttribute('aria-valuetext', /^\d/)
        await expectNoViolations(page, '.MuiAccordion-root', ['label', 'aria-input-field-name'])
    })

    test('date fields, their pickers and the date format are labelled', async ({ page }) => {
        await filterHeader(page, 'start time').click()
        await expect(page.getByRole('textbox', { name: 'Start (UTC)', exact: true })).toBeVisible()
        await expect(page.getByRole('textbox', { name: 'End (UTC)', exact: true })).toBeVisible()
        await expectNoViolations(page, '.MuiAccordion-root', ['label', 'label-title-only'])

        await expect(page.getByRole('combobox', { name: 'Date Format' })).toHaveCount(1)
        await expectNoViolations(page, '.MuiAccordion-root', ['aria-input-field-name'])

        await expect(page.getByRole('button', { name: /^Choose end date/ })).toBeVisible()
        await page.getByRole('button', { name: /^Choose start date/ }).click()
        await expect(page.getByRole('dialog', { name: 'Start (UTC)' })).toBeVisible()
    })
})

test.describe('Search results', () => {
    test.beforeEach(async ({ page }) => {
        await openSearch(page)
    })

    test('the result checkbox names the result it selects', async ({ page }) => {
        const checkbox = page.getByRole('checkbox', { name: 'select image_one.png', exact: true })
        await checkbox.focus()
        await page.keyboard.press('Space')
        await expect(checkbox).toBeChecked()
        await expectNoViolations(page, '[result-id="0"]', ['label'])
    })

    test('map projection buttons have a name, a pressed state and a disabled state', async ({
        page,
    }) => {
        await page.getByRole('tab', { name: 'Map', exact: true }).click()
        const selectTarget = async (name) => {
            await page.getByRole('combobox', { name: 'Map target' }).click()
            await page.getByRole('option', { name, exact: true }).click()
        }
        await selectTarget('Mars')
        const projection = (name) =>
            page.getByRole('button', { name: `${name} projection`, exact: true })
        await expect(projection('cylindrical')).toHaveAttribute('aria-pressed', 'true')
        await expect(projection('south polar')).toHaveAttribute('aria-pressed', 'false')

        await projection('north polar').focus()
        await page.keyboard.press('Enter')
        await expect(projection('north polar')).toHaveAttribute('aria-pressed', 'true')
        await expect(projection('cylindrical')).toHaveAttribute('aria-pressed', 'false')
        await expectNoViolations(page, '#projContainer', ['button-name'])

        // A new target starts in cylindrical, and Venus has no polar maps.
        await selectTarget('Venus')
        await expect(projection('cylindrical')).toHaveAttribute('aria-pressed', 'true')
        await expect(projection('north polar')).toHaveAttribute('aria-pressed', 'false')
        await expect(projection('north polar')).toBeDisabled()
        await expect(projection('south polar')).toBeDisabled()
        await selectTarget('Mars')
        await expect(projection('north polar')).toBeEnabled()
    })

    test('Edit Columns fields are labelled and have no dead info buttons', async ({ page }) => {
        await page.getByRole('tab', { name: 'Table', exact: true }).click()
        await page.getByRole('button', { name: 'edits columns' }).click()
        const dialog = page.getByRole('dialog', { name: /Edit Product Label Columns/ })
        await expect(dialog.getByRole('textbox', { name: 'Find Filter' })).toBeVisible()

        await dialog.getByRole('textbox', { name: 'Find Filter' }).fill('instrument')
        await dialog.getByRole('treeitem', { name: 'common', exact: true }).click()
        const checkbox = dialog.getByRole('checkbox', { name: 'show instrument column' })
        await expect(checkbox).toBeVisible()
        await expect(dialog.getByRole('button', { name: 'info', exact: true })).toHaveCount(0)
        await expect(dialog.getByRole('list', { name: 'Selected columns' })).toBeVisible()
        const items = dialog.getByRole('listitem')
        await expect(items.first()).toHaveAccessibleDescription(/press Space to pick up/)
        const [first, second] = await items.allInnerTexts()
        await items.first().focus()
        await page.keyboard.press('Space')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Space')
        await expect(items.nth(0)).toHaveText(second)
        await expect(items.nth(1)).toHaveText(first)
        await expectNoViolations(page, '[role="dialog"]', ['label', 'aria-prohibited-attr'])
    })
})

test('the About dialog is named in both of its views', async ({ page }) => {
    await openSearch(page)
    await page.getByRole('button', { name: 'info button' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toHaveAccessibleName(/\S/)
    await expectNoViolations(page, '[role="dialog"]', ['aria-dialog-name'])
    await dialog.getByRole('button', { name: /release notes/i }).click()
    await expect(page.getByRole('dialog', { name: 'Release Notes' })).toBeVisible()
})

test('only the displayed image viewer has a name and a description', async ({ page }) => {
    await openSearch(page, ['image_one.png', 'image_two.png'])
    await page.locator('[result-id="0"]').click()

    // Two viewers are stacked, and the next image loads in the hidden one before they swap.
    const viewer = page.getByRole('application', { name: 'image viewer' })
    const expectNamedSlot = async (slot) => {
        const shown = page.locator(`[data-osd-slot="${slot}"]`)
        await expect(shown).toHaveCSS('opacity', '1', { timeout: 20_000 })
        await expect(shown.filter({ has: viewer })).toHaveCount(1)
        await expect(viewer).toHaveCount(1)
        await expect(viewer).toHaveAccessibleDescription(/\S/)
    }
    await expect(page.getByRole('button', { name: 'image view home' })).toBeVisible()
    await expectNamedSlot(0)
    await expectNoViolations(page, '#openSeadragon', ['aria-allowed-role', 'aria-roles'])

    await page.getByRole('button', { name: 'next result' }).click()
    await expectNamedSlot(1)
})

test('the newer-version banner is a button that works from the keyboard', async ({ page }) => {
    const lid = 'urn:nasa:pds:fixture:data:product'
    const root = 'atlas:pds4:mars_2020:perseverance:/'
    const bundle = { uri: `${root}fixture_bundle`, name: 'fixture_bundle', fs_type: 'directory' }
    const folder = { uri: `${bundle.uri}/data`, name: 'data', fs_type: 'directory' }
    const isBundleListing = (query) =>
        query.bool?.must?.some((clause) => clause.query_string?.query.endsWith(`/${bundle.name}`))
    const version = (vid) => {
        const uri = `${folder.uri}/product_v${vid}.xml`
        return {
            uri,
            archive: { uri, name: `product_v${vid}.xml`, fs_type: 'file', pds_standard: 'pds4' },
            pds4_label: { lidvid: `${lid}::${vid}.0` },
        }
    }
    await page.route(/_mapping/, (route) => route.fulfill({ json: mapping }))
    await page.route(/_search/, (route) => {
        const body = route.request().postDataJSON() || {}
        const aggregations = Object.fromEntries(
            Object.entries(body.aggs || {}).map(([key, agg]) => {
                const field = agg.terms?.field || ''
                const value = field.endsWith('mission')
                    ? 'mars_2020'
                    : field.endsWith('bundle_id') && bundle.name
                return [key, { buckets: value ? [{ key: value, doc_count: 1 }] : [] }]
            })
        )
        let sources = [version(1), version(2)]
        if (Object.keys(body.aggs || {}).length) {
            sources = [{ uri: bundle.uri, archive: bundle }]
        } else if (JSON.stringify(body.query).includes('gather.common')) {
            sources = []
        } else if (isBundleListing(body.query)) {
            sources = [{ uri: folder.uri, archive: folder }]
        }
        const hits = sources.map((_source) => ({ _source }))
        return route.fulfill({
            json: { aggregations, hits: { total: { value: hits.length }, hits } },
        })
    })
    await page.goto('/archive-explorer')
    await page.locator('li', { hasText: 'Mars 2020' }).first().click()
    await page.locator('li', { hasText: bundle.name }).first().click()
    await page.locator('li', { hasText: folder.name }).first().click()
    await page.getByText('product_v1.xml', { exact: true }).first().click()

    const banner = page.getByRole('button', {
        name: 'A newer version of this data product is available.',
        exact: true,
    })
    await expect(banner).toBeVisible({ timeout: 20_000 })
    await banner.focus()
    await page.keyboard.press('Enter')
    const title = page.getByRole('heading', { name: 'product_v2.xml', exact: true })
    await expect(title).toBeVisible()
    await expect(banner).toHaveCount(0)

    // The banner is gone, so focus moves to the new preview and Tab continues from there.
    await expect(page.getByText(`${lid}::2.0`, { exact: true })).toBeVisible()
    await expect(title).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'open', exact: true })).toBeFocused()
})
