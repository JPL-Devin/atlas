import { test, expect } from '@playwright/test'

import {
    formatSearchError,
    getSearchResponseError,
    SEARCH_ERROR_MESSAGES,
} from '../../src/core/searchError'

test.describe('getSearchResponseError', () => {
    test('returns null for valid search and facet responses', () => {
        expect(
            getSearchResponseError(
                { status: 200, data: { hits: { total: { value: 1 }, hits: [{ _id: '1' }] } } },
                { expectHits: true }
            )
        ).toBeNull()

        expect(
            getSearchResponseError({ status: 200, data: { aggregations: { mission: { buckets: [] } } } })
        ).toBeNull()
    })

    test('detects OpenSearch error payloads wrapped in HTTP 200', () => {
        const err = getSearchResponseError(
            {
                status: 200,
                data: {
                    error: {
                        root_cause: [
                            {
                                type: 'query_shard_exception',
                                reason: "failed to create query: expected ']' at position 9",
                            },
                        ],
                        type: 'search_phase_execution_exception',
                        reason: 'all shards failed',
                    },
                    status: 400,
                },
            },
            { expectHits: true }
        )
        expect(err).not.toBeNull()
        expect(err.status).toBe(400)
        expect(err.esError.type).toBe('search_phase_execution_exception')
    })

    test('detects non-2xx HTTP status and timed_out empty results', () => {
        const gatewayTimeout = getSearchResponseError({
            status: 504,
            data: { message: 'Endpoint request timed out' },
        })
        expect(gatewayTimeout).not.toBeNull()
        expect(gatewayTimeout.status).toBe(504)

        const timedOut = getSearchResponseError(
            {
                status: 200,
                data: { timed_out: true, hits: { total: { value: 0 }, hits: [] } },
            },
            { expectHits: true }
        )
        expect(timedOut).not.toBeNull()
        expect(timedOut.timedOut).toBe(true)
    })

    test('detects malformed search payloads missing hits.hits', () => {
        const malformed = getSearchResponseError({ status: 200, data: {} }, { expectHits: true })
        expect(malformed).not.toBeNull()
    })
})

