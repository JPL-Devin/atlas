export const downloadTimestamp = (date = new Date()) =>
    date.toISOString().replace(/[:.]/g, '_').replace(/Z$/, '')

export const downloadFilename = (method, timestamp, extension = method) =>
    `pdsimg-atlas-${method}_${timestamp}.${extension}`

export const archiveRelativePath = (uri) => {
    if (typeof uri !== 'string') {
        return null
    }
    let path
    if (/^https?:\/\//i.test(uri)) {
        try {
            path = new URL(uri).pathname.replace(/^\/archive\//, '')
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
        const identity = JSON.stringify([uri.split('::')[0], String(releaseKey ?? '')])
        if (products.has(identity)) {
            return { path: products.get(identity), duplicate: true }
        }
        let destination = path
        if (destinations.has(destination)) {
            const lastDot = path.lastIndexOf('.')
            const extensionAt = lastDot > path.lastIndexOf('/') + 1 ? lastDot : path.length
            const release = String(releaseKey ?? 'unknown').replace(/[^\w-]/g, '_')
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

export const archiveScriptLine = (method, timestamp, destination, url) => {
    const path = './' + downloadFilename(method, timestamp, 'sh').slice(0, -3) + '/' + destination
    return method === 'wget'
        ? `mkdir -p ${quote(path.slice(0, path.lastIndexOf('/')))} && wget -q --show-progress -O ${quote(path)} -- ${quote(url)}\n`
        : `curl -sSL# --create-dirs -o ${quote(path)} -- ${quote(url)}\n`
}
