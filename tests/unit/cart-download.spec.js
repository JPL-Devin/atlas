import { expect, test } from '@playwright/test'
import axios from 'axios'
import { archiveDownloadUrl, archiveFilename, archiveRelativePath, archiveScriptLine, createArchiveLayout, downloadFilename, downloadTimestamp, scriptExtension, splitItemPath } from '../../src/core/downloaders/archiveLayout'
import { csvRow } from '../../src/core/downloaders/csvFormat'
import { compareCartAddedAt, readCart } from '../../src/core/cartStorage'
import { cartEntryIdentity, historyLimit, historyStorageKey, readHistory, recordDownload, writeHistory } from '../../src/core/downloaders/downloadHistory'
import { downloadPreviewTree, uniqueProductCount } from '../../src/core/downloaders/downloadPreviewTree'
import { scrollExportPages, searchExport } from '../../src/core/downloaders/exportSearch'
import { createExportFiles } from '../../src/core/downloaders/exportFiles'
import { CSVCart } from '../../src/core/downloaders/CSV'
import { CURLCart } from '../../src/core/downloaders/CURL'
import { TXTCart } from '../../src/core/downloaders/TXT'
import { WGETCart } from '../../src/core/downloaders/WGET'
import { zipSearchPage } from '../../src/core/downloaders/zipSearchPage'

test.beforeEach(() => {
    global.window = { navigator: { userAgent: 'Atlas unit test' } }
})

test.afterEach(() => {
    delete global.window
})

const browse = '/bundle/data/a.jpg'
test('cart additions sort by timestamp with stored index as a stable fallback and tiebreaker', () => {
    const entries = [30, undefined, 10, '50', 30, -1].map((addedAt, index) => ({
        type: 'file', item: { uri: `/bundle/${index}.img` }, addedAt,
    }))
    const cart = readCart(() => ({ getItem: () => JSON.stringify(entries) }), 'cart')
    const sorted = cart.map((entry, index) => ({ entry, index })).sort(compareCartAddedAt)
    expect(sorted.map(({ index }) => index)).toEqual([1, 3, 5, 2, 0, 4])
    expect(cart.map(({ addedAt }) => addedAt)).toEqual([30, undefined, 10, undefined, 30, undefined])
})

const previewItem = (type, item, checked = true) => ({ type, item, checked })
const search = previewItem('query', {
    images: [browse + '::2'],
    related: { src: { count: 20 }, browse: { count: 10 } },
})
const image = previewItem('image', {
    uri: '/bundle/data/a.img',
    release_id: 2,
    related: { browse: { uri: browse } },
})
const regex = previewItem('regex', { total: 3, related: { browse: { count: 2 } } })
const folder = previewItem('directory', { uri: '/bundle/data', total: 5 })
const preview = (items, options) => downloadPreviewTree({
    method: 'zip', union: false, root: 'example', items, productKeys: ['src'], ...options,
})
const paths = (rows, prefix = '') => rows.flatMap(({ kind, name, children }) => kind === 'folder'
    ? [prefix + name + '/', ...paths(children, prefix + name + '/')]
    : kind === 'pending' ? [] : [prefix + name])

test('export search stops at an empty page and keeps only the latest release of each path', async () => {
    const originalAdapter = axios.defaults.adapter
    const paths = []
    const source = (uri, release_id_num) => ({ _source: { uri, release_id_num } })
    const pages = [[source('/a.img', 2)], [source('/a.img', 1), source('/directory', 1)], []]
    let calls = 0
    axios.defaults.adapter = async () => {
        if (calls >= pages.length) {throw new Error('Unexpected extra scroll')}
        return { data: { _scroll_id: 'scroll', hits: { hits: pages[calls++] } } }
    }
    try {
        await searchExport({ query: { match_all: {} }, total: 99 }, ['src'], new AbortController().signal, '1m', true,
            (uri, name, release) => paths.push([uri, release]), () => {})
        expect(calls).toBe(3)
        expect(paths).toEqual([['/a.img', 2]])
    } finally {
        axios.defaults.adapter = originalAdapter
    }
})

