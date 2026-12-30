/**
 * Detects OpenSearch / gateway / network search failures and maps
 * user-recoverable errors to plain-English guidance for the Search Error box.
 */

export const DEFAULT_SEARCH_ERROR_MESSAGE =
    'We encountered an error while trying to search our imaging archive, please try again. If the issue persists, please contact a site administrator.'

export const SEARCH_ERROR_MESSAGES = {
    INVALID_PATTERN:
        "Your search text isn't a valid pattern. Check for unclosed brackets, parentheses, or quotes, or escape special characters like [ ] ( ) with a backslash (\\).",
    QUERY_SYNTAX:
        'Your query has a syntax or value format error. Check your Advanced Filter expression, quotes, operators, or date and number values, then try again.',
    TOO_COMPLEX:
        'Your search pattern is too broad or complex. Try a more specific search term or add filters to narrow your search.',
    RESULT_WINDOW:
        'Results are limited to the first 10,000 records. Add filters or change the sort order to narrow your search.',
    TIMEOUT:
        'The search timed out. Try narrowing your query with filters such as Mission, Instrument, or Start Time, then try again.',
    NETWORK:
        "We couldn't reach the search service. Check your internet connection or try again in a moment.",
}

const REGEX_ERROR_PATTERNS = [
    /expected\s+['"][\]})>"]['"]\s+at\s+position/i,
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

const collectOpenSearchErrorText = (esError) => {
    const parts = []
    const visited = new Set()

    const visit = (node) => {
        if (!node || typeof node !== 'object' || visited.has(node)) {
            return
        }
        visited.add(node)

        if (typeof node.type === 'string' && node.type.trim()) {
            parts.push(node.type.trim())
        }
        if (typeof node.reason === 'string' && node.reason.trim()) {
            parts.push(node.reason.trim())
        }
        if (Array.isArray(node.root_cause)) {
            node.root_cause.forEach(visit)
        }
        if (Array.isArray(node.failed_shards)) {
            node.failed_shards.forEach((shard) => {
                if (shard && typeof shard.reason === 'object') {
                    visit(shard.reason)
                } else if (typeof shard?.reason === 'string') {
                    parts.push(shard.reason.trim())
                }
            })
        }
        if (node.caused_by) {
            visit(node.caused_by)
        }
    }

    if (typeof esError === 'string') {
        if (esError.trim()) {
            parts.push(esError.trim())
        }
    } else {
        visit(esError)
    }

    return parts
}

/**
 * Inspects an axios response from the search proxy and returns an error descriptor
 * if the response represents an OpenSearch error, non-2xx HTTP status, timeout,
 * or malformed payload. Returns `null` when the response is valid.
 *
 * @param {Object} response - axios response object
 * @param {Object} [options]
 * @param {boolean} [options.expectHits=false] - require `data.hits.hits` array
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
            esError: data.error,
            data,
        }
    }

    if (httpStatus != null && (httpStatus < 200 || httpStatus >= 300)) {
        return {
            status: httpStatus,
            data,
            message:
                (typeof data?.message === 'string' && data.message) ||
                response.statusText ||
                `Request failed with status ${httpStatus}`,
        }
    }

    if (expectHits) {
        if (
            data?.timed_out === true &&
            (!Array.isArray(data?.hits?.hits) || data.hits.hits.length === 0)
        ) {
            return {
                status: httpStatus,
                timedOut: true,
                data,
                message: 'Search timed out',
            }
        }
        if (!Array.isArray(data?.hits?.hits)) {
            return {
                status: httpStatus,
                data,
                message: 'Unexpected response format from search service',
            }
        }
    }

    return null
}

/**
 * Returns a plain-English, user-recoverable message for known search errors,
 * or the default Search Error message for everything else.
 *
 * @param {*} error - axios error, Error, response error descriptor, or raw response/data
 * @returns {string}
 */
export const getSearchErrorMessage = (error) => {
    if (error == null) {
        return DEFAULT_SEARCH_ERROR_MESSAGE
    }

    const response =
        error.response || (error.data !== undefined && error.status !== undefined ? error : null)
    const data = error.data ?? response?.data
    const esError = error.esError ?? (data && typeof data === 'object' ? data.error : null)
    const status =
        (typeof error.status === 'number' ? error.status : null) ??
        (typeof data?.status === 'number' ? data.status : null) ??
        (typeof response?.status === 'number' ? response.status : null)
    const axiosCode = typeof error.code === 'string' ? error.code : null
    const timedOut = Boolean(error.timedOut || data?.timed_out === true)

    const rawMessage =
        (typeof error === 'string' ? error : null) ||
        (typeof data?.message === 'string' ? data.message : null) ||
        (typeof error.message === 'string' ? error.message : null) ||
        null

    const combinedText = [
        ...(esError != null ? collectOpenSearchErrorText(esError) : []),
        axiosCode || '',
        rawMessage || '',
    ]
        .filter(Boolean)
        .join('\n')

    const isNetworkAxiosError =
        axiosCode === 'ERR_NETWORK' ||
        (Boolean(error.isAxiosError) &&
            !response &&
            Boolean(error.request) &&
            axiosCode !== 'ECONNABORTED')

    if (matchesAny(combinedText, RESULT_WINDOW_PATTERNS)) {
        return SEARCH_ERROR_MESSAGES.RESULT_WINDOW
    }
    if (matchesAny(combinedText, TOO_COMPLEX_PATTERNS)) {
        return SEARCH_ERROR_MESSAGES.TOO_COMPLEX
    }
    if (matchesAny(combinedText, REGEX_ERROR_PATTERNS)) {
        return SEARCH_ERROR_MESSAGES.INVALID_PATTERN
    }
    if (
        timedOut ||
        status === 504 ||
        status === 408 ||
        axiosCode === 'ECONNABORTED' ||
        axiosCode === 'ETIMEDOUT' ||
        matchesAny(combinedText, TIMEOUT_PATTERNS)
    ) {
        return SEARCH_ERROR_MESSAGES.TIMEOUT
    }
    if (
        isNetworkAxiosError ||
        status === 502 ||
        status === 503 ||
        status === 0 ||
        matchesAny(combinedText, NETWORK_PATTERNS)
    ) {
        return SEARCH_ERROR_MESSAGES.NETWORK
    }
    if (matchesAny(combinedText, QUERY_SYNTAX_PATTERNS) || status === 400) {
        return SEARCH_ERROR_MESSAGES.QUERY_SYNTAX
    }

    return DEFAULT_SEARCH_ERROR_MESSAGE
}
