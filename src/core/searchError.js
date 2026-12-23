/**
 * Search error detection and user-friendly classification for OpenSearch,
 * HTTP gateway, and network failures.
 */

export const SEARCH_ERROR_MESSAGES = {
    INVALID_PATTERN: 'Invalid search pattern — check brackets or switch off Regex mode.',
    QUERY_SYNTAX: 'Invalid query syntax or value format — check field types, quotes, and operators.',
    TOO_COMPLEX:
        'Search pattern is too broad or complex — try a more specific pattern or narrow your filters.',
    RESULT_WINDOW: 'Reached the 10,000-result display limit — add filters to narrow your search.',
    TIMEOUT:
        'Search timed out — try narrowing your filters (e.g. Mission, Instrument, or Start Time) and retry.',
    NETWORK: 'Could not reach the search service — check your connection and try again.',
    FALLBACK: 'Something went wrong while searching — please try again.',
    FACETS_FALLBACK: "Couldn't load values for this filter — please try again.",
}

const REGEX_ERROR_PATTERNS = [
    /expected\s+['"][\]})>]['"]\s+at\s+position/i,
    /unexpected\s+end-of-string/i,
    /invalid\s+hex\s+escape/i,
    /invalid\s+character\s+class/i,
    /invalid_regexp/i,
    /patternsyntaxexception/i,
    /\bregexp?\b.*(?:syntax|parse|invalid|expected|unclosed|illegal)/i,
    /\bwildcard\b.*(?:syntax|parse|invalid|illegal)/i,
]

const TOO_COMPLEX_PATTERNS = [
    /too_many_clauses/i,
    /toomanyclauses/i,
    /maxclausecount/i,
    /toocomplextodeterminize/i,
    /too_complex_to_determinize/i,
    /too\s+many\s+nested\s+clauses/i,
    /determinize/i,
]

const RESULT_WINDOW_PATTERNS = [/result\s+window\s+is\s+too\s+large/i, /index\.max_result_window/i]

const QUERY_SYNTAX_PATTERNS = [
    /failed\s+to\s+parse\s+query/i,
    /parse_exception/i,
    /parsing_exception/i,
    /query_parsing_exception/i,
    /number_format_exception/i,
    /date_time_parse_exception/i,
    /failed\s+to\s+parse\s+date/i,
    /for\s+input\s+string/i,
    /cannot\s+parse/i,
    /malformed/i,
    /query_shard_exception/i,
    /illegal_argument_exception/i,
]

const TIMEOUT_PATTERNS = [
    /timed?\s*out/i,
    /time_out/i,
    /timeoutexception/i,
    /endpoint\s+request\s+timed\s+out/i,
]

const NETWORK_PATTERNS = [
    /network\s+error/i,
    /failed\s+to\s+fetch/i,
    /err_network/i,
    /err_connection/i,
    /err_name_not_resolved/i,
    /econnrefused/i,
    /enotfound/i,
]

const matchesAny = (text, patterns) => patterns.some((pattern) => pattern.test(text))

/**
 * Collects all `type` and `reason` strings from an OpenSearch error object
 * (including `root_cause`, `failed_shards`, and nested `caused_by` chains).
 */
const collectOpenSearchErrorInfo = (esError) => {
    const types = []
    const reasons = []
    const visited = new Set()

    const visit = (node) => {
        if (!node || typeof node !== 'object' || visited.has(node)) {
            return
        }
        visited.add(node)

        if (typeof node.type === 'string' && node.type.trim()) {
            types.push(node.type.trim())
        }
        if (typeof node.reason === 'string' && node.reason.trim()) {
            reasons.push(node.reason.trim())
        }
        if (Array.isArray(node.root_cause)) {
            node.root_cause.forEach(visit)
        }
        if (Array.isArray(node.failed_shards)) {
            node.failed_shards.forEach((shard) => {
                if (shard && typeof shard.reason === 'object') {
                    visit(shard.reason)
                } else if (typeof shard?.reason === 'string') {
                    reasons.push(shard.reason.trim())
                }
            })
        }
        if (node.caused_by) {
            visit(node.caused_by)
        }
    }

    if (typeof esError === 'string') {
        if (esError.trim()) {
            reasons.push(esError.trim())
        }
    } else {
        visit(esError)
    }

    // Prefer the first root_cause entry over the generic search_phase_execution_exception wrapper
    const rootCause = Array.isArray(esError?.root_cause) ? esError.root_cause[0] : null
    const primaryType =
        (typeof rootCause?.type === 'string' && rootCause.type.trim()) ||
        (typeof esError?.type === 'string' && esError.type.trim()) ||
        types[0] ||
        null
    const primaryReason =
        (typeof rootCause?.reason === 'string' && rootCause.reason.trim()) ||
        (typeof esError?.reason === 'string' && esError.reason.trim()) ||
        (typeof esError === 'string' && esError.trim()) ||
        reasons[0] ||
        null

    return {
        types,
        reasons,
        primaryType,
        primaryReason,
    }
}

/**
 * Inspects an axios response from the search proxy and returns an error descriptor
 * if the response represents an OpenSearch error, non-2xx HTTP status, timeout,
 * or malformed payload. Returns `null` when the response is valid.
 *
 * @param {Object} response - axios response object
 * @param {Object} [options]
 * @param {boolean} [options.expectHits=false] - require `data.hits.hits` array (true for results searches)
 * @returns {Object|null}
 */
export const getSearchResponseError = (response, { expectHits = false } = {}) => {
    if (response == null) {
        return { status: null, message: 'Empty response from search service' }
    }

    const data = response.data
    const httpStatus = typeof response.status === 'number' ? response.status : null

    if (data && typeof data === 'object' && data.error != null) {
        const esStatus = typeof data.status === 'number' ? data.status : null
        return {
            status: esStatus || httpStatus,
            httpStatus,
            esError: data.error,
            data,
        }
    }

    if (httpStatus != null && (httpStatus < 200 || httpStatus >= 300)) {
        return {
            status: httpStatus,
            httpStatus,
            data,
            message:
                (typeof data?.message === 'string' && data.message) ||
                response.statusText ||
                `Request failed with status ${httpStatus}`,
        }
    }

    if (expectHits) {
        if (data?.timed_out === true && (!Array.isArray(data?.hits?.hits) || data.hits.hits.length === 0)) {
            return {
                status: httpStatus,
                httpStatus,
                timedOut: true,
                data,
                message: 'Search timed out',
            }
        }
        if (!Array.isArray(data?.hits?.hits)) {
            return {
                status: httpStatus,
                httpStatus,
                data,
                message: 'Unexpected response format from search service',
            }
        }
    }

    return null
}

/**
 * Formats an OpenSearch error response, HTTP error, or network/axios error into
 * a user-friendly message and optional technical details string.
 *
 * @param {*} error - axios error, Error, response error descriptor, or raw response/data
 * @param {Object} [options]
 * @param {'search'|'facets'} [options.context='search']
 * @returns {{ code: string, message: string, details: string|null, status: number|null, type: string|null, reason: string|null }}
 */
export const formatSearchError = (error, { context = 'search' } = {}) => {
    const fallbackMessage =
        context === 'facets'
            ? SEARCH_ERROR_MESSAGES.FACETS_FALLBACK
            : SEARCH_ERROR_MESSAGES.FALLBACK

    if (error == null) {
        return {
            code: 'unknown',
            message: fallbackMessage,
            details: null,
            status: null,
            type: null,
            reason: null,
        }
    }

    // Normalize input: could be an axios error (with .response), a getSearchResponseError descriptor,
    // a raw axios response, an OpenSearch response body, an Error, or a string.
    const response = error.response || (error.data !== undefined && error.status !== undefined ? error : null)
    const data = error.data ?? response?.data
    const esError = error.esError ?? (data && typeof data === 'object' ? data.error : null)
    const status =
        (typeof error.status === 'number' ? error.status : null) ??
        (typeof data?.status === 'number' ? data.status : null) ??
        (typeof response?.status === 'number' ? response.status : null)
    const axiosCode = typeof error.code === 'string' ? error.code : null
    const timedOut = Boolean(error.timedOut || data?.timed_out === true)

    const esInfo = esError != null ? collectOpenSearchErrorInfo(esError) : null
    const rawMessage =
        (typeof error === 'string' ? error : null) ||
        (typeof data?.message === 'string' ? data.message : null) ||
        (typeof error.message === 'string' ? error.message : null) ||
        null

    const combinedText = [
        ...(esInfo ? esInfo.types : []),
        ...(esInfo ? esInfo.reasons : []),
        axiosCode || '',
        rawMessage || '',
    ]
        .filter(Boolean)
        .join('\n')

    const isNetworkAxiosError =
        axiosCode === 'ERR_NETWORK' ||
        (Boolean(error.isAxiosError) && !response && Boolean(error.request) && axiosCode !== 'ECONNABORTED')

    let code = 'unknown'
    let message = fallbackMessage

    if (matchesAny(combinedText, RESULT_WINDOW_PATTERNS)) {
        code = 'result_window'
        message = SEARCH_ERROR_MESSAGES.RESULT_WINDOW
    } else if (matchesAny(combinedText, TOO_COMPLEX_PATTERNS)) {
        code = 'too_complex'
        message = SEARCH_ERROR_MESSAGES.TOO_COMPLEX
    } else if (matchesAny(combinedText, REGEX_ERROR_PATTERNS)) {
        code = 'invalid_pattern'
        message = SEARCH_ERROR_MESSAGES.INVALID_PATTERN
    } else if (
        timedOut ||
        status === 504 ||
        status === 408 ||
        axiosCode === 'ECONNABORTED' ||
        axiosCode === 'ETIMEDOUT' ||
        matchesAny(combinedText, TIMEOUT_PATTERNS)
    ) {
        code = 'timeout'
        message = SEARCH_ERROR_MESSAGES.TIMEOUT
    } else if (
        isNetworkAxiosError ||
        status === 502 ||
        status === 503 ||
        status === 0 ||
        matchesAny(combinedText, NETWORK_PATTERNS)
    ) {
        code = 'network'
        message = SEARCH_ERROR_MESSAGES.NETWORK
    } else if (matchesAny(combinedText, QUERY_SYNTAX_PATTERNS) || status === 400) {
        code = 'query_syntax'
        message = SEARCH_ERROR_MESSAGES.QUERY_SYNTAX
    }

    const type = esInfo?.primaryType || axiosCode || null
    const reason = esInfo?.primaryReason || rawMessage || null

    const detailLines = []
    if (status != null) {
        detailLines.push(`Status: ${status}`)
    }
    if (type) {
        detailLines.push(`Type: ${type}`)
    }
    if (reason) {
        detailLines.push(`Reason: ${reason}`)
    }

    return {
        code,
        message,
        details: detailLines.length > 0 ? detailLines.join('\n') : null,
        status,
        type,
        reason,
    }
}
