import { expect, test } from '@playwright/test'
import { archiveRelativePath, archiveScriptLine, createArchiveLayout, downloadFilename, downloadTimestamp } from '../../src/core/downloaders/archiveLayout'
import { cartEntryIdentity, historyLimit, historyStorageKey, readHistory, writeHistory } from '../../src/core/downloaders/downloadHistory'

test('union uses archive paths and rejects traversal and directories', () => {
    expect(archiveRelativePath('atlas:pds4:mars_2020:perseverance:/bundle/data/sol/image.IMG::42')).toBe('bundle/data/sol/image.IMG')
    expect(archiveRelativePath('https://pds-imaging.jpl.nasa.gov/archive/bundle/a%20b.img')).toBe('bundle/a b.img')
    for (const path of ['bundle/', 'bundle/../file', 'bundle/%2e%2e/file', 'bundle/a%2fb']) {
        expect(archiveRelativePath(path)).toBeNull()
    }
})

test('union deduplicates matching products and keeps conflicting releases', () => {
    const add = createArchiveLayout()
    const uri = 'atlas:pds4:mission:craft:/bundle/product.img'
    expect(add(uri, 2)).toEqual({ path: 'bundle/product.img', duplicate: false })
    expect(add(uri + '::2')).toEqual({ path: 'bundle/product.img', duplicate: true })
    expect(add(uri, 1)).toEqual({ path: 'bundle/product__release_1.img', duplicate: false })
    expect(add(uri, 1)).toEqual({ path: 'bundle/product__release_1.img', duplicate: true })
    expect(add('/metadata.json', 1)).toEqual({ path: 'metadata__release_1.json', duplicate: false })
})

test('download names and shell destinations share the timestamp format', () => {
    const stamp = downloadTimestamp(new Date('2026-12-04T00:18:31.439Z'))
    expect(stamp).toBe('2026-12-04T00_18_31_439')
    for (const method of ['zip', 'wget', 'curl', 'csv', 'txt']) {
        const ext = ['wget', 'curl'].includes(method) ? 'sh' : method
        expect(downloadFilename(method, stamp, ext)).toBe(`pdsimg-atlas-${method}_${stamp}.${ext}`)
    }
    expect(archiveScriptLine('wget', 'stamp', 'bundle/a b.img', 'https://example.test/1')).toBe(
        "mkdir -p './pdsimg-atlas-wget_stamp/bundle' && wget -q --show-progress -O './pdsimg-atlas-wget_stamp/bundle/a b.img' -- 'https://example.test/1'\n"
    )
    expect(archiveScriptLine('curl', 'stamp', 'bundle/a b.img', 'https://example.test/1')).toBe(
        "curl -sSL# --create-dirs -o './pdsimg-atlas-curl_stamp/bundle/a b.img' -- 'https://example.test/1'\n"
    )
})

test('history round-trips bounded snapshots and tolerates corrupt storage', () => {
    const values = new Map()
    const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) }
    const items = [{ type: 'file', item: { uri: '/bundle/product.img', release_id: 1 } }]
    const entries = Array.from({ length: historyLimit + 1 }, (_, id) => ({
        id: String(id), name: 'Snapshot', method: 'zip', filename: 'artifact.zip',
        date: '2026-12-04T00:18:31.439Z', items, productKeys: ['src'], union: true,
        count: 1, size: 1024, status: 'Completed',
    }))
    expect(writeHistory(entries, storage)).toBe(true)
    expect(readHistory(storage)).toEqual(entries.slice(0, historyLimit))
    expect(cartEntryIdentity(items[0])).not.toBe(cartEntryIdentity({
        ...items[0], item: { ...items[0].item, release_id: 2 },
    }))
    values.set(historyStorageKey, '{')
    expect(readHistory(storage)).toEqual([])
})
