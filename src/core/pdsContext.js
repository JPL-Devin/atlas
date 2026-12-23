import { useEffect, useMemo, useState } from 'react'

export const PDS_SEARCH_API_BASE = 'https://pds.nasa.gov/api/search/1/products'

const DESCRIPTION_FIELDS = [
    'pds:Instrument.pds:description',
    'pds:Instrument_Host.pds:description',
    'pds:Investigation.pds:description',
    'pds:Target.pds:description',
    'pds:Telescope.pds:description',
    'pds:Facility.pds:description',
]

const REQUEST_FIELDS = [
    'title',
    'ops:Label_File_Info.ops:file_ref',
    ...DESCRIPTION_FIELDS,
].join(',')

const ABBREVIATIONS = new Set([
    'e.g.',
    'i.e.',
    'al.',
    'u.s.',
    'u.s.a.',
    'dr.',
    'mr.',
    'mrs.',
    'ms.',
    'prof.',
    'st.',
    'vs.',
    'no.',
    'nos.',
    'fig.',
    'figs.',
    'approx.',
    'ca.',
    'vol.',
    'rev.',
    'eq.',
    'sec.',
    'jr.',
    'sr.',
    'inc.',
    'ltd.',
    'etc.',
    'jan.',
    'feb.',
    'mar.',
    'apr.',
    'jun.',
    'jul.',
    'aug.',
    'sep.',
    'sept.',
    'oct.',
    'nov.',
    'dec.',
])

const MAX_FIRST_SENTENCE_FOR_SECOND = 220
const MAX_TWO_SENTENCE_LENGTH = 380
const MAX_SINGLE_SENTENCE_LENGTH = 420
const TRUNCATE_TARGET_LENGTH = 380

const resultCache = new Map()
const inflightCache = new Map()

const isBoilerplateDescription = (text) => {
    const trimmed = text.trim()
    if (!trimmed) {
        return true
    }
    const lower = trimmed.toLowerCase()
    if (lower === 'none' || lower === 'n/a' || lower === 'unk' || lower === 'unknown') {
        return true
    }
    if (lower.startsWith('satellite of:')) {
        return true
    }
    if (trimmed.includes('SIMBAD') || trimmed.includes('J2000')) {
        return true
    }
    return false
}

const CITATION_PREAMBLE_RE =
    /^(?:The following information is (?:taken|adapted|copied|modified) from|Copied from|Modified from)\b/i

const ASCII_HEADER_RE =
    /^(?:(?:Instrument|Mission|Spacecraft|Target)?\s*Overview|Introduction|Description|Summary)\s*[=\-_]{3,}\s*/i

const stripLeadingBoilerplate = (text) => {
    let cleaned = text.replace(/\s+/g, ' ').trim()

    if (CITATION_PREAMBLE_RE.test(cleaned)) {
        const parts = splitSentences(cleaned)
        if (parts.length > 1) {
            cleaned = parts.slice(1).join(' ').trim()
        }
    }

    cleaned = cleaned.replace(ASCII_HEADER_RE, '')

    return cleaned.trim()
}

const splitSentences = (text) => {
    const sentences = []
    let start = 0

    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i]
        if (ch !== '.' && ch !== '!' && ch !== '?') {
            continue
        }

        const isEnd = i === text.length - 1
        const nextIsBoundary =
            !isEnd &&
            text[i + 1] === ' ' &&
            i + 2 < text.length &&
            /[A-Z0-9("“]/.test(text[i + 2])

        if (!isEnd && !nextIsBoundary) {
            continue
        }

        if (ch === '.') {
            const before = text.slice(start, i + 1)
            const tokenMatch = before.match(/([A-Za-z0-9.]+)$/)
            const token = tokenMatch ? tokenMatch[1] : ''
            if (ABBREVIATIONS.has(token.toLowerCase())) {
                continue
            }
            if (/^[A-Z]\.$/.test(token)) {
                continue
            }
        }

        const sentence = text.slice(start, i + 1).trim()
        if (sentence) {
            sentences.push(sentence)
        }
        start = i + 1
        while (start < text.length && text[start] === ' ') {
            start += 1
        }
    }

    const remainder = text.slice(start).trim()
    if (remainder) {
        sentences.push(remainder)
    }

    return sentences
}

const truncateAtWordBoundary = (text, maxLength) => {
    if (text.length <= maxLength) {
        return text
    }
    const slice = text.slice(0, maxLength)
    const lastSpace = slice.lastIndexOf(' ')
    const cut = lastSpace > maxLength * 0.6 ? slice.slice(0, lastSpace) : slice
    return `${cut.replace(/[,;:\s]+$/, '')}\u2026`
}

/**
 * Extract a concise 1-2 sentence tooltip description from a raw PDS4 context
 * `<description>` string, rejecting empty/boilerplate target strings and
 * stripping leading ASCII section headers.
 */
