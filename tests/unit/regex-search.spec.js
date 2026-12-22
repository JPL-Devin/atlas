import { expect, test } from '@playwright/test'
import axios from 'axios'
import { queryFilexRegex } from '../../src/core/redux/actions/actions'

const pattern = String.raw`ATLAS\:pds4\:nsyt\:insight_lander\:\/insight_cameras\/browse`
const emptyResult = { timed_out: false, _shards: { failed: 0 }, hits: { total: { value: 0, relation: 'eq' } } }

test.beforeEach(() => { global.window = {} })
test.afterEach(() => { delete global.window })

async function searchWithResponse(status, data) {
    const originalAdapter = axios.defaults.adapter
    axios.defaults.adapter = async () => ({ status, data })
    try {
        return await queryFilexRegex(pattern, 0)()
    } finally {
        axios.defaults.adapter = originalAdapter
    }
}

test('Regex search accepts a filtered zero-hit response without hits.hits', async () => {
    await expect(searchWithResponse(200, emptyResult)).resolves.toMatchObject({ hits: [], total: 0 })
})

test('Regex search accepts a filtered page with no rows even with indexed matches', async () => {
    const page = { ...emptyResult, hits: { total: { value: 12, relation: 'eq' } } }
    await expect(searchWithResponse(200, page)).resolves.toMatchObject({ hits: [], total: 12 })
})

test('Regex search rejects failed responses and partial results even with a valid total', async () => {
    await expect(searchWithResponse(500, emptyResult)).rejects.toMatchObject({ timedOut: false })
    await expect(searchWithResponse(200, { ...emptyResult, timed_out: true })).rejects.toMatchObject({ timedOut: true })
    await expect(searchWithResponse(200, { ...emptyResult, _shards: { failed: 1 } })).rejects.toMatchObject({ timedOut: false })
    await expect(searchWithResponse(200, { ...emptyResult, error: { type: 'search_phase_execution_exception' } })).rejects.toMatchObject({ timedOut: false })
})
