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

export const zipItemPath = (entry, index, name, uri) => {
    const path = entry.type === 'directory' ? relativeToDirectory(entry.item.uri, uri) : name
    return path ? `${zipItemDirectory(entry, index)}/${path}` : null
}

export const scriptItemDirectory = (uri) => directoryName(uri) || ''

export const scriptItemPath = (directoryUri, uri, name) => {
    if (!directoryUri) {return name}
    const path = relativeToDirectory(directoryUri, uri)
    if (!path) {return null}
    const directory = scriptItemDirectory(directoryUri)
    return directory ? `${directory}/${path}` : path
}

export const itemProductUri = (item, key) => key === 'src' ? item.uri : item.related?.[key]?.uri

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
        const separator = uri.indexOf(':/')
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
            decoded = decodeURIComponent(segment)
        } catch {
            return null
        }
        if (
            decoded === '.' ||
            decoded === '..' ||
            /[\\/:]/.test(decoded) ||
            [...decoded].some((character) => character.charCodeAt(0) < 32)
        ) {
            return null
        }
        safeSegments.push(decoded)
    }
    return safeSegments.join('/')
}

export const createArchiveLayout = () => {
    const destinations = new Set(['metadata.json'])
    const products = new Map()
    return (uri, releaseId) => {
        const path = archiveRelativePath(uri)
        if (!path) {
            return null
        }
        const releaseKey = releaseId ?? uri.split('::')[1]
        const identity = JSON.stringify([path, String(releaseKey ?? '')])
        if (products.has(identity)) {
            return { path: products.get(identity), duplicate: true }
        }
        let destination = path
        if (destinations.has(destination)) {
            const lastDot = path.lastIndexOf('.')
            const extensionAt = lastDot > path.lastIndexOf('/') + 1 ? lastDot : path.length
            const release = (String(releaseKey ?? '').trim() || 'unknown').replace(/[^\w-]/g, '_')
            const stem = path.slice(0, extensionAt) + '__release_' + release
            const extension = path.slice(extensionAt)
            destination = stem + extension
            for (let index = 2; destinations.has(destination); index++) {
                destination = stem + '_' + index + extension
            }
        }
        destinations.add(destination)
        products.set(identity, destination)
        return { path: destination, duplicate: false }
    }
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