export const extractShortPdsDescription = (raw) => {
    if (typeof raw !== 'string') {
        return null
    }
    if (isBoilerplateDescription(raw)) {
        return null
    }

    const cleaned = stripLeadingBoilerplate(raw)
    if (!cleaned || isBoilerplateDescription(cleaned)) {
        return null
    }

    const sentences = splitSentences(cleaned)
    if (sentences.length === 0) {
        return null
    }

    const first = sentences[0]
    if (first.length > MAX_SINGLE_SENTENCE_LENGTH) {
        return truncateAtWordBoundary(first, TRUNCATE_TARGET_LENGTH)
    }

    if (
        sentences.length > 1 &&
        first.length < MAX_FIRST_SENTENCE_FOR_SECOND &&
        first.length + 1 + sentences[1].length <= MAX_TWO_SENTENCE_LENGTH
    ) {
        return `${first} ${sentences[1]}`
    }

    return first
}

export const buildPdsProductUrl = (pdsLid) => {
    if (!pdsLid) {
        return null
    }
    return `${PDS_SEARCH_API_BASE}/${encodeURIComponent(pdsLid)}?fields=${encodeURIComponent(REQUEST_FIELDS)}`
}

const parseApiResponse = (payload) => {
    const props = payload?.properties || payload?.data?.[0]?.properties || null
    if (!props) {
        return null
    }

    let rawDescription = null
    for (let i = 0; i < DESCRIPTION_FIELDS.length; i += 1) {
        const val = props[DESCRIPTION_FIELDS[i]]
        if (Array.isArray(val) && val[0]) {
            rawDescription = val[0]
            break
        }
        if (typeof val === 'string' && val) {
            rawDescription = val
            break
        }
    }

    const fileRef = props['ops:Label_File_Info.ops:file_ref']
    const xmlUrl = Array.isArray(fileRef) ? fileRef[0] || null : fileRef || null

    return {
        description: extractShortPdsDescription(rawDescription),
        xmlUrl,
    }
}

export const getCachedPdsContext = (pdsLid) => {
    if (!pdsLid || !resultCache.has(pdsLid)) {
        return undefined
    }
    return resultCache.get(pdsLid)
}

export const clearPdsContextCache = () => {
    resultCache.clear()
    inflightCache.clear()
}

/**
 * Fetch and cache a single PDS4 context product from the PDS Search API.
 * Silently resolves to null on network/CORS errors so callers fall back to
 * static Atlas blurbs and sourceUrl links.
 */
export const fetchPdsContext = (pdsLid) => {
    if (!pdsLid || typeof fetch !== 'function') {
        return Promise.resolve(null)
    }

    if (resultCache.has(pdsLid)) {
        return Promise.resolve(resultCache.get(pdsLid))
    }

    if (inflightCache.has(pdsLid)) {
        return inflightCache.get(pdsLid)
    }

    const url = buildPdsProductUrl(pdsLid)
    const promise = fetch(url, {
        headers: { Accept: 'application/json' },
    })
        .then((response) => {
            if (!response.ok) {
                return null
            }
            return response.json()
        })
        .then((payload) => {
            const parsed = payload ? parseApiResponse(payload) : null
            resultCache.set(pdsLid, parsed)
            inflightCache.delete(pdsLid)
            return parsed
        })
        .catch(() => {
            resultCache.set(pdsLid, null)
            inflightCache.delete(pdsLid)
            return null
        })

    inflightCache.set(pdsLid, promise)
    return promise
}

/**
 * React hook that lazily enriches tooltip/card blurb entries with live 1-2
 * sentence descriptions and XML URLs from the PDS Search API when `enabled` is true.
 */
export const usePdsContext = (infos, enabled = true) => {
    const [, setVersion] = useState(0)

    const lidKey = useMemo(
        () =>
            (infos || [])
                .map((info) => info?.pdsLid || '')
                .filter(Boolean)
                .join('|'),
        [infos]
    )

    useEffect(() => {
        if (!enabled || !lidKey) {
            return undefined
        }

        let cancelled = false
        const lids = lidKey.split('|')
        const pending = lids.filter((lid) => !resultCache.has(lid))

        if (pending.length === 0) {
            return undefined
        }

        Promise.all(pending.map((lid) => fetchPdsContext(lid))).then(() => {
            if (!cancelled) {
                setVersion((v) => v + 1)
            }
        })

        return () => {
            cancelled = true
        }
    }, [enabled, lidKey])

    return (infos || []).map((info) => {
        if (!info) {
            return info
        }
        const cached = info.pdsLid ? resultCache.get(info.pdsLid) : null
        const blurb =
            cached?.description && !info.preferCuratedBlurb ? cached.description : info.blurb
        const xmlUrl = cached?.xmlUrl || info.sourceUrl || null

        if (blurb === info.blurb && xmlUrl === (info.xmlUrl || null)) {
            return info
        }
        return {
            ...info,
            blurb,
            xmlUrl,
        }
    })
}