test('all exports clear progress and show errors on rejected initial and scroll requests', async () => {
    const originalAdapter = axios.defaults.adapter
    const getState = () => ({ get: () => ({ toJS: () => [previewItem('query', { query: { match_all: {} }, total: 4 })] }) })
    try {
        for (const [exportCart, extras] of [[CSVCart, []], [TXTCart, []], [CURLCart, [false]], [WGETCart, [false]]]) {
            for (const failAt of [1, 2]) {
                let calls = 0
                const finished = []
                const errors = []
                axios.defaults.adapter = async () => {
                    if (++calls === failAt) {throw new Error('Mock search failure')}
                    return { data: { _scroll_id: 'scroll', hits: { hits: [{ _source: { uri: '/a.img' } }] } } }
                }
                await exportCart(() => {}, (value) => finished.push(value), () => {}, ['src'], 'stamp',
                    ...extras, (error) => errors.push(error))(null, getState)
                expect(calls).toBe(failAt)
                expect(finished).toEqual([false])
                expect(errors).toEqual(['Could not prepare the download. Please try again.'])
            }
        }
    } finally {
        axios.defaults.adapter = originalAdapter
    }
})

test('filtered terminal scroll pages preserve rows and end successfully', async () => {
    const hit = { _source: { uri: '/a.img' } }
    const rows = []
    const terminal = { _scroll_id: 'scroll', hits: { total: { value: 1 } } }
    await expect(scrollExportPages(
        async () => ({ data: { _scroll_id: 'scroll', hits: { hits: [hit] } } }),
        async () => ({ data: terminal }),
        (hits) => rows.push(...hits),
        new AbortController().signal
    )).resolves.toBeUndefined()
    expect(rows).toEqual([hit])
    expect(zipSearchPage(terminal, ['src'])).toEqual({ files: [], scrollId: 'scroll', done: true })
})

for (const [reason, response] of [
    ['timed out', { timed_out: true }],
    ['failed shards', { _shards: { failed: 1 } }],
    ['shard failure details', { _shards: { failures: [{ reason: { type: 'query_shard_exception' } }] } }],
    ['partial hits', { _shards: { failed: 1 }, hits: { hits: [{ _source: { uri: '/partial.img' } }] } }],
]) {
    test(`incomplete scroll page (${reason}) fails exports and ZIP`, async () => {
        const originalAdapter = axios.defaults.adapter
        const requests = []
        const paths = []
        const failedPage = { _scroll_id: 'scroll', ...response }
        axios.defaults.adapter = async ({ url }) => {
            requests.push(url)
            if (requests.length > 2) {throw new Error('Unexpected extra scroll')}
            return { data: requests.length === 1
                ? { _scroll_id: 'scroll', hits: { hits: [{ _source: { uri: '/a.img' } }] } }
                : failedPage }
        }
        try {
            await expect(searchExport({ query: { match_all: {} } }, ['src'],
                new AbortController().signal, '1m', true, (uri) => paths.push(uri), () => {}
            )).rejects.toThrow('Unexpected search response')
            expect(paths).toEqual(['/a.img'])
            expect(zipSearchPage(failedPage, ['src'])).toEqual({ files: [], done: true, failed: true })
            expect(requests).toHaveLength(2)
            for (const url of requests) {
                expect(new URLSearchParams(url.split('?')[1]).get('filter_path').split(','))
                    .toEqual(expect.arrayContaining(['timed_out', '_shards.failed', '_shards.failures']))
            }
        } finally {
            axios.defaults.adapter = originalAdapter
        }
    })
}

