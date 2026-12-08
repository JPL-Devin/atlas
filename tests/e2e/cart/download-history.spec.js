import { expect, test } from '@playwright/test'

test('restores history settings and switches between cart views without downloading', async ({ page }) => {
    const file = {
        type: 'file',
        item: { uri: 'atlas:pds4:mission:craft:/bundle/data/product.img', related: { src: { size: 1024 } } },
    }
    await page.addInitScript((item) => {
        localStorage.setItem('ATLAS_CART', JSON.stringify([item]))
        localStorage.setItem('atlas-download-history', JSON.stringify([{
            id: 'zip-test', name: 'Saved ZIP', method: 'zip', filename: 'pdsimg-atlas-zip_stamp.zip',
            date: '2026-12-04T00:18:31.439Z', items: [item], productKeys: ['src'], size: 1024,
            count: 1, union: true, status: 'Completed',
        }]))
    }, file)
    await page.goto('/cart')
    await expect(page.getByText('1 of 1 selected')).toBeVisible()
    await expect(page.getByText(/^Downloaded /)).toBeVisible()
    await page.getByRole('button', { name: 'Deselect all', exact: true }).click()
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await expect(page.getByText('0 of 1 selected')).toBeVisible()
    await page.getByRole('tab', { name: /Previously downloaded/ }).click()
    await expect(page.getByRole('heading', { name: 'Download details' })).toBeVisible()
    await page.getByRole('button', { name: 'Restore to cart' }).click()
    await page.getByRole('menuitem', { name: 'Replace cart' }).click()
    await page.getByRole('button', { name: 'Confirm' }).click()
    await expect(page.getByText('1 of 1 selected')).toBeVisible()
    await expect(page.getByRole('radio', { name: /^ZIP/i })).toBeChecked()
    await expect(page.getByRole('switch', { name: 'Union all by archive path' })).toBeChecked()
    await expect(page.getByText('pdsimg-atlas-zip_{timestamp}.zip')).toBeVisible()
})
