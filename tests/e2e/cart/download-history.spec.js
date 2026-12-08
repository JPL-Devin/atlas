import { expect, test } from '@playwright/test'

test('restores history settings and switches between cart views without downloading', async ({ page }) => {
    const file = {
        type: 'file',
        item: { uri: `atlas:pds4:mission:craft:/${'long_archive_directory/'.repeat(5)}product.img`, related: { src: { size: 1024 } } },
    }
    await page.addInitScript((item) => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([item]))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'zip-test', name: 'Saved ZIP', method: 'zip', filename: 'pdsimg-atlas-zip_stamp.zip',
            date: '2026-12-04T00:18:31.439Z', items: [item], productKeys: ['src'], size: 126480000,
            count: 1, union: true, status: 'Completed',
        }]))
    }, file)
    await page.goto('/cart')
    await expect(page.getByText('1 of 1 selected')).toBeVisible()
    await expect(page.getByText(/^Downloaded /)).toBeVisible()
    const card = page.locator('[cart-index="0"]')
    const cardBox = await card.boundingBox()
    const checkboxBox = await card.getByRole('checkbox').boundingBox()
    expect(checkboxBox.x - cardBox.x).toBeLessThan(30)
    expect(checkboxBox.y - cardBox.y).toBeLessThan(30)
    await page.getByRole('button', { name: 'Deselect all', exact: true }).click()
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await expect(page.getByText('0 of 1 selected')).toBeVisible()
    await page.getByRole('tab', { name: /Previously downloaded/ }).click()
    await expect(page.getByRole('heading', { name: 'Download details' })).toBeVisible()
    await expect(page.getByLabel('Example file tree')).toHaveCSS('white-space', 'pre')
    await expect(page.getByText('Completed', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Restore to cart' }).click()
    await page.getByRole('menuitem', { name: 'Replace cart' }).click()
    await page.getByRole('button', { name: 'Confirm' }).click()
    await expect(page.getByText('1 of 1 selected')).toBeVisible()
    await expect(page.getByRole('radio', { name: /^ZIP/i })).toBeChecked()
    await expect(page.getByRole('switch', { name: 'Union all by archive path' })).toBeChecked()
    await expect(page.getByText(/^pdsimg-atlas-zip_\d{4}-\d{2}-\d{2}T\d{2}_\d{2}_\d{2}_\d{3}\.zip$/)).toBeVisible()

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('tab', { name: /Previously downloaded/ }).click()
    const row = page.getByRole('button', { name: /Saved ZIP/ })
    await expect(row.getByText('120.6 MiB', { exact: true })).toHaveCSS('white-space', 'nowrap')
    await row.click()
    const tree = page.getByRole('region', { name: 'Download details' }).getByLabel('Example file tree')
    await expect(tree).toHaveCSS('white-space', 'pre')
    expect(await tree.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
})

test('cart names, shortened paths and responsive layouts keep items readable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const uri = 'atlas:pds4:mission:craft:/bundle/data/sol/long-folder-name/'
    await page.addInitScript((folderUri) => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([
            { type: 'query', item: { query: { bool: { must: [
                { term: { 'gather.common.mission': 'mars_2020' } },
                { match: { instrument: 'navcam' } },
            ] } }, related: { src: { count: 2, size: 1048576 } } } },
            { type: 'directory', item: { uri: folderUri } },
        ]))
    }, uri)
    await page.goto('/cart')
    const first = page.locator('[cart-index="0"]')
    const second = page.locator('[cart-index="1"]')
    await expect(first.getByRole('heading', { name: 'mission=mars_2020 / instrument=navcam' })).toBeVisible()
    await expect(second.getByRole('heading', { name: 'long-folder-name' })).toBeVisible()
    const grid = page.locator('#CartViewContent')
    await expect.poll(async () => {
        const [left, right] = await Promise.all([first.boundingBox(), second.boundingBox()])
        const { start, end } = await grid.evaluate((element) => {
            const bounds = element.getBoundingClientRect()
            return { start: bounds.left, end: bounds.left + element.clientWidth }
        })
        return Math.max(Math.abs(left.y - right.y), Math.abs((left.x - start) - (end - right.x - right.width)))
    }).toBeLessThan(2)
    const title = first.getByRole('heading')
    await expect(title).toHaveCSS('-webkit-line-clamp', '2')
    expect((await title.boundingBox()).y).toBeGreaterThan((await first.getByText('Search query', { exact: true }).boundingBox()).y)
    for (const label of ['Remove selected items', 'Empty cart']) {
        await page.getByRole('button', { name: label, exact: true }).hover()
        await expect(page.getByRole('tooltip', { name: label, exact: true })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'browser zip download button' })).toContainText('MiB')
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await expect(title).toHaveCSS('white-space', 'nowrap')
    await expect(title).toHaveCSS('text-overflow', 'ellipsis')
    await expect(first.locator('code')).toHaveText('mission=mars_2020 / instrument=navcam')
    await expect(second.locator('code')).toHaveAttribute('title', uri)
    await expect(second.locator('code')).toHaveText('/bundle/data/sol/long-folder-name/')
    const checkbox = await second.getByRole('checkbox').boundingBox()
    expect(checkbox.x - (await second.boundingBox()).x).toBeLessThan(20)

    await page.setViewportSize({ width: 1440, height: 900 })
    const tabs = await page.getByRole('tablist').boundingBox()
    const panel = await grid.boundingBox()
    expect(Math.abs(tabs.x + tabs.width - panel.x - panel.width)).toBeLessThan(2)
})