test('ZIP keeps a query’s newest release across pages and terminates only at scroll exhaustion', () => {
    const seen = new Set()
    const hit = (uri, release_id_num) => ({ _source: { uri, release_id_num } })
    const page = (hits) => zipSearchPage({ _scroll_id: 'scroll', hits: { hits } }, ['src'], seen)
    expect(page([hit('/a.img', 2)])).toMatchObject({ files: [{ path: '/a.img', releaseId: 2 }], done: false })
    expect(page([hit('/a.img', 1)])).toEqual({ files: [], scrollId: 'scroll', done: false })
    expect(page([hit('/b.img', 1)])).toMatchObject({ files: [{ path: '/b.img' }], done: false })
    expect(page([])).toMatchObject({ files: [], done: true })
    expect(zipSearchPage({ error: 'mock timeout' }, ['src'], seen)).toMatchObject({ files: [], done: true, failed: true })
    expect(page([
        { _source: { uri: '/dotted.dir', archive: { fs_type: 'directory' } } },
        { _source: { uri: '/LICENSE', archive: { fs_type: 'file' } } },
    ]).files).toMatchObject([{ path: '/LICENSE' }])
})

test('folder export rebuilds URI scope and ignores products outside that folder', async () => {
    const originalAdapter = axios.defaults.adapter
    const requests = []
    axios.defaults.adapter = async ({ data }) => {
        requests.push(JSON.parse(data))
        return { data: { hits: { hits: [
            { _source: { uri: '/bundle/data/a.img', archive: { size: 123 } } },
            { _source: { uri: '/bundle/data-other/a.img' } },
        ] } } }
    }
    const products = []
    const run = (uri) => searchExport({ uri }, ['src'], new AbortController().signal, '1m', true,
        (...args) => products.push(args), () => {}, 'directory')
    try {
        await expect(run('/../')).rejects.toThrow('Missing download search scope')
        expect(requests).toHaveLength(0)
        await run('/bundle/data')
        expect(requests).toHaveLength(1)
        expect(requests[0].query.bool.must[0].query_string.query).toBe('\\/bundle\\/data\\/*')
        expect(products.map(([path, , , size]) => [path, size])).toEqual([['/bundle/data/a.img', 123]])
    } finally {
        axios.defaults.adapter = originalAdapter
    }
})

test('each export part gets its header and unique filename, without empty trailing files', async () => {
    const saved = []
    const output = createExportFiles('csv', 'stamp', 'csv', 'header\r\n', (blob, name) => saved.push([name, blob]), 2)
    expect(output.finish()).toBeNull()
    expect(saved).toEqual([])
    for (const row of ['a', 'b', 'c', 'd']) {output.append(row + '\r\n')}
    expect(output.finish()).toBe('pdsimg-atlas-csv_stamp.csv')
    expect(output.stats()).toEqual({ written: 4, savedBytes: 28 })
    expect(await Promise.all(saved.map(async ([name, blob]) => [name, await blob.text()]))).toEqual([
        ['pdsimg-atlas-csv_stamp.csv', 'header\r\na\r\nb\r\n'],
        ['pdsimg-atlas-csv_stamp_part2.csv', 'header\r\nc\r\nd\r\n'],
    ])
})

test('zero-match CSV and TXT finish without saving an artifact or writing history', async () => {
    const originalAdapter = axios.defaults.adapter
    axios.defaults.adapter = async () => ({ data: { hits: { hits: [] } } })
    const historyWrites = []
    window.localStorage = { setItem: (...args) => historyWrites.push(args) }
    const getState = () => ({ get: () => ({ toJS: () => [previewItem('query', { query: { match_all: {} }, total: 4 })] }) })
    try {
        for (const exportCart of [CSVCart, TXTCart]) {
            const finished = []
            const errors = []
            await exportCart(() => {}, (value) => finished.push(value), () => {}, ['src'], 'stamp',
                (error) => errors.push(error))(null, getState)
            expect(finished).toEqual([false])
            expect(errors).toEqual(['No matching products to download.'])
        }
        expect(historyWrites).toEqual([])
    } finally {
        axios.defaults.adapter = originalAdapter
    }
})

