import { test, expect } from '@playwright/test'

import {
    DEFAULT_SEARCH_ERROR_MESSAGE,
    getSearchErrorMessage,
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
            getSearchResponseError({
                status: 200,
                data: { aggregations: { mission: { buckets: [] } } },
            })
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
        expect(getSearchResponseError({ status: 200, data: {} }, { expectHits: true })).not.toBeNull()
    })
})

test.describe('getSearchErrorMessage', () => {
    test('returns invalid-pattern guidance for HTTP 200 OpenSearch regex errors', () => {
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
                    },
                    status: 400,
                },
            },
            { expectHits: true }
        )
        expect(getSearchErrorMessage(responseErr)).toBe(SEARCH_ERROR_MESSAGES.INVALID_PATTERN)

        expect(
            getSearchErrorMessage({
                status: 400,
                esError: {
                    root_cause: [
                        {
                            type: 'query_shard_exception',
                            reason: 'failed to create query: expected \'"\' at position 11',
                        },
                    ],
                },
            })
        ).toBe(SEARCH_ERROR_MESSAGES.INVALID_PATTERN)
    })

    test('returns query-syntax guidance for Advanced Filter and value format errors', () => {
        expect(
            getSearchErrorMessage({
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
        ).toBe(SEARCH_ERROR_MESSAGES.QUERY_SYNTAX)

        expect(
            getSearchErrorMessage({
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
        ).toBe(SEARCH_ERROR_MESSAGES.QUERY_SYNTAX)
    })

    test('returns too-complex guidance for overly broad patterns', () => {
        expect(
            getSearchErrorMessage({
                status: 400,
                esError: {
                    root_cause: [{ type: 'too_many_clauses', reason: 'maxClauseCount is set to 1024' }],
                },
            })
        ).toBe(SEARCH_ERROR_MESSAGES.TOO_COMPLEX)

        expect(
            getSearchErrorMessage({
                status: 400,
                esError: {
                    root_cause: [
                        {
                            type: 'query_shard_exception',
                            reason: 'TooComplexToDeterminizeException: automaton too complex',
                        },
                    ],
                },
            })
        ).toBe(SEARCH_ERROR_MESSAGES.TOO_COMPLEX)
    })

    test('returns result-window guidance when paginating past 10,000 records', () => {
        expect(
            getSearchErrorMessage({
                status: 400,
                esError: {
                    root_cause: [
                        {
                            type: 'illegal_argument_exception',
                            reason: 'Result window is too large, from + size must be less than or equal to: [10000]',
                        },
                    ],
                },
            })
        ).toBe(SEARCH_ERROR_MESSAGES.RESULT_WINDOW)
    })

    test('returns timeout guidance for HTTP 504, ECONNABORTED, and timed_out', () => {
        expect(getSearchErrorMessage({ status: 504, message: 'Endpoint request timed out' })).toBe(
            SEARCH_ERROR_MESSAGES.TIMEOUT
        )
        expect(getSearchErrorMessage({ code: 'ECONNABORTED', message: 'timeout exceeded' })).toBe(
            SEARCH_ERROR_MESSAGES.TIMEOUT
        )
        expect(getSearchErrorMessage({ timedOut: true, message: 'Search timed out' })).toBe(
            SEARCH_ERROR_MESSAGES.TIMEOUT
        )
    })

    test('returns network guidance for ERR_NETWORK and 502/503', () => {
        expect(getSearchErrorMessage({ code: 'ERR_NETWORK', message: 'Network Error' })).toBe(
            SEARCH_ERROR_MESSAGES.NETWORK
        )
        expect(getSearchErrorMessage({ status: 502, message: 'Bad Gateway' })).toBe(
            SEARCH_ERROR_MESSAGES.NETWORK
        )
        expect(getSearchErrorMessage({ status: 503, message: 'Service Unavailable' })).toBe(
            SEARCH_ERROR_MESSAGES.NETWORK
        )
    })

    test('keeps the default Search Error message for non-recoverable errors', () => {
        expect(getSearchErrorMessage({ status: 500, message: 'Internal Server Error' })).toBe(
            DEFAULT_SEARCH_ERROR_MESSAGE
        )
        expect(getSearchErrorMessage(null)).toBe(DEFAULT_SEARCH_ERROR_MESSAGE)
    })
})
