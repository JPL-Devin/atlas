import { getPDSUrl } from '../utils'

export const downloadTimestamp = (date = new Date()) =>
    date.toISOString().replace(/[:.]/g, '_').replace(/Z$/, '')

export const downloadFilename = (method, timestamp, extension = method) =>
    `pdsimg-atlas-${method}_${timestamp}.${extension}`

export const scriptExtension = (method, union, userAgent) =>
    method === 'curl' && !union && userAgent.includes('Windows') ? 'bat' : 'sh'

export const scriptOutputDirectory = (method, timestamp) =>
    downloadFilename(method, timestamp, 'sh').slice(0, -3)

const directoryPath = (uri) => archiveRelativePath(uri?.replace(/\/+$/, ''))
const directoryName = (uri) => directoryPath(uri)?.split('/').pop()

export const inArchiveDirectory = (directoryUri, productUri) => {
    const directory = directoryPath(directoryUri)
    const path = archiveRelativePath(productUri)
    return Boolean(directory && path?.startsWith(directory + '/'))
}

export const folderDownloadQuery = (uri) => {
    if (!directoryPath(uri) || /^https?:/i.test(uri) || [...uri].some((character) => character.charCodeAt(0) < 32)) {return null}
    const pathStart = uri.indexOf(':/')
    const prefix = uri.replace(/\/+$/, '') + '/'
    const scope = [...prefix].map((character, index) =>
        character === '*' && index < pathStart ? character :
            '+-=&|><!(){}[]^"~*?:\\/'.includes(character) || /\s/.test(character) ? '\\' + character : character
    ).join('')
    return {
        bool: { must: [
            { query_string: { query: scope + '*', default_field: 'uri' } },
            { match: { 'archive.fs_type': 'file' } },
        ] },
    }
}

export const zipItemDirectory = (entry, index) =>
    (entry.type === 'directory' && directoryName(entry.item.uri)) || `${index}_${entry.type}`

const relativeToDirectory = (directoryUri, uri) => {
    const directory = directoryPath(directoryUri)
    const path = archiveRelativePath(uri)
    if (!path) {return null}
    if (directory && path.startsWith(directory + '/')) {return path.slice(directory.length + 1)}
    return null
}

export const zipItemPath = (entry, index, uri) => {
    const path = entry.type === 'directory' ? relativeToDirectory(entry.item.uri, uri) : archiveFilename(uri)
    return path ? `${zipItemDirectory(entry, index)}/${path}` : null
}

export const scriptItemDirectory = (uri) => directoryName(uri) || ''

export const scriptItemPath = (directoryUri, uri) => {
    if (!directoryUri) {return archiveFilename(uri)}
    const path = relativeToDirectory(directoryUri, uri)
    if (!path) {return null}
    const directory = scriptItemDirectory(directoryUri)
    return directory ? `${directory}/${path}` : path
}

export const itemProductUri = (item, key) => key === 'src' ? item.uri : item.related?.[key]?.uri

const literalPercents = (value) => value.replace(/%(?![\da-f]{2})/gi, '%25')