test.describe('formatSearchError', () => {
    test('classifies invalid regex pattern from HTTP 200 OpenSearch error', () => {
        const responseErr = getSearchResponseError(
            {
                status: 200,
                data: {
                    error: {
                        root_cause: [
                            {
                                type: 'query_shard_exception',
                                reason: "failed to create query: expected ']' at position 9",
                            },
                        ],
                        type: 'search_phase_execution_exception',
                        reason: 'all shards failed',
                        failed_shards: [
                            {
                                reason: {
                                    type: 'query_shard_exception',
                                    reason: "failed to create query: expected ']' at position 9",
                                    caused_by: {
                                        type: 'illegal_argument_exception',
                                        reason: "expected ']' at position 9",
                                    },
                                },
                            },
                        ],
                    },
                    status: 400,
                },
            },
            { expectHits: true }
        )

        const formatted = formatSearchError(responseErr)
        expect(formatted.code).toBe('invalid_pattern')
        expect(formatted.message).toBe(SEARCH_ERROR_MESSAGES.INVALID_PATTERN)
        expect(formatted.details).toContain('Status: 400')
        expect(formatted.details).toContain('Type: query_shard_exception')
        expect(formatted.details).toContain("expected ']' at position 9")
    })

    test('classifies query syntax and value type errors', () => {
        const parseErr = formatSearchError({
            status: 400,
            esError: {
                root_cause: [
                    {
                        type: 'parse_exception',
                        reason: 'Failed to parse query [gather.time.start_time:[1 TO]',
                    },
                ],
            },
        })
        expect(parseErr.code).toBe('query_syntax')
        expect(parseErr.message).toBe(SEARCH_ERROR_MESSAGES.QUERY_SYNTAX)

        const dateErr = formatSearchError({
            status: 400,
            esError: {
                root_cause: [
                    {
                        type: 'parse_exception',
                        reason: 'failed to parse date field [not-a-date] with format [date_optional_time]',
                    },
                ],
                failed_shards: [
                    {
                        reason: {
                            caused_by: {
                                type: 'date_time_parse_exception',
                                reason: "Text 'not-a-date' could not be parsed at index 0",
                            },
                        },
                    },
                ],
            },
        })
        expect(dateErr.code).toBe('query_syntax')
        expect(dateErr.message).toBe(SEARCH_ERROR_MESSAGES.QUERY_SYNTAX)

        const numErr = formatSearchError({
            status: 400,
            esError: {
                root_cause: [
                    {
                        type: 'number_format_exception',
                        reason: 'For input string: "abc"',
                    },
                ],
            },
        })
        expect(numErr.code).toBe('query_syntax')
        expect(numErr.message).toBe(SEARCH_ERROR_MESSAGES.QUERY_SYNTAX)
    })

    test('classifies overly broad or complex patterns', () => {
        const tooMany = formatSearchError({
            status: 400,
            esError: {
                root_cause: [{ type: 'too_many_clauses', reason: 'maxClauseCount is set to 1024' }],
            },
        })
        expect(tooMany.code).toBe('too_complex')
        expect(tooMany.message).toBe(SEARCH_ERROR_MESSAGES.TOO_COMPLEX)

        const tooComplex = formatSearchError({
            status: 400,
            esError: {
                root_cause: [
                    {
                        type: 'query_shard_exception',
                        reason: 'TooComplexToDeterminizeException: Determinizing automaton would result in more than 10000 states',
                    },
                ],
            },
        })
        expect(tooComplex.code).toBe('too_complex')
        expect(tooComplex.message).toBe(SEARCH_ERROR_MESSAGES.TOO_COMPLEX)
    })

    test('classifies result window limit errors', () => {
        const windowErr = formatSearchError({
            status: 400,
            esError: {
                root_cause: [
                    {
                        type: 'illegal_argument_exception',
                        reason: 'Result window is too large, from + size must be less than or equal to: [10000] but was [10100].',
                    },
                ],
            },
        })
        expect(windowErr.code).toBe('result_window')
        expect(windowErr.message).toBe(SEARCH_ERROR_MESSAGES.RESULT_WINDOW)
        expect(windowErr.details).toContain('Result window is too large')
    })

    test('classifies timeouts from HTTP 504, ECONNABORTED, and timed_out', () => {
        expect(
            formatSearchError({ status: 504, message: 'Endpoint request timed out' }).message
        ).toBe(SEARCH_ERROR_MESSAGES.TIMEOUT)

        expect(formatSearchError({ code: 'ECONNABORTED', message: 'timeout of 30000ms exceeded' }).message).toBe(
            SEARCH_ERROR_MESSAGES.TIMEOUT
        )

        expect(formatSearchError({ timedOut: true, message: 'Search timed out' }).message).toBe(
            SEARCH_ERROR_MESSAGES.TIMEOUT
        )
    })

    test('classifies network and service unavailable errors', () => {
        expect(formatSearchError({ code: 'ERR_NETWORK', message: 'Network Error' }).message).toBe(
            SEARCH_ERROR_MESSAGES.NETWORK
        )
        expect(formatSearchError({ status: 502, message: 'Bad Gateway' }).message).toBe(
            SEARCH_ERROR_MESSAGES.NETWORK
        )
        expect(formatSearchError({ status: 503, message: 'Service Unavailable' }).message).toBe(
            SEARCH_ERROR_MESSAGES.NETWORK
        )
    })

    test('falls back cleanly for unexpected errors in search and facets contexts', () => {
        const searchFallback = formatSearchError({ status: 500, message: 'Internal Server Error' })
        expect(searchFallback.code).toBe('unknown')
        expect(searchFallback.message).toBe(SEARCH_ERROR_MESSAGES.FALLBACK)
        expect(searchFallback.details).toContain('Status: 500')

        const facetsFallback = formatSearchError(
            { status: 500, message: 'Internal Server Error' },
            { context: 'facets' }
        )
        expect(facetsFallback.message).toBe(SEARCH_ERROR_MESSAGES.FACETS_FALLBACK)

        expect(formatSearchError(null).details).toBeNull()
    })
})
