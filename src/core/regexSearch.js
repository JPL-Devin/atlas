import { HASH_PATHS } from './constants'

export const REGEX_PAGE_SIZE = 200
export const REGEX_HIT_LIMIT = 10000
export const ATLAS_URI_PREFIX = 'atlas:'
export const REGEX_SEGMENTS = ['standard', 'mission', 'spacecraft', 'container']
export const REGEX_SEGMENT_LABELS = ['Standard', 'Mission', 'Spacecraft', 'Bundle / volume']

const reserved = /[\\.?+*|{}[\]()"#@&<>~]/g
const exactSegment = String.raw`(?:\\[\\.?+*|{}\[\]()"#@&<>~]|[^\\/:.?+*|{}\[\]()"#@&<>~])+`
const colon = String.raw`\\?:`
const slash = String.raw`\\?/`
const uriHead = new RegExp('^(pds[34])' + colon + '(' + exactSegment + ')' + colon +
    '(' + exactSegment + ')' + colon + slash)
const bundleHead = new RegExp('^(' + exactSegment + ')(?=' + slash + '|$)')
const bundleBeforeWildcard = new RegExp('^(' + exactSegment + String.raw`)(?=\.\*)`)
const segmentParams = ['std', 'mission', 'sc', 'bundle']

export function newRegexSegments() {
    return REGEX_SEGMENTS.map(() => ({ mode: 'any' }))
}

function readLegacyDraft(params) {
    try {
        const segments = JSON.parse(params.get('segments'))
        const valid = Array.isArray(segments) && segments.length === REGEX_SEGMENTS.length &&
            segments.every((segment, i) => segment && (
                segment.mode === 'any' || (segment.mode === 'omit' && i === 3) ||
                (['exact', 'custom'].includes(segment.mode) && typeof segment.value === 'string')
            ))
        return valid ? { segments, remainder: params.get('remainder') ?? '' } : null
    } catch {
        return null
    }
}

function readCellDraft(params) {
    const remainder = params.get('path')
    const values = segmentParams.map(name => params.get(name))
    if (remainder === null || values.includes(null)) {return null}
    const segments = values.map((value, i) => {
        if (value === '*') {return { mode: 'any' }}
        if (value === '-') {return i === 3 ? { mode: 'omit' } : null}
        if (value.startsWith('~')) {return { mode: 'custom', value: value.slice(1) }}
        return { mode: 'exact', value }
    })
    return segments.includes(null) || validateRegexDraft(segments, remainder) ? null : { segments, remainder }
}

export function validateRegexSegment({ mode, value }) {
    if (mode !== 'custom' && mode !== 'exact') {return ''}
    if (!value.trim()) {return 'Enter a value or select Any.'}
    if (/[:/]/.test(value)) {return 'Do not include the URI separators : or / in this field.'}
    return mode === 'custom' ? validateRegexPattern(value) : ''
}

export function composeRegexSegment({ mode, value }) {
    if (mode === 'any') {return '.*'}
    if (mode === 'omit') {return ''}
    if (mode === 'custom') {return '(' + value + ')'}
    return value.replace(reserved, '\\$&')
}

export function composeRegexSuffix(segments, remainder) {
    if (!segments) {return regexPatternSuffix(remainder)}
    const separators = ['', ':', ':', ':/']
    let suffix = ''
    let previousAny = false
    segments.forEach((segment, index) => {
        if (segment.mode !== 'any' || !previousAny) {
            suffix += separators[index] + composeRegexSegment(segment)
        }
        previousAny = segment.mode === 'any'
    })
    if (previousAny && /^\.\*(?![?+*{])/.test(remainder)) {
        remainder = remainder.slice(2)
    }
    return suffix + remainder
}

function composeUncollapsedSuffix(segments, remainder) {
    const values = segments.map(composeRegexSegment)
    return values.slice(0, 3).join(':') + ':/' + values[3] + remainder
}

function hasTopLevelOperator(value) {
    let depth = 0
    let brackets = false
    let quoted = false
    for (let i = 0; i < value.length; i++) {
        const char = value[i]
        if (char === '\\') {i++}
        else if (brackets) {if (char === ']') {brackets = false}}
        else if (char === '"') {quoted = !quoted}
        else if (!quoted) {
            if (char === '[') {brackets = true}
            else if (char === '(') {depth++}
            else if (char === ')') {depth--}
            else if (!depth && (char === '|' || char === '&')) {return true}
        }
    }
    return false
}

export function validateRegexDraft(segments, remainder) {
    if (segments) {
        const segmentWarning = segments.map(validateRegexSegment).find(Boolean)
        if (segmentWarning) {return segmentWarning}
        if (hasTopLevelOperator(remainder)) {return 'Group path alternatives and intersections in parentheses.'}
        if (/^[?+*{]/.test(remainder)) {return 'Start the path with a character, slash, or group before repeating it.'}
    }
    return validateRegexPattern(remainder)
}

// Index of each top-level occurrence of `char`, outside groups, classes and quotes.
function topLevelIndexes(value, char) {
    const found = []
    let depth = 0
    let brackets = false
    let quoted = false
    for (let i = 0; i < value.length; i++) {
        const current = value[i]
        if (current === '\\') {i++}
        else if (brackets) {if (current === ']') {brackets = false}}
        else if (current === '"') {quoted = !quoted}
        else if (!quoted) {
            if (current === '[') {brackets = true}
            else if (current === '(') {depth++}
            else if (current === ')') {
                depth--
                if (!depth && current === char) {found.push(i)}
            } else if (!depth && current === char) {found.push(i)}
        }
    }
    return found
}

function readSegment(text) {
    if (text === '.*') {return { mode: 'any' }}
    if (new RegExp('^' + exactSegment + '$').test(text)) {return { mode: 'exact', value: text.replace(/\\(.)/g, '$1') }}
    const inner = text.slice(1, -1)
    return /^\(.+\)$/.test(text) && !validateRegexPattern(inner) ? { mode: 'custom', value: inner } : null
}

// Splits a composed pattern with Any or custom fields back into its fields.
function parseComposedDraft(suffix) {
    const colons = topLevelIndexes(suffix, ':')
    if (colons.length < 3 || suffix[colons[2] + 1] !== '/') {return null}
    const segments = [0, 1, 2].map(i => readSegment(suffix.slice(i ? colons[i - 1] + 1 : 0, colons[i])))
    if (segments.includes(null)) {return null}
    const path = suffix.slice(colons[2] + 2)
    // An exact bundle may be followed directly by the default `.*` path, with no slash.
    const end = path.startsWith('.*') ? 2
        : path.startsWith('(') ? (topLevelIndexes(path, ')')[0] ?? -1) + 1
            : bundleBeforeWildcard.exec(path)?.[1].length ?? topLevelIndexes(path, '/')[0] ?? path.length
    const container = end ? readSegment(path.slice(0, end)) : null
    segments.push(container ?? { mode: 'omit' })
    const remainder = container ? path.slice(end) : path
    return !validateRegexDraft(segments, remainder) && composeUncollapsedSuffix(segments, remainder) === suffix
        ? { segments, remainder } : null
}

export function parseRegexDraft(pattern) {
    const suffix = regexPatternSuffix(pattern)
    if (!suffix) {return { segments: newRegexSegments(), remainder: '.*' }}
    const composed = parseComposedDraft(suffix)
    if (composed) {return composed}
    const head = uriHead.exec(suffix)
    if (head) {
        const path = suffix.slice(head[0].length)
        const container = bundleHead.exec(path)?.[1]
        if (!path || container || new RegExp('^' + slash + '|^\\.\\*').test(path)) {
            const segments = head.slice(1).map(value => ({ mode: 'exact', value: value.replace(/\\(.)/g, '$1') }))
            segments.push(container ? { mode: 'exact', value: container.replace(/\\(.)/g, '$1') } : { mode: 'omit' })
            const remainder = path.slice(container?.length ?? 0).replace(/^\\\//, '/')
            if (!validateRegexDraft(segments, remainder)) {return { segments, remainder }}
        }
    }
    return { segments: null, remainder: suffix }
}

export function regexPatternSuffix(pattern) {
    // Older saved patterns may match the prefix with a wildcard, as in `atlas.*example.*`.
    return pattern.replace(/^(?:atlas\\?:)+/i, '').replace(/^atlas(?=\.\*)/i, '')
}

export function atlasRegexPattern(pattern) {
    const suffix = regexPatternSuffix(pattern)
    return suffix.trim() ? ATLAS_URI_PREFIX + suffix : ''
}

export function readRegexSearch(search) {
    const params = new URLSearchParams(search)
    const page = Number(params.get('page'))
    const suffix = regexPatternSuffix(params.get('pattern') ?? '')
    const scope = params.get('scope') ?? ''
    const stored = readCellDraft(params) ?? readLegacyDraft(params)
    // An Archive Explorer scope identifies the bundle boundary even without a separating slash.
    const scoped = !stored && scope ? scopedRegexDraft(scope) : null
    const fromScope = scoped?.segments && composeUncollapsedSuffix(scoped.segments, scoped.remainder) === suffix
    const draft = stored ?? (fromScope ? scoped : !suffix && params.has('pattern')
        ? { segments: null, remainder: '' } : parseRegexDraft(suffix))
    // Keep the raw request for noncanonical legacy patterns, such as escaped URI separators.
    const composed = draft.segments && composeUncollapsedSuffix(draft.segments, draft.remainder) === suffix
    return {
        ...draft,
        pattern: stored || composed || !params.has('pattern') ? composeRegexSuffix(draft.segments, draft.remainder) : suffix,
        caseSensitive: params.get('case') === '1',
        includeDirectories: params.get('dirs') === '1',
        scope,
        fromCart: params.get('from') === 'cart',
        page: Number.isSafeInteger(page) ? Math.max(1, Math.min(REGEX_HIT_LIMIT / REGEX_PAGE_SIZE, page)) : 1,
    }
}

export function regexSearchPath({ pattern = '', segments, remainder = '', caseSensitive, includeDirectories, scope, fromCart, page = 1 } = {}) {
    const params = new URLSearchParams({
        pattern: atlasRegexPattern(segments && pattern ? composeUncollapsedSuffix(segments, remainder) : pattern),
        case: caseSensitive ? '1' : '0',
        dirs: includeDirectories ? '1' : '0',
        page: String(page),
    })
    if (scope) {params.set('scope', scope)}
    if (fromCart) {params.set('from', 'cart')}
    return `${HASH_PATHS.regex}?${params}`
}

function scopedRegexDraft(scope) {
    const escaped = scope.replace(/[\\/:.?+*|{}[\]()"#@&<>~]/g, '\\$&')
    const draft = parseRegexDraft(escaped)
    return draft.segments
        ? { ...draft, remainder: draft.remainder + '.*' }
        : { pattern: escaped + '.*' }
}

export function scopedRegexSearchPath(scope) {
    if (!scope) {return HASH_PATHS.regex}
    return regexSearchPath({ scope, pattern: scope, ...scopedRegexDraft(scope) })
}

export function validateRegexPattern(pattern) {
    let quoted = false
    let inClass = false
    let groups = 0
    for (let i = 0; i < pattern.length; i++) {
        const char = pattern[i]
        if (char === '\\') {
            if (++i === pattern.length) {return 'Escape a character after the final backslash.'}
        } else if (inClass) {
            if (char === ']') {inClass = false}
        } else if (char === '"') {
            quoted = !quoted
        } else if (!quoted) {
            if (char === '[') {inClass = true}
            if (char === '(') {groups++}
            if (char === ')' && --groups < 0) {return 'Remove the unmatched closing parenthesis.'}
        }
    }
    if (quoted) {return 'Close the quoted text with a double quote.'}
    if (inClass) {return 'Close the character class with a bracket (]).'}
    if (groups) {return 'Close the group with a right parenthesis.'}
    return ''
}