test('ZIP preview follows checked cart order, product selection and union deduplication', () => {
    const items = [search, previewItem('file', { uri: '/unchecked.img' }, false), image, regex]
    const separate = preview(items)
    expect(separate.root).toBe('example')
    expect(paths(separate.rows)).toEqual(['0_query/', '1_image/', '1_image/a.img', '2_regex/', 'metadata.json'])
    expect(separate.rows[0].children).toEqual([{ kind: 'pending', name: 'Search query', count: 20, more: false }])
    expect(separate.rows[2].children).toEqual([{ kind: 'pending', name: 'Regex', count: 3, more: false }])
    const merged = preview(items, { union: true, productKeys: ['browse'] })
    expect(paths(merged.rows)).toEqual(['bundle/', 'bundle/data/', 'bundle/data/a.jpg', 'metadata.json'])
    expect(merged.pending).toEqual([
        { kind: 'pending', name: 'Search query', count: 9, more: true },
        { kind: 'pending', name: 'Regex', count: 2, more: false },
    ])
})

test('browse-only and query-only ZIP previews do not invent source paths', () => {
    const browseOnly = preview([image], { productKeys: ['browse'] })
    expect(paths(browseOnly.rows)).toEqual(['0_image/', '0_image/a.jpg', 'metadata.json'])
    const queryOnly = preview([search], { union: true })
    expect(paths(queryOnly.rows)).toEqual(['metadata.json'])
    expect(queryOnly.pending).toMatchObject([{ name: 'Search query', count: 20 }])
})

test('unique file count reflects selected products, duplicates and unresolved entries', () => {
    const sameBrowse = previewItem('image', {
        release_id: 2,
        related: { browse: { uri: 'https://example.test/archive/bundle/data/a.jpg' } },
    })
    const otherRelease = previewItem('image', { ...sameBrowse.item, release_id: 3 })
    expect(uniqueProductCount([image, sameBrowse, otherRelease], ['browse'])).toBe(2)
    expect(uniqueProductCount([image, sameBrowse], ['src'])).toBe(1)
    expect(uniqueProductCount([image, { ...search, checked: false }], ['browse'])).toBe(1)
    expect(uniqueProductCount([image, search], ['browse'])).toBeNull()
})

test('folder-only ZIP and scripts reflect their output layouts', () => {
    expect(preview([folder]).rows[0]).toMatchObject({ name: '0_data', children: [{ name: 'Folder', count: 5 }] })
    const sameName = previewItem('directory', { uri: '/other/data', total: 3 })
    expect(preview([folder, sameName]).rows.slice(0, 2)).toMatchObject([
        { name: '0_data', count: 5, children: [{ count: 5 }] },
        { name: '1_data', count: 3, children: [{ count: 3 }] },
    ])
    expect(paths(preview([folder], { union: true }).rows)).toEqual(['metadata.json'])
    const trailingSlashFolder = previewItem('directory', { uri: '/bundle/data/', total: 5 })
    expect(preview([trailingSlashFolder]).rows[0]).toMatchObject({ name: '0_data', children: [{ name: 'Folder', count: 5 }] })
    expect(splitItemPath(trailingSlashFolder, 0, 'https://example.test/archive/bundle/data/sol/a.img::2')).toBe('0_data/sol/a.img')
    expect(splitItemPath(trailingSlashFolder, 0, '/bundle/data/sol/a.img')).toBe('0_data/sol/a.img')
    const browseFolder = previewItem('directory', {
        uri: 'atlas:pds4:mars_2020:*:/bundle/data/', related: { src: { count: 5 }, browse: { count: 2 } },
    })
    expect(preview([browseFolder], { method: 'wget', productKeys: ['browse'] }).rows[0].children[0])
        .toMatchObject({ name: 'Folder', count: 2 })
    expect(preview([folder], { method: 'wget', productKeys: ['browse'] }).rows).toEqual([])
    const nested = 'atlas:pds4:mars_2020:perseverance:/bundle/data/a.jpg/a.jpg::2'
    expect(splitItemPath(browseFolder, 0, nested)).toBe('0_data/a.jpg/a.jpg')
    const script = preview([search, image, folder], { method: 'curl' })
    expect(paths(script.rows)).toEqual(['0_query/', '1_image/', '1_image/a.img', '2_data/'])
    expect(script.rows[0].children).toMatchObject([{ name: 'Search query', count: 20 }])
})