export const archiveDownloadUrl = (uri, releaseId) => {
    if (typeof uri !== 'string') {return null}
    const path = literalPercents(uri)
    if (/^https?:\/\//i.test(path)) {
        try {return new URL(path).href} catch {return null}
    }
    return getPDSUrl(path.replace(/[ "#?<>|]/g, (character) => encodeURIComponent(character)), releaseId)
}

export const archiveRelativePath = (uri) => {
    if (typeof uri !== 'string') {
        return null
    }
    let path
    if (/^https?:\/\//i.test(uri)) {
        try {
            path = new URL(uri).pathname.replace(/^\/archive\//, '').split('::')[0]
        } catch {
            return null
        }
    } else {
        const separator = uri.startsWith('/') ? -1 : uri.indexOf(':/')
        path = (separator === -1 ? uri : uri.slice(separator + 1)).split('::')[0]
    }
    const segments = path.split('/').filter(Boolean)
    if (!segments.length || path.endsWith('/')) {
        return null
    }
    const safeSegments = []
    for (const segment of segments) {
        let decoded
        try {
            decoded = decodeURIComponent(literalPercents(segment))
        } catch {
            return null
        }
        if (
            decoded === '.' ||
            decoded === '..' ||
            /[\\/]/.test(decoded) ||
            [...decoded].some((character) => character.charCodeAt(0) < 32)
        ) {
            return null
        }
        safeSegments.push(decoded)
    }
    return safeSegments.join('/')
}

const archiveFilename = (uri) => archiveRelativePath(uri)?.split('/').pop()

const windowsName = (name) => {
    const safe = name.replace(/[<>"|?*]/g, '_').replace(/[. ]+$/, '_')
    return /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:[. ]|$)/i.test(safe) ? '_' + safe : safe
}

const suffix = (name, value) => {
    const dot = name.lastIndexOf('.')
    return dot > 0 ? name.slice(0, dot) + value + name.slice(dot) : name + value
}

export const createArchiveLayout = ({ union = true, batch = false, metadata = union } = {}) => {
    const root = { names: new Map(metadata ? [['metadata.json', 2]] : []), directories: new Map() }
    const reserve = (parent, raw, release) => {
        const portable = raw.replace(/:/g, '_')
        const name = batch ? windowsName(portable) : portable
        const key = (value) => batch ? value.toLowerCase() : value
        let candidate = name
        if (release != null && parent.names.has(key(candidate))) {
            candidate = suffix(name, '__release_' + release)
        }
        const base = candidate
        if (parent.names.has(key(base))) {
            let index = parent.names.get(key(base))
            do {
                candidate = suffix(base, '__' + index++)
            } while (parent.names.has(key(candidate)))
            parent.names.set(key(base), index)
        }
        parent.names.set(key(candidate), 2)
        return candidate
    }
    const directory = (parts) => {
        let parent = root
        const names = parts.map((part) => {
            if (!parent.directories.has(part)) {
                const name = reserve(parent, part)
                parent.directories.set(part, { name, names: new Map(), directories: new Map() })
            }
            parent = parent.directories.get(part)
            return parent.name
        })
        return { parent, names }
    }
    const products = new Map()
    const allocate = (uri, releaseId, localPath) => {
        const path = archiveRelativePath(uri)
        const target = union ? path : localPath
        if (!path || !target) {
            return null
        }
        const releaseKey = releaseId ?? uri.split('::')[1]
        const identity = JSON.stringify([path, String(releaseKey ?? '')])
        if (union && products.has(identity)) {
            return { path: products.get(identity), duplicate: true }
        }
        const parts = target.split('/')
        const leaf = parts.pop()
        const { parent, names } = directory(parts)
        const release = union ? (String(releaseKey ?? '').trim() || 'unknown').replace(/[^\w-]/g, '_') : null
        const destination = [...names, reserve(parent, leaf, release)].join('/')
        if (union) {products.set(identity, destination)}
        return { path: destination, duplicate: false }
    }
    allocate.directory = (path) => directory(path.split('/')).names.join('/')
    return allocate
}

const quote = (value) => "'" + String(value).replace(/'/g, "'\"'\"'") + "'"
const controlCharacter = (value) => [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
const batchQuote = (value) => '"' + value.replace(/%/g, '%%') + '"'

export const archiveScriptLine = (method, timestamp, destination, url, { batch = false, noClobber = false } = {}) => {
    if (!destination || !/^https?:\/\//i.test(url) || controlCharacter(url)) {return null}
    const parts = destination.split('/')
    if (parts.some(part => !part || part === '.' || part === '..' || /[\\:]/.test(part) || controlCharacter(part))) {return null}
    if (batch && (/["\\]/.test(url) || parts.some(part =>
        /[<>"|?*]|[. ]$/.test(part) || /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part)
    ))) {return null}
    const path = './' + scriptOutputDirectory(method, timestamp) + '/' + destination
    const encodeArgument = batch ? batchQuote : quote
    const address = encodeArgument(url.replace(/ /g, '%20'))
    return method === 'wget'
        ? `mkdir -p ${quote(path.slice(0, path.lastIndexOf('/')))} && wget -q --show-progress${noClobber ? ' -nc' : ''} -O ${quote(path)} -- ${address}\n`
        : `curl -sSL# --globoff --create-dirs -o ${encodeArgument(path)} -- ${address}${batch ? '\r\n' : '\n'}`
}
