import { HASH_PATHS } from './constants'

export const REGEX_PAGE_SIZE = 200
export const REGEX_HIT_LIMIT = 10000
export const ATLAS_URI_PREFIX = 'atlas:'

export function regexPatternSuffix(pattern) {
    return pattern.replace(/^(?:atlas\\?:)+/i, '')
}

export function atlasRegexPattern(pattern) {
    const suffix = regexPatternSuffix(pattern)
    return suffix.trim() ? ATLAS_URI_PREFIX + suffix : ''
}

export function readRegexSearch(search) {
    const params = new URLSearchParams(search)
    const page = Number(params.get('page'))
    return {
        pattern: regexPatternSuffix(params.get('pattern') ?? ''),
        caseSensitive: params.get('case') === '1',
        includeDirectories: params.get('dirs') === '1',
        scope: params.get('scope') ?? '',
        fromCart: params.get('from') === 'cart',
        page: Number.isSafeInteger(page) ? Math.max(1, Math.min(REGEX_HIT_LIMIT / REGEX_PAGE_SIZE, page)) : 1,
    }
}

export function regexSearchPath({ pattern = '', caseSensitive, includeDirectories, scope, fromCart, page = 1 } = {}) {
    const params = new URLSearchParams({
        pattern: atlasRegexPattern(pattern),
        case: caseSensitive ? '1' : '0',
        dirs: includeDirectories ? '1' : '0',
        page: String(page),
    })
    if (scope) {params.set('scope', scope)}
    if (fromCart) {params.set('from', 'cart')}
    return `${HASH_PATHS.regex}?${params}`
}

export function scopedRegexSearchPath(scope) {
    if (!scope) {return HASH_PATHS.regex}
    const pattern = scope.replace(/[\\/:.?+*|{}[\]()"#@&<>~]/g, '\\$&') + '.*'
    return regexSearchPath({ scope, pattern })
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