test('preview keeps the metadata row visible when the tree is capped', () => {
    const items = Array.from({ length: 20 }, (_, index) => previewItem('file', { uri: `/file${index}.img` }))
    const tree = preview(items)
    const names = paths(tree.rows)
    expect(names).toContain('3_file/')
    expect(names).not.toContain('4_file/')
    expect(tree.truncated).toBe(true)
    expect(names.at(-1)).toBe('metadata.json')
    expect(names).toHaveLength(9)
})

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
    expect(add('https://pds-imaging.jpl.nasa.gov/archive/bundle/product.img::2')).toEqual({ path: 'bundle/product__release_2.img', duplicate: false })
    expect(add('/bundle/product.img', 2)).toEqual({ path: 'bundle/product__release_2.img', duplicate: true })
    expect(add('/metadata.json', 1)).toEqual({ path: 'metadata__release_1.json', duplicate: false })
})

test('union keeps distinct Atlas namespaces that resolve to the same destination', () => {
    const add = createArchiveLayout()
    const first = 'atlas:pds4:mission_one:craft:/bundle/product.img'
    const second = 'atlas:pds4:mission_two:craft:/bundle/product.img'
    expect(archiveDownloadUrl(first, 2)).not.toBe(archiveDownloadUrl(second, 2))
    expect(add(first, 2)).toEqual({ path: 'bundle/product.img', duplicate: false })
    expect(add(second, 2)).toEqual({ path: 'bundle/product__release_2.img', duplicate: false })
    expect(add(second + '::2')).toEqual({ path: 'bundle/product__release_2.img', duplicate: true })
})

test('separate destinations suffix collisions and match the Windows preview', () => {
    const uris = ['/a/NUL.img', '/b/_nul.img', '/b/_nul.img', '/a/100% raw?.img']
    const allocate = createArchiveLayout({ union: false, batch: true })
    const names = uris.map((uri) => allocate(uri, 2, archiveFilename(uri)).path)
    expect(names).toEqual(['_NUL.img', '_nul__2.img', '_nul__3.img', '100% raw_.img'])
    const items = uris.map((uri) => previewItem('file', { uri }))
    const split = createArchiveLayout({ union: false, batch: true })
    const namesInFolders = items.map((item, index) => split(item.item.uri, 2, splitItemPath(item, index, item.item.uri)).path)
    expect(namesInFolders).toEqual(['0_file/_NUL.img', '1_file/_nul.img', '2_file/_nul.img', '3_file/100% raw_.img'])
    expect(paths(preview(items, { method: 'curl', batch: true }).rows).filter((path) => !path.endsWith('/'))).toEqual(namesInFolders)
    expect(scriptExtension('curl', 'Windows')).toBe('bat')
    const windowsUnion = preview(items, { method: 'curl', batch: true, union: true })
    expect(paths(windowsUnion.rows)).toContain('a/_NUL.img')
    expect(paths(windowsUnion.rows)).toContain('a/100% raw_.img')
    expect(archiveDownloadUrl(uris[3], 2)).toContain('100%25%20raw%3F.img::2')
})

test('union resolves file and directory conflicts without changing duplicate identity', () => {
    const allocate = createArchiveLayout()
    expect(allocate('/bundle/a', 1).path).toBe('bundle/a')
    expect(allocate('/bundle/a/first.img', 1).path).toBe('bundle/a__2/first.img')
    expect(allocate('/bundle/a/second.img', 1).path).toBe('bundle/a__2/second.img')
    expect(allocate('/bundle/a/first.img', 1)).toEqual({ path: 'bundle/a__2/first.img', duplicate: true })
    const reversed = createArchiveLayout()
    expect(reversed('/bundle/a/first.img', 1).path).toBe('bundle/a/first.img')
    expect(reversed('/bundle/a', 1).path).toBe('bundle/a__release_1')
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
        "curl -sSL# --globoff --create-dirs -o './pdsimg-atlas-curl_stamp/bundle/a b.img' -- 'https://example.test/1'\n"
    )
})

test('script arguments preserve ordinary punctuation and use explicit Windows filenames', () => {
    expect(archiveScriptLine('wget', 'stamp', "bundle/Mars' image.img", 'https://example.test/a b.img::2', { noClobber: true })).toBe(
        "mkdir -p './pdsimg-atlas-wget_stamp/bundle' && wget -q --show-progress -nc -O './pdsimg-atlas-wget_stamp/bundle/Mars'\"'\"' image.img' -- 'https://example.test/a%20b.img::2'\n"
    )
    expect(archiveScriptLine('curl', 'stamp', 'a & b.img', 'https://example.test/a%20b.img::2', { batch: true })).toBe(
        'curl -sSL# --globoff --create-dirs -o "./pdsimg-atlas-curl_stamp/a & b.img" -- "https://example.test/a%%20b.img::2"\r\n'
    )
    expect(archiveScriptLine('curl', 'stamp', 'bundle/../a.img', 'https://example.test/a.img')).toBeNull()
    expect(archiveScriptLine('curl', 'stamp', 'a".img', 'https://example.test/a.img', { batch: true })).toBeNull()
})

test('CSV preserves percent escapes and quotes punctuation and line breaks', () => {
    expect(csvRow('Mars, "A".img', 12, '/bundle/a\nb.img', 'https://example.test/a%20b.img')).toBe(
        '"Mars, ""A"".img",12,"/bundle/a\nb.img",https://example.test/a%20b.img\r\n'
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

test('history preserves pins and the new partial ZIP when older snapshots exceed quota', () => {
    let value
    const storage = {
        getItem: () => value,
        setItem: (key, serialized) => {
            if (JSON.parse(serialized).length > 2) {throw new DOMException('Storage full', 'QuotaExceededError')}
            value = serialized
        },
    }
    window.localStorage = storage
    const file = { type: 'file', item: { uri: '/bundle/product.img', size: 128 } }
    const pinned = {
        id: 'pin', name: 'Pinned', filename: 'pinned.zip', method: 'zip',
        date: '2026-12-04', productKeys: ['src'], items: [file], pinned: true,
    }
    expect(writeHistory([pinned, { ...pinned, id: 'old', pinned: false }], storage)).toBe(true)
    const failedPaths = Array(40).fill('a'.repeat(600))
    expect(recordDownload('zip', 'partial.zip', [file], ['src'], false, { failures: 40, savedBytes: 321, failedPaths })).toBe(true)
    expect(readHistory(storage)).toMatchObject([
        { id: 'pin' }, { filename: 'partial.zip', status: 'Partial download', failures: 40, count: 1, size: 128, savedBytes: 321 },
    ])
    expect(readHistory(storage)[1].failedPaths).toEqual(Array(25).fill('a'.repeat(512)))
})

test('saved cart and history reject malformed entries without losing valid snapshots', () => {
    const file = { type: 'file', item: { uri: '/bundle/product.img' } }
    const invalid = { type: 'file', item: { uri: 12345 } }
    const query = { type: 'query', item: { query: { match_all: {} }, images: 'not an array' } }
    const read = (entries) => ({ getItem: () => JSON.stringify(entries) })
    expect(readCart(() => read([file, invalid, query]), 'cart')).toEqual([
        file, { type: 'query', item: { query: { match_all: {} } } },
    ])
    expect(readCart(() => ({ getItem: () => { throw new Error('Blocked storage') } }), 'cart')).toEqual([])
    const snapshot = { id: 'id', name: 'name', method: 'zip', filename: 'archive.zip', date: '2026-12-04', productKeys: ['src'] }
    expect(readHistory(read([{ ...snapshot, id: 'broken', items: [invalid] }, { ...snapshot, items: [file] }]))).toEqual([
        { ...snapshot, items: [file] },
    ])
})
