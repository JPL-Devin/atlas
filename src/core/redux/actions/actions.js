import axios from 'axios'

import Url from 'url-parse'
import geohash from 'ngeohash'

import {
    domain,
    endpoints,
    resultsStatuses,
    facetsStatuses,
    ES_PATHS,
    HASH_PATHS,
    URL_SORT_PARAMS,
    MISSING_FILTER_KEY,
    MISSING_AGG_SUFFIX,
} from '../../constants'
import { getAppConfig } from '../../appConfig'
import { getCachedRecord, setCachedRecord } from '../../recordCache'
import { folderDownloadQuery } from '../../downloaders/archiveLayout'
import {
    buildGeoBoundsQuery,
    GEO_LIMITS,
    getMapBoundaryFilter,
    normalizeDrawnLongitudes,
    normalizeGeoState,
} from '../../geoFilters'
import {
    getHeader,
    getIn,
    getPDSUrl,
    splitUri,
    mergeFields,
    mergeKeywordValues,
    removeComments,
    copyToClipboard,
} from '../../utils'
import { getSortField, buildSearchSortSpec } from '../../sortFields'
import { REGEX_PAGE_SIZE } from '../../regexSearch'
import { getSearchErrorMessage, getSearchResponseError } from '../../searchError'
import { mergeHybridBuckets, normalizeHybridHits } from '../../../pages/FileExplorer/hybrid'

import { formatMappings, getInitialActiveFilters } from '../../../facets/FacetBuilder'
import { getFilterPreset, PRESET_PARAM } from '../../../config/filterPresets'
import { applyBasicSearchParams, applyPresetQuery, makePresetFilters, planPresetSwitch } from '../../searchPresetState'

// Just a quick way to remember
let lastDSL = {}

// In-memory LRU cache of search responses keyed by the serialized DSL
const SEARCH_CACHE_MAX_ENTRIES = 25
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000
const searchCache = new Map()
let pendingCachedReplay = null
// Everything but `from`, so in-flight page loads of the current search still apply
let currentSearchSignature = null
let resultsAbortController = null
let recordAbortController = null
const getSearchSignature = (dsl) => JSON.stringify({ ...dsl, from: undefined })

const getCachedSearch = (key) => {
    const entry = searchCache.get(key)
    if (entry == null) return null
    searchCache.delete(key)
    if (Date.now() - entry.timestamp > SEARCH_CACHE_TTL_MS) return null
    searchCache.set(key, entry)
    // Consumers mutate response data (sorting buckets, tagging results), so hand out copies
    return structuredClone(entry.data)
}

const setCachedSearch = (key, data) => {
    searchCache.delete(key)
    searchCache.set(key, { data, timestamp: Date.now() })
    while (searchCache.size > SEARCH_CACHE_MAX_ENTRIES) {
        searchCache.delete(searchCache.keys().next().value)
    }
}

// getHeader() accepts every status, so failures arrive as resolved responses
const isCacheableSearchResponse = (response) =>
    response?.status >= 200 &&
    response.status < 300 &&
    response.data?.error == null &&
    Array.isArray(response.data?.hits?.hits) &&
    response.data.timed_out !== true &&
    !(response.data._shards?.failed > 0)

// Let's result views share which image index the user is scrolled to
// without being an expensive subscription
let resultViewIndex = 20
export const getResultViewIndex = () => {
    return resultViewIndex
}
export const setResultViewIndex = (newResultViewIndex) => {
    resultViewIndex = newResultViewIndex
}

// This builds actions into ACTION:'ACTION' because it's annoying to write both
let flatActions = [
    // ==================== SEARCH RELATED ====================
    // Workspace
    'SET_WORKSPACE',
    // Mappings (elasticsearch)
    'SET_MAPPINGS',
    // Modal
    'SET_MODAL',
    // Filters
    'SET_FILTER_TYPE',
    'SET_INITIAL_ACTIVE_FILTERS',
    'ADD_ACTIVE_FILTERS',
    'UPDATE_ACTIVE_FILTERS',
    'SET_SEARCH_PRESET_STATE',
    'SET_INITIALIZED_SEARCH_ENTRY',
    'REMOVE_ACTIVE_FILTERS',
    'CLEAR_ACTIVE_FILTERS',
    'UPDATE_ACTIVE_MISSIONS',
    'UPDATE_GEO_GRID',
    'SET_EXPANDED_FILTER',
    'RESET_FACETS_STATUS',
    'SET_FACETS_STATUS',
    'SET_MAP_VISIBLE',
    'SET_FIELD_STATE',
    'SET_ADVANCED_FILTERS',
    'SET_ADVANCED_FILTERS_EXPRESSION',
    'CLEAR_ADVANCED_FILTERS',
    // Results
    'ADD_RESULTS',
    'CLEAR_RESULTS',
    'SET_RESULTS_STATUS',
    'SET_RESULTS_PAGE',
    'SET_RESULT_SORTING',
    'SET_RESULTS_TABLE_COLUMNS',
    'SET_LAST_QUERY',
    'CHECK_ITEM_IN_RESULTS',
    'SET_GRID_SIZE',

    // ==================== RECORD RELATED ====================
    'SET_RECORD_DATA',
    'SET_LABEL_DATA',
    'SET_RECORD_VIEW_TAB',
    'SET_RECORD_FILENAME_PART',
    'SET_LAST_VIEWED_RECORD_URI',

    // ================= FILE-EXPLORER RELATED =================
    'ADD_FILEX_COLUMN',
    'REMOVE_FILEX_COLUMN',
    'UPDATE_FILEX_COLUMN',
    'SET_FILEX_COLUMN_RESULTS',
    'SET_LAST_FILEX_FILTER_DOC',
    'SET_FILEX_PREVIEW',
    'SET_SHOW_DEPRECATED',

    // ================= CART RELATED =================
    'ADD_TO_CART',
    'CHECK_ITEM_IN_CART',
    'RESTORE_CART',
    'UPDATE_FOLDER_ESTIMATE',
    'REMOVE_FROM_CART',
    'QUERY_CART_AGGS',

    // GENERAL
    'SET_SNACKBAR_TEXT',

    // ================= MAP RELATED =================
    'SET_MAP_TARGET',
    'SET_DATA',
]

// ==================== SEARCH RELATED ====================

/**
 * Action types supported by the client UI.
 * @type {{string}}
 */
export const ACTIONS = flatActions.reduce((acc, cur) => {
    acc[cur] = cur
    return acc
}, {})

/**
 * sets which workspace panels are on
 *
 * @param {Object} workspace object
 * @param {string} which 'main' (default) || 'mobile'
 * @return {Object} redux action
 */
export const setWorkspace = (workspace, which) => {
    return {
        type: ACTIONS.SET_WORKSPACE,
        payload: {
            which,
            workspace,
        },
    }
}

/**
 * Loads elasticsearch index mappings in order to dynamically create filters
 *
 * @param {string} indexName 'atlas' or
 */
export const loadMappings = (indexName) => {
    return (dispatch, getState) => {
        const state = getState()
        const mapping = state.getIn(['mappings', indexName])

        if (mapping == null) {
            // Bad indexName
            return
        }
        if (mapping != false) {
            // Then we already loaded this mapping
            return
        }

        // 'atlas' is the state key for the instance's primary index, whatever its real name.
        const esIndex = indexName === 'atlas' ? getAppConfig().indexName : indexName
        axios
            .get(`${domain}/search/${esIndex}/_mapping`, getHeader())
            .then((response) => {
                // An alias's mapping comes back keyed by its backing index.
                const indices = response?.data || {}
                const keys = Object.keys(indices)
                const mapping = indices[esIndex] ?? (keys.length === 1 ? indices[keys[0]] : null)
                dispatch(setMappings(indexName, mapping))
            })
            .catch((err) => {
                console.log(err)
                // Still set it to null so that we don't requery
                dispatch(setMappings(indexName, null))
            })
    }
}

let hasSetInitialActiveFilters = false
/**
 * Sets which modals are on
 *
 * @param {string} indexName name of index to query
 * @param {object} mapping
 * @return {Object} redux action
 */
export const setMappings = (indexName, mapping) => {
    return (dispatch, getState) => {
        const copyMapping = JSON.parse(JSON.stringify(mapping))
        const formattedMapping = formatMappings(copyMapping)
        const initialActiveFilters = getInitialActiveFilters(formattedMapping)

        if (!hasSetInitialActiveFilters && indexName === 'atlas') {
            dispatch(setInitialActiveFilters(initialActiveFilters))
            dispatch(addActiveFilters(initialActiveFilters))

            const defaultFilterValues = getAppConfig().defaultFilterValues
            if (defaultFilterValues)
                Object.keys(defaultFilterValues).forEach((filterKey) => {
                    if (initialActiveFilters[filterKey])
                        dispatch(setFieldState(filterKey, 0, defaultFilterValues[filterKey], true))
                })

            hasSetInitialActiveFilters = true
        }
        dispatch({
            type: ACTIONS.SET_MAPPINGS,
            payload: {
                indexName,
                mapping: formattedMapping,
                all: mapping,
            },
        })

        const resultSorting = getState().getIn(['resultSorting']).toJS()
        if (
            resultSorting.field !== resultSorting.defaultField &&
            getSortField(mapping, resultSorting.field) == null
        ) {
            dispatch(setResultSorting(resultSorting.defaultField))
        }
    }
}

/**
 * Sets which modals are on
 *
 * @param {string} modal name, if false or null, turns all modals off
 * @param {object} modal content (opt)
 * @return {Object} redux action
 */
export const setModal = (modal, content) => {
    return {
        type: ACTIONS.SET_MODAL,
        payload: {
            modal,
            content,
        },
    }
}

/**
 * Sets filter type (basic or advanced)
 *
 * @param {string} type 'basic' or 'advanced'
 * @return {Object} redux action
 */
export const setFilterType = (type, dontSearch) => {
    return (dispatch, getState) => {
        dispatch({
            type: ACTIONS.SET_FILTER_TYPE,
            payload: {
                type,
            },
        })

        if (dontSearch == null) {
            dispatch(clearResults())

            if (type === 'basic') dispatch(search(0, true, true))
            else dispatch(setResultsStatus(resultsStatuses.WAITING))
        }
    }
}

/**
 * Sets initial active filters
 *
 * @param {string} id - filter id
 * @param {Object} filters - filter objs
 * @return {Object} redux action
 */
export const setInitialActiveFilters = (filters) => {
    return {
        type: ACTIONS.SET_INITIAL_ACTIVE_FILTERS,
        payload: {
            filters,
        },
    }
}
/**
 * Adds active filters
 *
 * @param {string} id - filter id
 * @param {Object} filters - filter objs
 * @return {Object} redux action
 */
export const addActiveFilters = (filters) => {
    return {
        type: ACTIONS.ADD_ACTIVE_FILTERS,
        payload: {
            filters,
        },
    }
}
/**
 * updates active filters
 *
 * @param {Object} filters - filters obj
 * @return {Object} redux action
 */
export const updateActiveFilters = (filters) => {
    return {
        type: ACTIONS.UPDATE_ACTIVE_FILTERS,
        payload: {
            filters,
        },
    }
}
/**
 * removes active filters
 *
 * @param {array} ids - string array of filter ids
 * @return {Object} redux action
 */
export const removeActiveFilters = (ids) => {
    return {
        type: ACTIONS.REMOVE_ACTIVE_FILTERS,
        payload: {
            ids,
        },
    }
}
/**
 * clear all active filters
 *
 * @return {Object} redux action
 */
export const clearActiveFilters = () => {
    return {
        type: ACTIONS.CLEAR_ACTIVE_FILTERS,
        payload: {},
    }
}

export const resetFilters = () => {
    return (dispatch, getState) => {
        const state = getState()
        const presetId = state.get('searchPresetId')
        if (presetId && state.get('filterType') === 'basic') {
            dispatch(setAdvancedFilters(null, true))
            dispatch(changeSearchPreset(presetId, { reset: true }))
            return
        }
        dispatch(clearActiveFilters())

        const defaultFilterValues = getAppConfig().defaultFilterValues
        if (defaultFilterValues)
            Object.keys(defaultFilterValues).forEach((filterKey) => {
                const activeFilters = getState().get('activeFilters')
                if (activeFilters && activeFilters.get(filterKey))
                    dispatch(setFieldState(filterKey, 0, defaultFilterValues[filterKey], true))
            })

        dispatch(setAdvancedFilters(null, true))
        dispatch(clearResults())
        dispatch(search(0, true))
    }
}

const setPresetState = (payload) => ({ type: ACTIONS.SET_SEARCH_PRESET_STATE, payload })

const applyUrlSort = (dispatch, state, query, { resetMissing = false } = {}) => {
    const urlSortField = query?.[URL_SORT_PARAMS.field]
    const urlSortDirection = query?.[URL_SORT_PARAMS.direction]
    const validUrlDirection =
        urlSortDirection === 'asc' || urlSortDirection === 'desc' ? urlSortDirection : null
    const currentSorting = state.getIn(['resultSorting']).toJS()
    const nextField =
        urlSortField || (resetMissing ? currentSorting.defaultField : currentSorting.field)
    const nextDirection =
        validUrlDirection ||
        (resetMissing ? getAppConfig().defaultSortDirection : currentSorting.direction)
    if (nextField !== currentSorting.field || nextDirection !== currentSorting.direction) {
        dispatch({
            type: ACTIONS.SET_RESULT_SORTING,
            payload: {
                ...currentSorting,
                field: nextField,
                direction: nextDirection,
            },
        })
    }
}

export const initializeSearchEntry = ({ key, query, fromHome, cartSearch }) => (dispatch, getState) => {
    const state = getState()
    const initialized = state.get('initializedSearchEntry')
    if (initialized != null && (!(fromHome || cartSearch) || initialized === key)) {
        return
    }
    const mapping = state.getIn(['mappings', 'atlas'])
    const preset = getFilterPreset(query[PRESET_PARAM])
    if (cartSearch) {
        const { filters, advanced, query: savedQuery } = cartSearch
        applyUrlSort(dispatch, state, savedQuery || {}, { resetMissing: true })
        dispatch(setFilterType(advanced == null ? 'basic' : 'advanced', true))
        dispatch(setAdvancedFilters(advanced ?? null, true))
        dispatch(setPresetState({
            filters: filters ?? state.get('initialActiveFilters').toJS(),
            presetId: null,
            entry: null,
        }))
        dispatch(search(0, true, true, savedQuery ? { query: savedQuery } : undefined))
    } else if (fromHome || Object.hasOwn(query, PRESET_PARAM)) {
        applyUrlSort(dispatch, state, query, { resetMissing: true })
        const presetId = preset && preset.id !== 'all' ? preset.id : null
        const defaults = makePresetFilters(mapping, preset)
        const advanced = getAppConfig().enableAdvancedFilters && Object.hasOwn(query, '_adv')
        const filters = advanced ? defaults : applyBasicSearchParams(query, defaults, mapping)
        dispatch(setFilterType(advanced ? 'advanced' : 'basic', true))
        dispatch(setAdvancedFilters(advanced ? query._adv : null, true))
        dispatch(setPresetState({
            presetId, filters: applyPresetQuery(preset, filters, mapping),
            entry: presetId ? { presetId, query: { ...query } } : null,
        }))
        dispatch(search(0, true))
    } else {
        dispatch(search(0, true, null, { query }))
    }
    dispatch({ type: ACTIONS.SET_INITIALIZED_SEARCH_ENTRY, payload: key })
}

export const changeSearchPreset = (id, { reset = false, clearKeys = [] } = {}) => (dispatch, getState) => {
    const state = getState()
    const current = state.get('activeFilters').toJS()
    const mapping = state.getIn(['mappings', 'atlas'])
    const preset = getFilterPreset(id)
    const presetId = preset && preset.id !== 'all' ? preset.id : null
    const entry = state.get('searchPresetEntry')
    const defaults = makePresetFilters(mapping, preset)
    const { filters, kept: retainedKeys } = reset
        ? { filters: applyBasicSearchParams(entry?.presetId === presetId ? entry.query : {}, defaults, mapping), kept: [] }
        : planPresetSwitch(current, defaults, [...clearKeys, ...Object.keys(preset?.query || {})])
    dispatch(setPresetState({ filters: applyPresetQuery(preset, filters, mapping), presetId, entry, retainedKeys }))
    dispatch(clearResults())
    dispatch(search(0, true))
}

/**
 * Updates active missions
 * A list of missions that have results based on the current filters
 *
 * @param {string[]} missions - new array of active missions
 * @return {Object} redux action
 */
export const updateActiveMissions = (missions) => {
    return {
        type: ACTIONS.UPDATE_ACTIVE_MISSIONS,
        payload: {
            missions,
        },
    }
}

/**
 * Updates the map's geo grid
 *
 * @param {Object[]} buckets - agg buckets defining the map's geo grid
 * @return {Object} redux action
 */
export const updateGeoGrid = (buckets) => {
    return {
        type: ACTIONS.UPDATE_GEO_GRID,
        payload: {
            buckets,
        },
    }
}

/**
 * Applies a results response (network or cached) to the store
 *
 * @param {function} dispatch - redux dispatch
 * @param {Object} response - object with the elasticsearch response body under `data`
 * @param {Object} options - the originating search's page, filtersNeedUpdate, pageNeedsUpdate and dsl
 */
const handleSearchResponse = (
    dispatch,
    response,
    { page, filtersNeedUpdate, pageNeedsUpdate, dsl, cartSearch }
) => {
    const responseError = getSearchResponseError(response, { expectHits: true })
    if (responseError != null) {
        throw responseError
    }

    let cartImages = []
    for (let i = 0; i < 4 && i < response.data.hits.hits.length; i++) {
        const release_id = getIn(response.data.hits.hits[i]._source, ES_PATHS.release_id)
        cartImages.push(
            `${getIn(response.data.hits.hits[i]._source, ES_PATHS.thumb)}${
                release_id != null && release_id != 0 ? `::${release_id}` : ''
            }`
        )
    }

    const resultsTotal = getIn(response, 'data.hits.total.value')
    dispatch({
        type: ACTIONS.SET_LAST_QUERY,
        payload: {
            total: resultsTotal,
            images: cartImages,
            query: dsl.query,
            cartSearch,
        },
    })

    // Update Results
    dispatch({
        type: ACTIONS.ADD_RESULTS,
        payload: {
            results: response.data.hits.hits,
            total: resultsTotal,
            page: page,
        },
    })

    if (resultsTotal === 0) dispatch(setResultsStatus(resultsStatuses.NONE))
    else dispatch(setResultsStatus(resultsStatuses.SUCCESSFUL))

    if (filtersNeedUpdate) {
        dispatch(checkItemInResults('clear'))
    }

    if (pageNeedsUpdate) {
        dispatch({
            type: ACTIONS.SET_RESULTS_PAGE,
            payload: { page },
        })
    }
}

export const extractDateRangeBounds = (agg) => {
    const min = agg?.min?.value
    const max = agg?.max?.value
    if (
        typeof min !== 'number' ||
        !Number.isFinite(min) ||
        typeof max !== 'number' ||
        !Number.isFinite(max)
    ) {
        return null
    }
    return { min, max }
}

/**
 * Applies an aggs-only response to the active missions, geo grid and filter fields
 *
 * @param {function} dispatch - redux dispatch
 * @param {function} getState - redux getState
 * @param {Object} aggs - elasticsearch aggregations
 * @param {string[]} filterKeys - active filters the aggs were requested for
 */
const applyFacetsResponse = (dispatch, getState, aggs, filterKeys) => {
    // Set Active Missions list
    if (aggs._activeMissions?.buckets) {
        const nextActiveMissions = []
        aggs._activeMissions.buckets.forEach((b) => {
            if (b.doc_count > 0) {
                nextActiveMissions.push(b.key)
            }
        })
        dispatch(updateActiveMissions(nextActiveMissions))
    }

    // Geogrid
    if (aggs._geoGrid?.buckets) {
        const geoGrid = aggs._geoGrid.buckets.map(({ key, doc_count }) => ({
            bbox: geohash.decode_bbox(key),
            doc_count,
            key,
        }))
        dispatch(updateGeoGrid(geoGrid))
    } else if (filterKeys.length === 0 && getAppConfig().enableMap) {
        // Don't keep showing a previous query's heatmap
        dispatch(updateGeoGrid([]))
    }

    // Update Filters
    const activeFilters = getState().get('activeFilters').toJS()
    const updatedFilters = {}
    filterKeys.forEach((filter) => {
        if (filter[0] === '_' || !aggs[filter] || activeFilters[filter] == null) {
            return
        }
        const missingAgg = aggs[`${filter}${MISSING_AGG_SUFFIX}`]
        const missingCount = typeof missingAgg?.doc_count === 'number' ? missingAgg.doc_count : null
        activeFilters[filter].facets.forEach((facet, i) => {
            if (missingCount != null) {
                activeFilters[filter].facets[i].missingCount = missingCount
            }
            if (facet.type == 'keyword') {
                let buckets = aggs[filter].buckets

                // Since we'ew filtering, clear the existing bucket aggs
                if (facet?.state?.__filter != null && facet?.state?.__filter != '')
                    activeFilters[filter].facets[i].fields = []

                // Account for nested buckets
                if (aggs[filter].nested) {
                    buckets = []
                    aggs[filter].nested.buckets.forEach((b) => {
                        const newBucket = {
                            key: b.key,
                            doc_count: b.reverse_nested ? b.reverse_nested.doc_count : b.doc_count,
                        }
                        buckets.push(newBucket)
                    })
                }
                if (facet.component === 'list' && getState().get('filterType') !== 'advanced') {
                    keywordCounts.set(filter, { queryKey: currentFacetsQueryKey, buckets })
                    activeFilters[filter].facets[i].fields = mergeKeywordValues(
                        keywordBaselines.get(filter)?.values || [], buckets, facet.state
                    )
                } else {
                    activeFilters[filter].facets[i].fields = mergeFields(
                        activeFilters[filter].facets[i].fields, buckets
                    )
                }
            } else if (facet.type === 'date_range') {
                activeFilters[filter].facets[i].bounds = extractDateRangeBounds(aggs[filter])
            } else {
                let buckets = aggs[filter].buckets

                // Account for nested buckets
                if (aggs[filter].nested) {
                    buckets = []
                    aggs[filter].nested.buckets.forEach((b) => {
                        const newBucket = {
                            key: b.key,
                            doc_count: b.reverse_nested ? b.reverse_nested.doc_count : b.doc_count,
                        }
                        if (b.min != null) newBucket.min = b.min
                        if (b.max != null) newBucket.max = b.max
                        buckets.push(newBucket)
                    })
                }

                // Sort buckets numerically, else case-insensitively
                buckets.sort((a, b) =>
                    typeof a.key === 'number' && typeof b.key === 'number'
                        ? a.key - b.key
                        : String(a.key).localeCompare(String(b.key), undefined, {
                              sensitivity: 'base',
                          })
                )

                activeFilters[filter].facets[i].fields = buckets
            }
        })
        updatedFilters[filter] = activeFilters[filter]
    })
    if (Object.keys(updatedFilters).length > 0) {
        dispatch(updateActiveFilters(updatedFilters))
    }
}

/**
 * Applies a search url's query (filter states, advanced query) to the active filters
 *
 * @param {function} dispatch - redux dispatch
 * @param {Object} url - parsed url
 * @param {Object} nextActiveFilters - active filters to apply the url to
 * @param {Object} atlasMapping - atlas mappings
 * @return {Object} nextActiveFilters
 */
const applyUrlQuery = (dispatch, url, nextActiveFilters, atlasMapping) => {
    if (getAppConfig().enableAdvancedFilters && Object.hasOwn(url.query, '_adv')) {
        dispatch(setAdvancedFilters(url.query._adv, true))
        dispatch(setFilterType('advanced', true))
        return nextActiveFilters
    }
    return applyBasicSearchParams(url.query, nextActiveFilters, atlasMapping)
}

const getGeoFilter = (state, field) =>
    getIn(state.getIn(['mappings', 'atlas']), ['groups', 'common', 'groups', field])

const getSecondaryAggs = (state) => {
    // Always include a mission agg so that other components can know
    // what the active missions are
    const aggs = {
        _activeMissions: {
            terms: { field: ES_PATHS.mission.join('.'), size: 500, order: { _key: 'asc' } },
        },
    }
    if (
        getAppConfig().enableMap &&
        getGeoFilter(state, 'geo_location')?.facets?.[0]?.geoType === 'geo_point'
    ) {
        aggs._geoGrid = {
            geohash_grid: {
                field: ES_PATHS.geo_location.join('.'),
                precision: 2,
            },
        }
    }
    return aggs
}

// Aggs are sent as separate size: 0 searches so slow aggs can't delay or fail the results.
// The `secondary` request holds the mission and map aggs, `filter` the expanded filter's agg.
const FACETS_ES_TIMEOUT = '20s'
let currentFacetsQuery = null
let currentFacetsQueryKey = null
const facetsRequests = { secondary: null, filter: null }
const keywordBaselines = new Map()
const keywordCounts = new Map()
// The query the mission and map aggs were last requested for
let secondaryQueryKey = null

const abortFacetsRequest = (dispatch, slot) => {
    const request = facetsRequests[slot]
    if (request == null) {
        return
    }
    facetsRequests[slot] = null
    request.controller.abort()
    // Lets an interrupted filter load again the next time it's expanded
    if (request.queryKey === currentFacetsQueryKey && request.filterKeys.length > 0) {
        dispatch(setFacetsStatus(request.filterKeys, null))
    }
}

const requestFacets = (dispatch, getState, slot, aggs, filterKeys, query = currentFacetsQuery) => {
    abortFacetsRequest(dispatch, slot)

    const dsl = {
        query,
        size: 0,
        track_total_hits: false,
        timeout: FACETS_ES_TIMEOUT,
        aggs,
    }
    const cacheKey = JSON.stringify(dsl)

    // A filter removed while its request was in flight must not come back already loaded
    const getActiveFilterKeys = () =>
        filterKeys.filter((key) => getState().getIn(['activeFilters', key]) != null)

    const applyData = (data) => {
        applyFacetsResponse(dispatch, getState, data.aggregations || {}, filterKeys)
        const activeFilterKeys = getActiveFilterKeys()
        if (activeFilterKeys.length > 0) {
            // ES returns what it gathered so far when it hits its timeout
            const partial = data.timed_out === true || data._shards?.failed > 0
            dispatch(
                setFacetsStatus(
                    activeFilterKeys,
                    partial ? facetsStatuses.TIMED_OUT : facetsStatuses.LOADED
                )
            )
        }
    }
    const dispatchFacetsError = (err) => {
        console.error('Failed to load filter aggregations', err)
        if (filterKeys.length > 0) {
            dispatch(setFacetsStatus(getActiveFilterKeys(), facetsStatuses.ERROR))
        } else {
            secondaryQueryKey = null
            if (getAppConfig().enableMap) {
                dispatch(updateGeoGrid([]))
            }
        }
    }

    const cachedData = getCachedSearch(cacheKey)
    if (cachedData != null) {
        try {
            applyData(cachedData)
        } catch (err) {
            searchCache.delete(cacheKey)
            dispatchFacetsError(err)
        }
        return
    }

    const request = {
        controller: new AbortController(),
        queryKey: currentFacetsQueryKey,
        filterKeys,
    }
    facetsRequests[slot] = request
    if (filterKeys.length > 0) {
        dispatch(setFacetsStatus(filterKeys, facetsStatuses.LOADING))
    }

    axios
        .post(`${domain}${endpoints.search}`, dsl, {
            ...getHeader(),
            signal: request.controller.signal,
        })
        .then((response) => {
            if (request.controller.signal.aborted) {
                return
            }
            facetsRequests[slot] = null
            const responseError = getSearchResponseError(response)
            if (responseError != null) {
                throw responseError
            }
            if (isCacheableSearchResponse(response)) {
                setCachedSearch(cacheKey, structuredClone(response.data))
            }
            applyData(response.data)
        })
        .catch((err) => {
            if (request.controller.signal.aborted) {
                return
            }
            if (facetsRequests[slot] === request) {
                facetsRequests[slot] = null
            }
            searchCache.delete(cacheKey)
            dispatchFacetsError(err)
        })
}

const loadExpandedFilterFacets = (dispatch, getState, filterAggs, force) => {
    const state = getState()
    const filterKey = state.get('expandedFilter')
    if (filterKey == null || filterAggs[filterKey] == null) {
        return
    }
    const status = state.getIn(['facetsStatus', filterKey])
    if (!force && status != null && status !== facetsStatuses.ERROR) {
        return
    }
    const filter = state.getIn(['activeFilters', filterKey]).toJS()
    const isKeywordList = filter.facets.some((facet) => facet.type === 'keyword' && facet.component === 'list')
    const isSelfSkippingFilter =
        isKeywordList ||
        filter.facets.some((facet) => ['input_range', 'slider_range', 'date_range'].includes(facet.type))
    const query = isSelfSkippingFilter && state.get('filterType') !== 'advanced'
        ? buildSearchQuery(state, state.get('activeFilters').toJS(), { skipCheckedFilter: filterKey }).query
        : currentFacetsQuery
    const requestAggs = { [filterKey]: filterAggs[filterKey] }
    const missingAggKey = `${filterKey}${MISSING_AGG_SUFFIX}`
    if (filterAggs[missingAggKey] != null) {
        requestAggs[missingAggKey] = filterAggs[missingAggKey]
    }
    requestFacets(dispatch, getState, 'filter', requestAggs, [filterKey], query)
    if (isKeywordList && state.get('filterType') !== 'advanced') {
        loadKeywordBaseline(dispatch, getState, filterKey, filterAggs[filterKey])
    }
}

const loadKeywordBaseline = (dispatch, getState, filterKey, agg) => {
    if (keywordBaselines.has(filterKey)) {
        return
    }
    const baseline = { values: [] }
    keywordBaselines.set(filterKey, baseline)
    const dsl = {
        query: buildSearchQuery(getState(), {}).query,
        size: 0,
        track_total_hits: false,
        timeout: FACETS_ES_TIMEOUT,
        aggs: { [filterKey]: agg },
    }
    axios.post(`${domain}${endpoints.search}`, dsl, getHeader()).then((response) => {
        if (!isCacheableSearchResponse(response)) {
            throw new Error('Incomplete filter baseline')
        }
        const result = response.data.aggregations?.[filterKey]
        baseline.values = result?.nested
            ? result.nested.buckets.map((bucket) => ({ key: bucket.key, doc_count: bucket.reverse_nested?.doc_count ?? bucket.doc_count }))
            : result?.buckets || []
        const counts = keywordCounts.get(filterKey)
        const filter = getState().getIn(['activeFilters', filterKey])?.toJS()
        if (!filter || counts?.queryKey !== currentFacetsQueryKey || getState().get('filterType') === 'advanced') {
            return
        }
        filter.facets.forEach((facet) => {
            if (facet.type === 'keyword' && facet.component === 'list') {
                facet.fields = mergeKeywordValues(baseline.values, counts.buckets, facet.state)
            }
        })
        dispatch(updateActiveFilters({ [filterKey]: filter }))
    }).catch(() => {
        keywordBaselines.delete(filterKey)
    })
}

/**
 * Loads the aggs a search needs. A new query invalidates the mission and map aggs and
 * every filter's aggs; only those for the open map and the expanded filter are requested.
 */
const loadFacets = (dispatch, getState, query, filterAggs) => {
    const queryKey = JSON.stringify(query)
    if (queryKey !== currentFacetsQueryKey) {
        Object.keys(facetsRequests).forEach((slot) => abortFacetsRequest(dispatch, slot))
        currentFacetsQuery = query
        currentFacetsQueryKey = queryKey
        dispatch({ type: ACTIONS.RESET_FACETS_STATUS, payload: {} })
        if (!getState().get('mapVisible')) {
            // Hidden until the map opens, which then loads the new grid
            secondaryQueryKey = null
            dispatch(updateGeoGrid([]))
        }
    }
    loadSecondaryFacets(dispatch, getState)
    loadExpandedFilterFacets(dispatch, getState, filterAggs)
}

/**
 * Loads the mission and map aggs for the current query. Only the map uses them,
 * so they wait until it's open.
 */
const loadSecondaryFacets = (dispatch, getState) => {
    if (
        currentFacetsQuery == null ||
        !getState().get('mapVisible') ||
        secondaryQueryKey === currentFacetsQueryKey
    ) {
        return
    }
    secondaryQueryKey = currentFacetsQueryKey
    requestFacets(dispatch, getState, 'secondary', getSecondaryAggs(getState()), [])
}

/**
 * Sets whether the map is open, loading its aggs when it opens
 *
 * @param {boolean} visible
 */
export const setMapVisible = (visible) => {
    return (dispatch, getState) => {
        if (getState().get('mapVisible') === visible) {
            return
        }
        dispatch({ type: ACTIONS.SET_MAP_VISIBLE, payload: { visible } })
        loadSecondaryFacets(dispatch, getState)
    }
}

/**
 * Sets the aggs status of filters
 *
 * @param {string[]} filterKeys
 * @param {string|null} status - one of facetsStatuses, or null to mark as not loaded
 */
export const setFacetsStatus = (filterKeys, status) => ({
    type: ACTIONS.SET_FACETS_STATUS,
    payload: { filterKeys, status },
})

/**
 * Sets which filter is expanded and lazily loads its aggs
 *
 * @param {string|null} filterKey
 */
export const setExpandedFilter = (filterKey) => {
    return (dispatch) => {
        dispatch({ type: ACTIONS.SET_EXPANDED_FILTER, payload: { filterKey } })
        dispatch(loadFilterFacets())
    }
}

/**
 * Loads the expanded filter's aggs for the current search if they aren't loaded yet
 *
 * @param {boolean} force (opt) - reload even if loaded (e.g. to retry a timed out agg)
 */
export const loadFilterFacets = (force) => {
    return (dispatch, getState) => {
        // The first search hasn't run yet and will load them itself
        if (currentFacetsQuery == null) {
            return
        }
        const state = getState()
        const { aggs } = buildSearchQuery(state, state.get('activeFilters').toJS())
        loadExpandedFilterFacets(dispatch, getState, aggs, force)
    }
}

export const buildMissingAgg = (field, nestedPath) =>
    nestedPath
        ? {
              filter: {
                  bool: {
                      must_not: [
                          {
                              nested: {
                                  path: nestedPath,
                                  query: { exists: { field } },
                              },
                          },
                      ],
                  },
              },
          }
        : {
              missing: {
                  field,
              },
          }

export const buildMissingQuery = (field, nestedPath) => ({
    bool: {
        must_not: [
            nestedPath
                ? {
                      nested: {
                          path: nestedPath,
                          query: { exists: { field } },
                      },
                  }
                : { exists: { field } },
        ],
    },
})

/**
 * Builds the search query and the per filter aggs for the active filters
 *
 * @param {Object} state - redux state
 * @param {Object} activeFilters
 * @return {{query: Object, aggs: Object}}
 */
export const buildSearchQuery = (state, activeFilters, { skipCheckedFilter } = {}) => {
    const filterType = state.getIn(['filterType'])

    // Make aggs from filter.field and filter.props.fields
    let aggs = {}

    // Make query
    let query = {}
    let hasAdvancedQuery = false
    if (filterType === 'advanced') {
        const trimmedQuery = removeComments(state.getIn(['advancedFilters']))

        if (trimmedQuery) {
            query.bool = {
                must: [
                    {
                        query_string: {
                            query: `_exists_:gather.uri AND (${trimmedQuery})`,
                        },
                    },
                ],
            }
            hasAdvancedQuery = true
        }
    } else {
        Object.keys(activeFilters).forEach((filter) => {
            let toAddToMust = []
            let filterConditions = [] // For __filter (AND logic)
            let checkedItems = [] // For checked items (OR logic within AND)

            activeFilters[filter].facets.forEach((facet) => {
                if (facet.type === 'geo_bounds') {
                    const geoQuery = buildGeoBoundsQuery(facet)
                    if (geoQuery) {
                        query.bool = query.bool || { must: [] }
                        query.bool.must.push(geoQuery)
                    }
                    return
                }

                let field = facet.field

                if (filter[0] !== '_') {
                    switch (facet.type) {
                        case 'input_range':
                            if (facet.nestedPath) {
                                aggs[filter] = {
                                    nested: {
                                        path: facet.nestedPath,
                                    },
                                    aggs: {
                                        nested: {
                                            variable_width_histogram: {
                                                field: field,
                                                buckets: 64,
                                            },
                                            aggs: {
                                                reverse_nested: {
                                                    reverse_nested: {},
                                                },
                                            },
                                        },
                                    },
                                }
                            } else {
                                aggs[filter] = {
                                    variable_width_histogram: {
                                        field: field,
                                        buckets: 64,
                                    },
                                }
                            }
                            break
                        case 'date_range':
                            aggs[filter] = facet.nestedPath
                                ? {
                                      nested: {
                                          path: facet.nestedPath,
                                      },
                                      aggs: {
                                          min: { min: { field } },
                                          max: { max: { field } },
                                      },
                                  }
                                : {
                                      filter: { match_all: {} },
                                      aggs: {
                                          min: { min: { field } },
                                          max: { max: { field } },
                                      },
                                  }
                            break
                        default:
                            if (facet.nestedPath) {
                                aggs[filter] = {
                                    nested: {
                                        path: facet.nestedPath,
                                    },
                                    aggs: {
                                        nested: {
                                            terms: {
                                                field: field,
                                                size: 500,
                                                order: { _key: 'asc' },
                                            },
                                            aggs: {
                                                reverse_nested: {
                                                    reverse_nested: {},
                                                },
                                            },
                                        },
                                    },
                                }
                            } else {
                                aggs[filter] = {
                                    terms: {
                                        field: field,
                                        size: 500,
                                        order: { _key: 'asc' },
                                    },
                                }
                            }
                            break
                    }
                    if (['keyword', 'input_range', 'slider_range', 'date_range'].includes(facet.type)) {
                        aggs[`${filter}${MISSING_AGG_SUFFIX}`] = buildMissingAgg(field, facet.nestedPath)
                    }
                }

                if (facet.state) {
                    switch (facet.type) {
                        case 'query_string':
                            if (typeof facet.state.input === 'string' && facet.state.input.length > 0) {
                                query.bool = query.bool || {
                                    must: [],
                                }

                                const raw = facet.state.input
                                const value = `${raw.startsWith('*') ? '' : '*'}${raw}${raw.endsWith('*') ? '' : '*'}`
                                toAddToMust.push({
                                    wildcard: {
                                        [ES_PATHS.uri.join('.')]: {
                                            value,
                                            case_insensitive: true,
                                        },
                                    },
                                })
                            }
                            break
                        case 'text':
                        case 'number':
                            if (facet.state.input != null) {
                                query.bool = query.bool || {
                                    must: [],
                                }
                                toAddToMust.push({
                                    match: {
                                        [field]: facet.state.input,
                                    },
                                })
                            }
                        case 'input_range':
                        case 'slider_range':
                            if (filter === skipCheckedFilter) {
                                break
                            }
                            if (facet.state[MISSING_FILTER_KEY] === true) {
                                query.bool = query.bool || {
                                    must: [],
                                }
                                toAddToMust.push(buildMissingQuery(field, facet.nestedPath))
                            } else if (
                                facet.state.range != null &&
                                facet.state.range.length == 2 &&
                                facet.state.range[0] != null &&
                                facet.state.range[1] != null
                            ) {
                                query.bool = query.bool || {
                                    must: [],
                                }

                                if (facet.nestedPath) {
                                    toAddToMust.push({
                                        nested: {
                                            path: facet.nestedPath,
                                            query: {
                                                bool: {
                                                    must: [
                                                        {
                                                            range: {
                                                                [field]: {
                                                                    gte: facet.state.range[0],
                                                                    lte: facet.state.range[1],
                                                                },
                                                            },
                                                        },
                                                    ],
                                                },
                                            },
                                        },
                                    })
                                } else {
                                    toAddToMust.push({
                                        range: {
                                            [field]: {
                                                gte: facet.state.range[0],
                                                lte: facet.state.range[1],
                                            },
                                        },
                                    })
                                }
                            }
                            break
                        case 'date_range':
                            if (filter === skipCheckedFilter) {
                                break
                            }
                            if (facet.state[MISSING_FILTER_KEY] === true) {
                                query.bool = query.bool || {
                                    must: [],
                                }
                                toAddToMust.push(buildMissingQuery(field, facet.nestedPath))
                            } else if (
                                facet.state.daterange != null &&
                                (facet.state.daterange.start != null ||
                                    facet.state.daterange.end != null)
                            ) {
                                query.bool = query.bool || {
                                    must: [],
                                }
                                toAddToMust.push({
                                    range: {
                                        [field]: {
                                            gte:
                                                facet.state.daterange.start ||
                                                '0001-01-01T00:00:00.000Z',
                                            lte:
                                                facet.state.daterange.end ||
                                                '9999-01-01T00:00:00.000Z',
                                        },
                                    },
                                })
                            }
                            break
                        default:
                            Object.keys(facet.state).forEach((value) => {
                                if (value === 'exclude' && Array.isArray(facet.state[value])) {
                                    query.bool = query.bool || { must: [] }
                                    query.bool.must_not = query.bool.must_not || []
                                    facet.state[value].forEach((excludeVal) => {
                                        query.bool.must_not.push({
                                            match: { [field]: excludeVal },
                                        })
                                    })
                                } else if (
                                    value === '__filter' &&
                                    facet.state[value] != null &&
                                    facet.state[value] != ''
                                ) {
                                    query.bool = query.bool || {
                                        must: [],
                                    }
                                    let qs_input = '.*' + facet.state[value] + '.*'
                                    filterConditions.push({
                                        regexp: {
                                            [field]: {
                                                value: qs_input,
                                                case_insensitive: true,
                                            },
                                        },
                                    })
                                } else if (
                                    value === MISSING_FILTER_KEY &&
                                    facet.state[value] === true &&
                                    !(
                                        filter === skipCheckedFilter &&
                                        facet.type === 'keyword' &&
                                        facet.component === 'list'
                                    )
                                ) {
                                    query.bool = query.bool || {
                                        must: [],
                                    }
                                    checkedItems.push(buildMissingQuery(field, facet.nestedPath))
                                } else if (
                                    value !== MISSING_FILTER_KEY &&
                                    facet.state[value] &&
                                    !(
                                        filter === skipCheckedFilter &&
                                        facet.type === 'keyword' &&
                                        facet.component === 'list'
                                    )
                                ) {
                                    query.bool = query.bool || {
                                        must: [],
                                    }
                                    if (facet.nestedPath) {
                                        checkedItems.push({
                                            nested: {
                                                path: facet.nestedPath,
                                                query: {
                                                    bool: {
                                                        must: [
                                                            {
                                                                match: {
                                                                    [field]: value,
                                                                },
                                                            },
                                                        ],
                                                    },
                                                },
                                            },
                                        })
                                    } else {
                                        checkedItems.push({
                                            match: {
                                                [field]: value,
                                            },
                                        })
                                    }
                                }
                            })
                    }
                }
            })

            // Add filter conditions directly to must clause (AND logic)
            filterConditions.forEach((condition) => {
                query.bool.must.push(condition)
            })

            // Add checked items as should clause (OR logic within the AND)
            if (checkedItems.length > 0) {
                query.bool.must.push({
                    bool: {
                        should: checkedItems,
                    },
                })
            }

            // Legacy support: if no separate arrays were used, fall back to original logic
            if (toAddToMust.length > 0) {
                query.bool.must.push({
                    bool: {
                        should: toAddToMust,
                    },
                })
            }
        })
    }

    // Default to searching everything with a gather
    if (!hasAdvancedQuery) {
        query.bool = query.bool || {}
        query.bool.must = query.bool.must || []
        query.bool.must.push({ exists: { field: 'gather.uri' } })
    }

    // Always filter out deprecated products in search
    query.bool = query.bool || {}
    query.bool.must_not = query.bool.must_not || []
    query.bool.must_not.push({
        wildcard: {
            'gather.pds_archive.bundle_id': '*deprecated*',
        },
    })
    query.bool.must_not.push({
        wildcard: {
            'gather.pds_archive.volume_id': '*deprecated*',
        },
    })

    return { query, aggs }
}

/**
 * Performs a search based on activeFilters
 *
 * @param {number} page (opt) - page to query from
 * @param {boolean} filtersNeedUpdate (opt) - true if they do
 * @param {boolean} pageNeedsUpdate (opt) - true if it does
 */
export const search = (page, filtersNeedUpdate, pageNeedsUpdate, url, forceActiveFilters) => {
    return (dispatch, getState) => {
        // Capture a search url's state into the filters first so that one search covers it
        if (url != null && Object.keys(url.query).length > 0) {
            const urlState = getState()
            applyUrlSort(dispatch, urlState, url.query)
            const nextActiveFilters = applyUrlQuery(
                dispatch,
                url,
                forceActiveFilters || urlState.get('activeFilters').toJS(),
                urlState.getIn(['mappings', 'atlas'])
            )
            dispatch(updateActiveFilters(nextActiveFilters))
            dispatch(search(page, filtersNeedUpdate, pageNeedsUpdate))
            return
        }

        const state = getState()
        const activeFilters = forceActiveFilters || state.get('activeFilters').toJS()
        const resultsPerPage = state.getIn(['resultsPaging', 'resultsPerPage'])
        const resultSorting = state.getIn(['resultSorting']).toJS()

        const resultsTable = state.getIn(['resultsTable']).toJS()

        page = page || 0
        let from = page
        from *= resultsPerPage

        const { query, aggs } = buildSearchQuery(state, activeFilters)

        let source = [
            ES_PATHS.uri.join('.'),
            ES_PATHS.gather_uri.join('.'),
            ES_PATHS.pds_archive._self.join('.'),
            ES_PATHS.release_id.join('.'),
            ES_PATHS.archive.size.join('.'),
            ES_PATHS.mission.join('.'),
            ES_PATHS.spacecraft.join('.'),
            ES_PATHS.target.join('.'),
            ES_PATHS.instrument.join('.'),
            ES_PATHS.product_type.join('.'),
            ES_PATHS.group_id.join('.'),
            ES_PATHS.start_time.join('.'),
            ES_PATHS.ml_classifications.join('.'),
            ES_PATHS.ml_novelty_score.join('.'),
        ]

        if (getAppConfig().enableMap) {
            source.push(ES_PATHS.geo_location.join('.'), ES_PATHS.geo_footprint.join('.'))
        }

        if (resultsTable?.columns?.length > 0) {
            source = source.concat(resultsTable.columns)
        }

        const mappingAll = state.getIn(['mappings', 'all'])
        const sortSpec = buildSearchSortSpec(mappingAll, resultSorting, {
            noveltyField: ES_PATHS.ml_novelty_score.join('.'),
            startTimeField: ES_PATHS.start_time.join('.'),
            uriField: ES_PATHS.uri.join('.'),
            releaseIdField: ES_PATHS.release_id.join('.'),
        })

        const dsl = {
            query,
            from,
            size: resultsPerPage,
            sort: [sortSpec],
            collapse: {
                field: ES_PATHS.uri.join('.'),
            },
            track_total_hits: true,
            _source: [...new Set(source)],
        }

        lastDSL = dsl

        const cacheKey = JSON.stringify(dsl)
        const signature = getSearchSignature(dsl)
        if (signature !== currentSearchSignature) {
            resultsAbortController?.abort()
            resultsAbortController = new AbortController()
        }
        const { signal } = resultsAbortController
        currentSearchSignature = signature
        const isSuperseded = () => currentSearchSignature !== signature
        const cartSearch = state.get('filterType') === 'advanced'
            ? { advanced: state.get('advancedFilters') || '' }
            : { filters: Object.fromEntries(Object.entries(activeFilters).map(([key, filter]) => [
                key,
                { ...filter, facets: filter.facets.map((facet) => {
                    const snapshot = { ...facet }
                    delete snapshot.fields
                    delete snapshot.missingCount
                    return snapshot
                }) },
            ])) }
        const responseOptions = { page, filtersNeedUpdate, pageNeedsUpdate, dsl, cartSearch }
        const dispatchSearchError = (err) => {
            dispatch(
                setResultsStatus(resultsStatuses.ERROR, { error: getSearchErrorMessage(err) })
            )
        }

        // A newer search supersedes any cached replay that hasn't been applied yet
        clearTimeout(pendingCachedReplay)
        pendingCachedReplay = null

        loadFacets(dispatch, getState, query, aggs)

        const cachedData = getCachedSearch(cacheKey)
        if (cachedData != null) {
            // Replay on a later task, like a network response, so views render the
            // pre-search state (e.g. cleared results) before the new results arrive
            pendingCachedReplay = setTimeout(() => {
                pendingCachedReplay = null
                try {
                    handleSearchResponse(dispatch, { data: cachedData }, responseOptions)
                } catch (err) {
                    searchCache.delete(cacheKey)
                    dispatchSearchError(err)
                }
            }, 0)
            return
        }

        // Only after the cache miss so cached replays don't flash the searching overlay
        if (page > 0) {
            const activePages = getState().getIn(['resultsPaging', 'activePages']).toJS()
            const direction = activePages.includes(page + 1) ? 'up' : 'down'
            dispatch(setResultsStatus(resultsStatuses.LOADING, { direction }))
        } else {
            dispatch(setResultsStatus(resultsStatuses.SEARCHING))
        }

        axios
            .post(`${domain}${endpoints.search}`, dsl, { ...getHeader(), signal })
            .then((response) => {
                const cacheableData = isCacheableSearchResponse(response)
                    ? structuredClone(response.data)
                    : null
                // Cached before handling so a repeat of this search can reuse it
                if (cacheableData != null) setCachedSearch(cacheKey, cacheableData)
                // A response for a search the user has since moved away from must not overwrite it
                if (isSuperseded()) return
                try {
                    handleSearchResponse(dispatch, response, responseOptions)
                } catch (err) {
                    searchCache.delete(cacheKey)
                    throw err
                }
            })
            .catch((err) => {
                if (isSuperseded()) return
                dispatchSearchError(err)
            })
    }
}

/**
 * Searches for a single uri and updates the active recordData
 *
 * @param {string} uri
 */
export const searchRecordByURI = (uri) => {
    return (dispatch, getState) => {
        if (uri == null) {
            const urlParams = new URLSearchParams(window.location.search)
            uri = urlParams.get('uri')
        }

        const cached = getCachedRecord(uri)
        if (cached) {
            recordAbortController?.abort()
            recordAbortController = null
            dispatch(setRecordData(cached))
            return Promise.resolve(cached)
        }

        // Make query
        const query = {
            bool: {
                must: [
                    {
                        match: { [ES_PATHS.uri.join('.')]: uri },
                    },
                ],
            },
        }

        const dsl = {
            query,
            sort: [{ [ES_PATHS.release_id.join('.')]: 'desc' }],
            collapse: {
                field: ES_PATHS.uri.join('.'),
            },
            from: 0,
            size: 1,
        }

        recordAbortController?.abort()
        recordAbortController = new AbortController()
        const { signal } = recordAbortController

        // Returned so callers can tell a pending record from an unresolvable one.
        return axios
            .post(`${domain}${endpoints.search}`, dsl, {
                ...getHeader(),
                signal,
                validateStatus: (status) => status >= 200 && status < 300,
            })
            .then((response) => {
                if (signal.aborted) {
                    return
                }
                const newRecordData = getIn(response, ['data', 'hits', 'hits', 0, '_source'], {})

                if (Object.keys(newRecordData).length > 0) {
                    setCachedRecord(uri, newRecordData)
                }
                dispatch(setRecordData(newRecordData))
            })
            .catch((err) => {
                if (signal.aborted || axios.isCancel?.(err) || err?.name === 'CanceledError') {
                    return
                }
                console.error('searchRecordByURI - DSL Error')
                console.dir(err)
                return { error: true }
            })
    }
}

/**
 * Searches for a single uri and updates the active recordData
 *
 * @param {string} uri
 */
export const getDataByURI = (name, uri, release_id, skipGetPDS) => {
    return (dispatch, getState) => {
        if (uri == null) return
        axios
            .get(skipGetPDS === true ? uri : getPDSUrl(uri, release_id))
            .then((response) => {
                dispatch(setData(name, response.data || {}))
            })
            .catch((err) => {
                console.error('getDataByURI - Error')
                console.dir(err)
            })
    }
}

/**
 * Used for user selection of facet fields
 *
 * @param {string} filterKey - name of filter
 * @param {number} fieldId - index of field under filter
 * @param {any} state - field state
 */
export const setFieldState = (filterKey, fieldId, state, dontSearch) => {
    return (dispatch, getState) => {
        dispatch({
            type: ACTIONS.SET_FIELD_STATE,
            payload: {
                filterKey,
                fieldId,
                state,
            },
        })

        dispatch(clearResults())

        if (dontSearch == null) dispatch(search(0, true, true))
    }
}

/**
 * Sets the advancedFilters query
 *
 * @param {string} advancedFilters - full code editor string
 */
export const setAdvancedFilters = (advancedFilters, dontSearch) => {
    return (dispatch, getState) => {
        dispatch({
            type: ACTIONS.SET_ADVANCED_FILTERS,
            payload: {
                advancedFilters,
            },
        })

        dispatch(clearResults())

        if (dontSearch == null) dispatch(search(0, true, true))
    }
}
/**
 * Clears the advancedFilters query
 *
 * @param {boolean} dontSearch - dont search after
 */
export const clearAdvancedFilters = (dontSearch) => {
    return (dispatch, getState) => {
        dispatch({
            type: ACTIONS.CLEAR_ADVANCED_FILTERS,
            payload: {
                advancedFilters: null,
            },
        })

        dispatch(clearResults())

        if (dontSearch == null) dispatch(search(0, true, true))
    }
}
/**
 * Sets the advancedFilters expression (is invalid if isError: true)
 *
 * @param {object} expression - react-filter-box expression
 */
export const setAdvancedFiltersExpression = (expression) => {
    return {
        type: ACTIONS.SET_ADVANCED_FILTERS_EXPRESSION,
        payload: {
            expression,
        },
    }
}

export const setMapSearchBoundary = (geometry, { clampLongitudes = false } = {}) => {
    return (dispatch, getState) => {
        const state = getState()
        const filter = getMapBoundaryFilter(state.getIn(['mappings', 'atlas']))
        if (!filter) {
            return
        }
        const [facet] = filter.facets
        const filterKey = facet.field
        const activeFilter = state.getIn(['activeFilters', filterKey])
        if (geometry == null) {
            if (activeFilter) {
                dispatch(setFieldState(filterKey, 0, normalizeGeoState({}, facet.geoType)))
            }
            return
        }
        if (geometry.type !== 'Polygon') {
            return
        }
        const longitudes = geometry.coordinates[0].map(([lon]) => lon)
        const latitudes = geometry.coordinates[0].map(([, lat]) => lat)
        const left = Math.min(...longitudes)
        const right = Math.max(...longitudes)
        const clampLongitude = (lon) => Math.max(GEO_LIMITS.west, Math.min(GEO_LIMITS.east, lon))
        const boundaryState = normalizeGeoState({
            bounds: {
                ...(clampLongitudes
                    ? { west: clampLongitude(left), east: clampLongitude(right) }
                    : normalizeDrawnLongitudes(left, right)),
                south: Math.max(Math.min(...latitudes), -89.99999999),
                north: Math.min(Math.max(...latitudes), 89.99999999),
            },
            relation: activeFilter?.getIn(['facets', 0, 'state', 'relation']),
        }, facet.geoType)
        if (!boundaryState) {
            return
        }
        if (!activeFilter) {
            dispatch(addActiveFilters({ [filterKey]: filter }))
        }
        dispatch(setFieldState(filterKey, 0, boundaryState))
        return boundaryState.bounds
    }
}

/**
 * Adds search results to the client model
 *
 * @param {array} results - results to add
 * @param {number} from - search index results starts from
 * @return {Object} redux action
 */
export const addResults = (results, page) => {
    return {
        type: ACTIONS.ADD_RESULTS,
        payload: {
            results,
            page,
        },
    }
}

/**
 * Clears all sort results
 *
 * @return {Object} redux action
 */
export const clearResults = () => {
    return {
        type: ACTIONS.CLEAR_RESULTS,
        payload: {},
    }
}

/**
 * Sets the status of results
 *
 * @return {Object} redux action
 */
export const setResultsStatus = (status, message) => {
    return {
        type: ACTIONS.SET_RESULTS_STATUS,
        payload: { status, message },
    }
}

/**
 * Sets the current page
 *
 * @return {Object} redux action
 */
export const setResultsPage = (page) => {
    return (dispatch, getState) => {
        const state = getState()
        const existingPaging = state.getIn(['resultsPaging']).toJS()
        const activePages = existingPaging.activePages

        // If we already have the page, just switch it.
        if (activePages.includes(page))
            dispatch({
                type: ACTIONS.SET_RESULTS_PAGE,
                payload: { page },
            })
        // Otherwise we have to search
        else dispatch(search(page, false, true))
    }
}

/**
 * Changes the results' sorting method
 *
 * @param {string} field - field to sort on
 * @param {string} direction - 'ASC' | 'DESC'
 * @return {Object} redux action
 */
export const setResultSorting = (field, direction) => {
    return (dispatch, getState) => {
        const state = getState()
        const currentSorting = state.getIn(['resultSorting']).toJS()
        const newSorting = {
            field: field || currentSorting.field,
            direction: direction || currentSorting.direction,
            defaultField: currentSorting.defaultField,
        }
        if (
            currentSorting.field != newSorting.field ||
            currentSorting.direction != newSorting.direction
        ) {
            dispatch({
                type: ACTIONS.SET_RESULT_SORTING,
                payload: newSorting,
            })
            dispatch(clearResults())
            dispatch(search())
        }
    }
}

/**
 * Changes the result table view's ordered columns
 *
 * @param {array[string]} columns - field to sort on
 * @return {Object} redux action
 */
export const setResultsTableColumns = (columns) => {
    return {
        type: ACTIONS.SET_RESULTS_TABLE_COLUMNS,
        payload: {
            columns,
        },
    }
}

/**
 * Check item in results
 *
 * @param {key} - result item key
 * @param {on} - default toggles | true | false
 * @return {Object} redux action
 */
export const checkItemInResults = (key, on) => {
    return (dispatch, getState) => {
        let payload = {
            key,
            on,
        }
        dispatch({
            type: ACTIONS.CHECK_ITEM_IN_RESULTS,
            payload: payload,
        })
    }
}

/**
 * Sets the grid item size for the results gridView
 *
 * @param {number} gridSize - Desired size of grid item in px
 * @return {Object} redux action
 */
export const setGridSize = (gridSize) => {
    return {
        type: ACTIONS.SET_GRID_SIZE,
        payload: {
            gridSize,
        },
    }
}

// ==================== RECORD RELATED ====================

/**
 * sets the record for the record page
 *
 * @param {Object} recordData - es hit _source
 * @return {Object} redux action
 */
export const setRecordData = (recordData) => {
    return {
        type: ACTIONS.SET_RECORD_DATA,
        payload: {
            recordData,
        },
    }
}

export const setLastViewedRecordUri = (uri) => {
    return {
        type: ACTIONS.SET_LAST_VIEWED_RECORD_URI,
        payload: {
            uri: uri || null,
        },
    }
}

/**
 * sets the label for the record page
 *
 * @param {Object} labelData - es hit _source
 * @return {Object} redux action
 */
export const setLabelData = (labelData) => {
    return {
        type: ACTIONS.SET_LABEL_DATA,
        payload: {
            labelData,
        },
    }
}

/**
 * sets the record page tab
 *
 * @param {string} newRecordViewTab
 * @return {Object} redux action
 */
export const setRecordViewTab = (newRecordViewTab) => {
    return {
        type: ACTIONS.SET_RECORD_VIEW_TAB,
        payload: {
            newRecordViewTab,
        },
    }
}

/**
 * sets which filename segment the record page explains
 *
 * @param {number|null} selected - segment index, or null for none
 * @param {boolean} showAll - explain every segment at once
 * @return {Object} redux action
 */
export const setRecordFilenamePart = (selected, showAll) => {
    return {
        type: ACTIONS.SET_RECORD_FILENAME_PART,
        payload: {
            selected,
            showAll,
        },
    }
}

// ================= FILE-EXPLORER RELATED =================
const FILEX_PAGE_SIZE = 1000
/**
 * Adds a column to the file explorer
 *
 * @param {string} [type=directory] - 'directory' | 'filter'
 * @param {string} [sort=az] - 'az' | 'za' | 'date-asc' | 'date-desc' | 'size-asc' | 'size-desc'
 * @param {Object} fields - For 'filter' type only.
        ex.[
            { display_name: 'Missions', value: 'mission' },
            { display_name: 'Spacecraft', value: 'spacecraft' }
        ]
 * @param {string} [value=first_fields_item_value] - For 'filter' type only. Active dropdown filter value
 * @return {Object} redux action
 */
export const addFilexColumn = (type, sort, fields, value, active, isLast, cb) => {
    return (dispatch, getState) => {
        let payload = {
            type: type || 'directory',
            sort: sort || 'az',
            pageSize: FILEX_PAGE_SIZE,
            results: null,
            active: active || null,
        }
        if (payload.type === 'filter') {
            payload.fields = fields || [{ display_name: 'Unset', value: 'none' }]
            payload.value = value || payload.fields[0].value
            payload.display_name = payload.fields[0].display_name || value
        }
        dispatch({
            type: ACTIONS.ADD_FILEX_COLUMN,
            payload: payload,
        })
        dispatch(queryFilexColumn(null, isLast, cb))
    }
}
/**
    EX store columns obj:
    [
            {
                type: 'filter', // || 'volume' || 'directory' 
                fields: [
                    { display_name: 'Missions', value: 'mission' },
                    { display_name: 'Spacecraft', value: 'spacecraft' },
                    { display_name: 'Targets', value: 'target' },
                    { display_name: 'Instruments', value: 'instrument' },
                ],
                value: 'mission',
                sort: 'az', // || 'za' || 'size-asc' || 'size-desc' || 'date-asc' || 'date-desc'
                results: [],
                active: null,
            },
            {
                type: 'directory', // || 'filter'
                sort: 'az', // || 'za' || 'size-asc' || 'size-desc' || 'date-asc' || 'date-desc'
                results: [],
                active: null,
            },
    ]
 */

/**
 * Removes a column(s) from the file explorer
 *
 * @param {number} columnId - columnId to remove along with all columns after it
 * @return {Object} redux action
 */
export const removeFilexColumn = (columnId) => {
    return {
        type: ACTIONS.REMOVE_FILEX_COLUMN,
        payload: {
            columnId: columnId,
        },
    }
}

/**
 * Updates a column in the file explorer
 *
 * @param {number} columnId - columnId to update
 * @param {Object} options - object of keys with values to update to
 * @return {Object} redux action
 */
let usedURLState = false
export const updateFilexColumn = (columnId, options, stopPropagate, forcePropagate, forceUrl) => {
    return (dispatch, getState) => {
        const state = getState()

        if (options.removePreview) {
            columnId = state.get('columns').length - 1
            options.active = null
            dispatch(setFilexPreview({}))
        }

        const oldColumn = state.getIn(['columns', columnId])

        let isFinalFilter = false
        if (oldColumn.type === 'filter') {
            isFinalFilter = true
            const nextColumn = state.getIn(['columns', columnId + 1])
            if (nextColumn && nextColumn.type != 'filter') isFinalFilter = true
        }

        dispatch({
            type: ACTIONS.UPDATE_FILEX_COLUMN,
            payload: {
                columnId: columnId,
                options: options,
            },
        })

        // Updated dropdown value
        if (
            oldColumn.type === 'filter' &&
            options.value != null &&
            oldColumn.value != options.value
        ) {
            dispatch(queryFilexColumn(columnId))
        }

        if (options.search) {
            if (options.search.withChildren) {
            } else {
                dispatch(queryFilexColumn(columnId))
            }
        }

        // Updated active
        if (
            (options.active &&
                ((options.active && typeof oldColumn.active === 'string') ||
                    oldColumn.active == null ||
                    oldColumn.active.key != options.active.key ||
                    oldColumn.active.uniqueKey != options.active.uniqueKey ||
                    oldColumn.active.type != options.active.type)) ||
            forcePropagate
        ) {
            // Clear all following columns
            if (stopPropagate !== true) dispatch(removeFilexColumn(columnId + 1))
            dispatch(setFilexPreview(options.active))
            if (options.active.fs_type !== 'file') {
                // We're navigating!
                // Then add a next one
                if (stopPropagate !== true || forcePropagate) {
                    const url = forceUrl || new Url(window.location, true)
                    const mission = url.query.mission || splitUri(url.query.uri).mission
                    const instrument = url.query.instrument
                    const uriPrefix = splitUri(url.query.uri, 'spacecraft')
                    let volume = url.query.bundle || splitUri(url.query.uri).bundle
                    const pdsStandard = url.query.pds

                    // Instrument filter column disabled - TS-194
                    // if (columnId === 0) {
                    //     dispatch(
                    //         addFilexColumn(
                    //             'filter',
                    //             'az',
                    //             [
                    //                 {
                    //                     display_name: 'Instruments',
                    //                     value: ES_PATHS.archive.instrument.join('.'),
                    //                 },
                    //             ],
                    //             ES_PATHS.archive.instrument.join('.')
                    //         )
                    //     )

                    //     // Set the value if one came from the url
                    //     if (!usedURLState) {
                    //         const nextInstActive =
                    //             instrument != null ? { active: { key: instrument } } : null
                    //         if (nextInstActive) dispatch(updateFilexColumn(1, nextInstActive, true))
                    //     }
                    // }
                    dispatch(addFilexColumn(isFinalFilter ? 'volume' : null))

                    // URL state stuff
                    if (!usedURLState && isFinalFilter) {
                        usedURLState = true
                        // Set the value if one came from the url
                        const nextVolActive =
                            volume != null
                                ? {
                                      active: {
                                          key: volume,
                                          type:
                                              pdsStandard === 'hybrid'
                                                  ? 'hybrid'
                                                  : pdsStandard === '3'
                                                  ? 'volume'
                                                  : 'bundle',
                                          uniqueKey: `${
                                              pdsStandard === 'hybrid'
                                                  ? 'hybrid'
                                                  : pdsStandard === '3'
                                                  ? 'volume'
                                                  : 'bundle'
                                          }-${volume}`,
                                      },
                                  }
                                : null
                        if (nextVolActive) dispatch(updateFilexColumn(1, nextVolActive))

                        let rawPath = url.query.uri || ''
                        const splittedUri = splitUri(rawPath)
                        if (
                            splittedUri &&
                            splittedUri.relativeUrl &&
                            splittedUri.relativeUrl.length > 0
                        )
                            rawPath = splittedUri.relativeUrl

                        let path = rawPath
                        if (volume && volume.length > 0 && path.length > 0) {
                            if (path[0] === '/') path = path.substring(1)
                            const splitPath = path.split('/')
                            const rawPathSplit = path.split('/')
                            const rawPathFinal = rawPathSplit[rawPathSplit - 1]
                            splitPath.shift()
                            // Previous columns needs to query before adding new ones
                            function add(pathId) {
                                const key = splitPath[pathId]
                                const isFinalFile = key.includes('.') && key[key.length - 1] === '-'
                                const isFinalItem = pathId + 1 === splitPath.length
                                let lastMatch = rawPath.lastIndexOf(
                                    `/${key}${isFinalFile ? '' : '/'}`
                                )
                                if (lastMatch == -1) lastMatch = rawPath.lastIndexOf(`/${key}`)
                                const uri =
                                    uriPrefix + rawPath.substring(0, lastMatch + key.length + 1)
                                // || rawPathFinal === key

                                dispatch(
                                    updateFilexColumn(
                                        pathId + 2,
                                        {
                                            active: {
                                                key: isFinalFile ? key.slice(0, -1) : key,
                                                uri: isFinalFile ? uri.slice(0, -1) : uri,
                                                fs_type: isFinalFile ? 'file' : 'directory',
                                                _needsData: isFinalItem,
                                            },
                                        },
                                        isFinalFile
                                    )
                                )
                                if (pathId + 1 < splitPath.length) add(pathId + 1)
                            }
                            add(0)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Queries a column for results in the file explorer
 *
 * @param {number} [columnId=last] - columnId to query
 * @param {function} [cb] - callback
 * @return {Object} redux action
 */
export const queryFilexColumn = (columnId, isLast, cb) => {
    return (dispatch, getState) => {
        const state = getState()

        const columns = state.getIn(['columns'])

        if (columns.length == 0) return

        if (columnId == null) columnId = columns.length - 1

        const column = columns[columnId]
        if (column.error) {
            dispatch({
                type: ACTIONS.UPDATE_FILEX_COLUMN,
                payload: { columnId, options: { error: false } },
            })
        }
        const hasHybridAncestor = columns
            .slice(0, columnId)
            .some((col) => col.type === 'volume' && col.active?.type === 'hybrid')
        const isHybridDirectory = column.type === 'directory' && hasHybridAncestor

        const pageSize = column.pageSize || FILEX_PAGE_SIZE

        let from = 0
        if (column.results) {
            from = column.results.length
        }

        // Make query
        const query = {
            bool: {
                must: [],
            },
        }

        let uriPrefix = ''
        const lastFilexFilterDoc = state.getIn(['lastFilexFilterDoc'])
        const url = new Url(window.location, true)
        if (lastFilexFilterDoc?.uri || url.query.uri)
            uriPrefix = splitUri(lastFilexFilterDoc?.uri || url.query.uri, 'spacecraft')

        // Previous columns only
        for (let i = 0; i < columnId; i++) {
            const col = columns[i]
            if (col.active) {
                switch (col.type) {
                    case 'filter':
                        query.bool.must.push({
                            match: {
                                [col.value]: col.active.key,
                            },
                        })
                        break
                    case 'volume':
                        if (i == columnId - 1) {
                            query.bool.must.push({
                                query_string: {
                                    query: `*\\:\\/${col.active.key}`,
                                    default_field: ES_PATHS.archive.parent_uri.join('.'),
                                },
                            })
                        }

                        // Add pds_standard filter to distinguish between bundles (pds4) and volumes (pds3)
                        // Default to 'pds3' for backward compatibility if no type is specified
                        if (col.active.type !== 'hybrid') {
                            const pdsStandard =
                                col.active.type === 'volume' ? 'pds3' : 'pds4'
                            query.bool.must.push({
                                match: {
                                    [ES_PATHS.archive.pds_standard.join('.')]: pdsStandard,
                                },
                            })
                        }

                        /*
                            query.bool.must.push({
                                match: {
                                    [ES_PATHS.archive.parent_uri.join(
                                        '.'
                                    )]: `${uriPrefix}/${col.active.key}`,
                                },
                            })
                            */
                        break
                    case 'directory':
                        if (i == columnId - 1) {
                            query.bool.must.push({
                                query_string: {
                                    query: `*\\:${splitUri(col.active.uri).relativeUrl.replace(
                                        /\//g,
                                        '\\/'
                                    )}`,
                                    default_field: ES_PATHS.archive.parent_uri.join('.'),
                                },
                            })
                            /*                            
                                query.bool.must.push({
                                    regexp: {
                                        uri: `*\\:${splitUri(col.active.uri).relativeUrl.replace(
                                            /\//g,
                                            '\\/'
                                        )}`,
                                    },
                                })
                                */
                        }
                        break
                    default:
                        break
                }
            }
        }

        if (column.type === 'volume')
            query.bool.must.push({
                match: {
                    'archive.fs_type': 'directory',
                },
            })

        // Filter out deprecated items at ES query level
        const showDeprecated = state.getIn(['showDeprecated'], false)
        if (column.type === 'volume' && !showDeprecated) {
            query.bool.must_not = query.bool.must_not || []
            query.bool.must_not.push({
                wildcard: {
                    [ES_PATHS.archive.volume_id.join('.')]: '*deprecated*',
                },
            })
            query.bool.must_not.push({
                wildcard: {
                    [ES_PATHS.archive.bundle_id.join('.')]: '*deprecated*',
                },
            })
        }

        // Make aggs

        const aggs = {}

        // Previous columns including self (directories don't agg)
        if (column.type != 'directory')
            for (let i = 0; i <= columnId; i++) {
                const col = columns[i]
                switch (col.type) {
                    case 'filter':
                        aggs[i] = {
                            terms: {
                                field: col.value,
                                size: 1000,
                            },
                        }
                        break
                    case 'volume':
                        aggs[i] = {
                            terms: {
                                field: ES_PATHS.archive.volume_id.join('.'),
                                size: 10000,
                            },
                        }
                        aggs[`${i}_a`] = {
                            terms: {
                                field: ES_PATHS.archive.bundle_id.join('.'),
                                size: 10000,
                            },
                        }
                        break
                    case 'directory':
                        break
                    default:
                        break
                }
            }

        const dsl = {
            query,
            from: from,
            size: column.type === 'directory' ? pageSize : 1,
            sort: [
                {
                    [ES_PATHS.archive.name.join('.')]: 'asc',
                    [ES_PATHS.release_id.join('.')]: 'desc',
                },
            ],
            collapse: isHybridDirectory
                ? {
                      field: 'archive.name',
                      inner_hits: {
                          name: 'copies',
                          size: 2,
                          sort: [{ [ES_PATHS.release_id.join('.')]: 'desc' }],
                          _source: [
                              'uri',
                              'archive',
                              'pds4_label.lidvid',
                              'pds4_label.pds:Identification_Area/pds:version_id',
                          ],
                          collapse: { field: 'archive.pds_standard' },
                      },
                  }
                : {
                      field: 'uri',
                  },
            track_total_hits: true,
            aggs: isHybridDirectory
                ? {
                      ...aggs,
                      names: {
                          cardinality: {
                              field: 'archive.name',
                              precision_threshold: 40000,
                          },
                      },
                  }
                : aggs,
        }

        const filter_path = `filter_path=${[
            'hits.hits._source.archive',
            'hits.hits._source.uri',
            'hits.hits._source.pds4_label.pds:Identification_Area/pds:version_id',
            'hits.hits._source.pds4_label.lidvid',
            ...(isHybridDirectory ? ['hits.hits.inner_hits.copies.hits.hits._source'] : []),
            'hits.total,aggregations',
        ].join(',')}`

        axios
            .post(`${domain}${endpoints.archive}?${filter_path}`, dsl, {
                ...getHeader(),
                validateStatus: (status) => status >= 200 && status < 300,
            })
            .then((response) => {
                let results = []
                if (column.type === 'directory') {
                    results = getIn(response, ['data', 'hits', 'hits'], [])
                    if (isHybridDirectory) {
                        results = normalizeHybridHits(results)
                    }
                } else {
                    results = getIn(response, ['data', 'aggregations', columnId], [])
                    const secondAgg = getIn(
                        response,
                        ['data', 'aggregations', `${columnId}_a`],
                        false
                    )
                    results.sampleEntry = getIn(response, ['data', 'hits', 'hits', '0'], {})

                    const volumeBuckets = (results.buckets || []).map((bucket) => ({
                        ...bucket,
                        type: 'volume',
                    }))
                    const bundleBuckets =
                        secondAgg != false && secondAgg.buckets
                            ? secondAgg.buckets.map((bucket) => ({
                                  ...bucket,
                                  type: 'bundle',
                              }))
                            : []
                    results.buckets = mergeHybridBuckets(volumeBuckets, bundleBuckets)
                }
                if (column.type === 'filter') {
                    let lastDoc = getIn(response, ['data', 'hits', 'hits', 0, '_source'], null)
                    if (lastDoc != null)
                        dispatch({
                            type: ACTIONS.SET_LAST_FILEX_FILTER_DOC,
                            payload: lastDoc,
                        })
                }

                // If active is preset, reset it with it's true value
                if (
                    column.type === 'directory' &&
                    typeof column.active === 'string' &&
                    from === 0
                ) {
                    let foundActive = false
                    for (let i = 0; i < results.length; i++) {
                        const r = results[i]
                        if (getIn(r, '_source.archive.name') === column.active) {
                            const newActive = {
                                ...r._source,
                                key: column.active,
                            }
                            dispatch(
                                updateFilexColumn(
                                    columnId,
                                    {
                                        active: newActive,
                                    },
                                    !isLast
                                )
                            )
                            foundActive = true
                            if (typeof cb === 'function') cb()
                            break
                        }
                    }
                    if (!foundActive)
                        dispatch(updateFilexColumn(columnId, { active: null }, !isLast))
                }

                if (from === 0) {
                    dispatch({
                        type: ACTIONS.SET_FILEX_COLUMN_RESULTS,
                        payload: {
                            columnId: columnId,
                            results: results || [],
                            total: isHybridDirectory
                                ? getIn(response, ['data', 'aggregations', 'names', 'value'], 0)
                                : getIn(response, ['data', 'hits', 'total', 'value'], 0),
                        },
                    })
                } else {
                    // if we're page scrolling for more results
                    dispatch({
                        type: ACTIONS.SET_FILEX_COLUMN_RESULTS,
                        payload: {
                            columnId: columnId,
                            results: column.results.concat(results),
                            total: column.total,
                        },
                    })
                }

                if (columnId === 0) {
                    //Select first mission
                    const url = new Url(window.location, true)
                    const mission = url.query.mission || splitUri(url.query.uri).mission
                    const nextMissionActive = mission != null ? { active: { key: mission } } : null
                    if (nextMissionActive)
                        dispatch(updateFilexColumn(0, nextMissionActive, null, null, url))
                }
            })
            .catch((err) => {
                console.error('DSL Error')
                console.dir(err)
                if (getState().getIn(['columns', columnId]) != null) {
                    dispatch({
                        type: ACTIONS.UPDATE_FILEX_COLUMN,
                        payload: { columnId, options: { error: true } },
                    })
                }
            })
    }
}

/**
 * Archive Explorer deep link for an atlas uri, or null if it has no mission.
 * Files get the trailing "-" the deep link uses to mark the final file.
 *
 * @param {string} uri
 * @returns {string|null}
 */
export const getArchiveExplorerPath = (uri, pdsOverride) => {
    const { pds_format, mission, spacecraft, relativeUrl, bundle } = splitUri(uri)
    if (!mission) return null
    const pds = pdsOverride || (pds_format === 'pds3' ? '3' : '4')
    const path = (relativeUrl || '').replace(/\/+$/, '')
    if (spacecraft === '*' || path.split('/').length <= 2)
        return `${HASH_PATHS.fileExplorer}?mission=${mission}${
            bundle ? `&bundle=${bundle}` : ''
        }&pds=${pds}`
    const isFile = path.split('/').pop().indexOf('.') > -1
    return `${HASH_PATHS.fileExplorer}?uri=${splitUri(uri, 'spacecraft')}${path}${
        isFile ? '-' : ''
    }&pds=${pds}`
}

/**
 * Clears the Archive Explorer and navigates to it, drilled down to `uri`
 *
 * @param {string} uri
 * @param {function} navigate - react-router navigate
 */
export const resetArchiveExplorer = () => (dispatch) => {
    usedURLState = false
    dispatch(removeFilexColumn(0))
    dispatch(setFilexPreview({}))
    dispatch({ type: ACTIONS.SET_LAST_FILEX_FILTER_DOC, payload: null })
}

export const openInArchiveExplorer = (uri, navigate, pdsOverride) => {
    return (dispatch) => {
        const path = getArchiveExplorerPath(uri, pdsOverride)
        if (path == null) return
        dispatch(resetArchiveExplorer())
        navigate(path)
    }
}

/**
 * Go to any uri in FileX without reloading the page
 * Must be same mission and volume/bundle
 *
 * @param {*} uri
 * @returns
 */
export const goToFilexURI = (uri) => {
    return (dispatch, getState) => {
        const state = getState()

        const columns = state.getIn(['columns'])

        // If it's a file, add a -
        if (uri.split('/').pop().indexOf('.') > -1) uri += '-'

        // Find how accurate the existing columns are
        let deleteColsAfter = false
        let goodUri = null
        columns.forEach((col, idx) => {
            if (deleteColsAfter) {
                dispatch(removeFilexColumn(idx))
                return
            }
            if (col.type === 'directory') {
                if (col.active == null || (col.active.uri && uri.indexOf(col.active.uri) === 0)) {
                    //then it's good
                    goodUri = col.active.uri
                } else {
                    // Remove it and all folowing cols
                    deleteColsAfter = true
                }
            }
        })

        let rawGoodPath = goodUri || ''
        const splittedGoodUri = splitUri(rawGoodPath || '')
        if (
            splittedGoodUri &&
            splittedGoodUri.relativeUrl &&
            splittedGoodUri.relativeUrl.length > 0
        )
            rawGoodPath = splittedGoodUri.relativeUrl
        const splitGoodPath = rawGoodPath.split('/')
        splitGoodPath.shift()
        splitGoodPath.shift()

        let rawPath = uri || ''
        const splittedUri = splitUri(rawPath)
        if (splittedUri && splittedUri.relativeUrl && splittedUri.relativeUrl.length > 0)
            rawPath = splittedUri.relativeUrl
        let path = rawPath
        const uriPrefix = splitUri(uri, 'spacecraft')
        const splitPath = path.split('/')
        splitPath.shift()
        splitPath.shift()

        // Previous columns needs to query before adding new ones
        function add(pathId) {
            const key = splitPath[pathId]
            const uri = uriPrefix + rawPath.substring(0, rawPath.lastIndexOf(key) + key.length)
            const isFinalFile = key.includes('.') && key[key.length - 1] === '-'
            const isFinalItem = pathId + 1 === splitPath.length
            // || rawPathFinal === key

            dispatch(
                updateFilexColumn(
                    pathId + 2,
                    {
                        active: {
                            key: isFinalFile ? key.slice(0, -1) : key,
                            uri: isFinalFile ? uri.slice(0, -1) : uri,
                            fs_type: isFinalFile ? 'file' : 'directory',
                            _needsData: isFinalItem,
                        },
                    },
                    isFinalFile
                )
            )
            if (pathId + 1 < splitPath.length) add(pathId + 1)
        }
        add(splitGoodPath.length - 1)
    }
}

/**
 * Searches Atlas URIs by regex, starting at a zero-based page.
 */
export const queryAtlasRegex = (regex, page, options = {}) => {
    return async () => {
        // Make query
        const query = {
            bool: {
                must: [
                    {
                        regexp: {
                            uri: {
                                value: regex,
                                case_insensitive: !options.caseSensitive,
                            },
                        },
                    },
                ],
            },
        }

        // If not including directories, only show files
        if (options.includeDirectories !== true)
            query.bool.must.push({
                match: {
                    'archive.fs_type': 'file',
                },
            })

        const dsl = {
            query,
            from: page * REGEX_PAGE_SIZE,
            size: REGEX_PAGE_SIZE,
            sort: [{ ['uri']: 'asc', ['release_id']: 'desc' }],
            collapse: {
                field: 'uri',
            },
            track_total_hits: true,
        }

        const filter_path = `filter_path=${[
            'hits.hits._source.archive',
            'hits.hits._source.uri',
            'hits.hits._source.release_id_num',
            `hits.hits._source.${ES_PATHS.related.join('.')}`,
            'hits.total',
            'timed_out',
            '_shards.failed',
        ].join(',')}`

        const response = await axios.post(`${domain}${endpoints.search}?${filter_path}`, dsl, {
            ...getHeader(),
            signal: options.signal,
            timeout: 30000,
        })
        const { status, data } = response
        const timedOut = status === 504 || status === 408 || data?.timed_out === true
        const total = data?.hits?.total?.value
        const hits = data?.hits?.hits ?? []
        if (status < 200 || status >= 300 || timedOut || data?.error ||
            data?._shards?.failed > 0 || !Number.isFinite(total) || !Array.isArray(hits)) {
            throw Object.assign(new Error('Atlas URI search failed'), { timedOut })
        }
        return { hits, total, query }
    }
}

/**
 * Sets the preview item for the file explorer
 *
 * @param {Object} previewItem - Same as columns[i].active
 * @return {Object} redux action
 */
export const setFilexPreview = (previewItem) => {
    return {
        type: ACTIONS.SET_FILEX_PREVIEW,
        payload: {
            previewItem,
        },
    }
}

export const setShowDeprecated = (showDeprecated) => {
    return {
        type: ACTIONS.SET_SHOW_DEPRECATED,
        payload: { showDeprecated },
    }
}

// ================= CART RELATED =================
/**
 * Adds to the cart
 *
 * @param {type} - 'image' | 'query'
 * @param {item} - image uuid | a query's dsl
 * @return {Object} redux action
 */
export const addToCart = (type, item) => {
    return (dispatch, getState) => {
        if (type === 'query' && item === 'lastQuery') {
            const state = getState()
            const lastQuery = state.getIn(['lastQuery'])
            if (lastQuery) {
                const query = lastQuery.toJS().query
                const atlasMapping = state.getIn(['mappings', 'atlas'])
                const related = getIn(atlasMapping, ES_PATHS.groups_related)
                const aggs = {}
                const ALLOWED_RELATED = ['browse', 'label', 'src']
                Object.keys(related).forEach((r) => {
                    if (!ALLOWED_RELATED.includes(r)) return
                    aggs[r] = { sum: { field: `${ES_PATHS.related.join('.')}.${r}.size` } }

                    aggs[`${r}_count`] = {
                        filter: {
                            exists: {
                                field: `${ES_PATHS.related.join('.')}.${r}.uri`,
                            },
                        },
                    }
                })

                const dsl = {
                    query,
                    from: 0,
                    size: 0,
                    aggs,
                    track_total_hits: true,
                }

                axios
                    .post(`${domain}${endpoints.search}`, dsl, getHeader())
                    .then((response) => {
                        const total = response.data.hits.total.value
                        const aggs = response.data.aggregations
                        const mergedAggs = {}
                        // Populate
                        Object.keys(aggs).forEach((a) => {
                            if (a.endsWith('_count')) {
                            } else {
                                mergedAggs[a] = aggs[a]
                            }
                        })
                        // Then merge
                        Object.keys(aggs).forEach((a) => {
                            if (a.endsWith('_count')) {
                                const mainA = a.replace('_count', '')
                                mergedAggs[mainA].count = aggs[a].doc_count
                            }
                        })

                        // If src unset or 0 total, force to query total
                        if (mergedAggs.src == null) {
                            mergedAggs.src = { value: 0, count: total }
                        }
                        if (mergedAggs.src.count == 0) mergedAggs.src.count = total

                        dispatch({
                            type: ACTIONS.ADD_TO_CART,
                            payload: {
                                type: type,
                                item: item,
                                aggs: mergedAggs,
                                total: total,
                            },
                        })
                    })
                    .catch((err) => {
                        console.error('addToCart - DSL Error while getting query size metrics.')
                        console.dir(err)
                        dispatch({
                            type: ACTIONS.ADD_TO_CART,
                            payload: {
                                type: type,
                                item: item,
                            },
                        })
                    })
            }
        } else if (type === 'directory') {
            const dsl = {
                query: {
                    bool: {
                        must: [
                            {
                                query_string: {
                                    query: `${item.uri
                                        .replace(/:/g, '\\:')
                                        .replace(/\//g, '\\/')}*`,
                                    default_field: 'uri',
                                },
                            },
                            {
                                match: {
                                    'archive.fs_type': 'file',
                                },
                            },
                        ],
                    },
                },
                from: 0,
                size: 0,
                aggs: { count: { sum: { field: 'archive.size' } } },
                sort: [{ [ES_PATHS.release_id.join('.')]: 'desc' }],
                collapse: {
                    field: 'uri',
                },
                track_total_hits: true,
            }

            item.query = dsl.query
            item.related = { src: { uri: item.uri } }

            return axios
                .post(`${domain}${endpoints.search}`, dsl, getHeader())
                .then((response) => {
                    item.total = response.data.hits.total.value
                    const aggs = response.data.aggregations
                    item.related.src.value = aggs.count?.value
                    item.related.src.count = item.total
                    dispatch({
                        type: ACTIONS.ADD_TO_CART,
                        payload: {
                            type,
                            item,
                            aggs,
                        },
                    })
                })
                .catch((err) => {
                    console.error('addToCart - DSL Error while getting directory size metrics.')
                    console.dir(err)
                    dispatch({
                        type: ACTIONS.ADD_TO_CART,
                        payload: {
                            type: type,
                            item: item,
                        },
                    })
                })
        } else if (type === 'regex') {
            const state = getState()
            if (item?.query) {
                const { query } = item
                const atlasMapping = state.getIn(['mappings', 'atlas'])
                const related = getIn(atlasMapping, ES_PATHS.groups_related)
                const aggs = {}
                const ALLOWED_RELATED = ['browse', 'label', 'src']
                Object.keys(related || {}).forEach((r) => {
                    if (!ALLOWED_RELATED.includes(r)) return
                    aggs[r] = { sum: { field: `${ES_PATHS.related.join('.')}.${r}.size` } }

                    aggs[`${r}_count`] = {
                        filter: {
                            exists: {
                                field: `${ES_PATHS.related.join('.')}.${r}.uri`,
                            },
                        },
                    }
                })

                const dsl = {
                    query,
                    from: 0,
                    size: 0,
                    aggs,
                    track_total_hits: true,
                }

                return axios
                    .post(`${domain}${endpoints.search}`, dsl, getHeader())
                    .then((response) => {
                        const total = response.data.hits.total.value
                        const aggs = response.data.aggregations || {}
                        const mergedAggs = {}
                        // Populate
                        Object.keys(aggs).forEach((a) => {
                            if (a.endsWith('_count')) {
                            } else {
                                mergedAggs[a] = aggs[a]
                            }
                        })
                        // Then merge
                        Object.keys(aggs).forEach((a) => {
                            if (a.endsWith('_count')) {
                                const mainA = a.replace('_count', '')
                                mergedAggs[mainA].count = aggs[a].doc_count
                            }
                        })

                        // If src unset or 0 total, force to query total
                        if (mergedAggs.src == null) {
                            mergedAggs.src = { value: 0, count: total }
                        }
                        if (mergedAggs.src.count == 0) mergedAggs.src.count = total

                        dispatch({
                            type: ACTIONS.ADD_TO_CART,
                            payload: {
                                type: type,
                                item: { ...item, total, related: mergedAggs },
                            },
                        })
                    })
                    .catch((err) => {
                        console.error('addToCart - DSL Error while getting query size metrics.')
                        console.dir(err)
                        dispatch({
                            type: ACTIONS.ADD_TO_CART,
                            payload: {
                                type: type,
                                item: { ...item, related: { src: { value: 0, count: item.total } } },
                            },
                        })
                    })
            }
        } else {
            // image | file
            // If, for whatever reason, there's no related source defined, use existing one
            if (type === 'image' && item.uri && item.related && item.related.src == null) {
                item.related.src = { uri: item.uri }
            }
            if (type === 'file' && item.uri && item.related == null) {
                item.related = { src: { uri: item.uri, value: item.size } }
            }

            dispatch({
                type: ACTIONS.ADD_TO_CART,
                payload: {
                    type: type,
                    item: item,
                },
            })
        }
    }
}

/**
 * Check item in cart
 *
 * @param {index} - cart item index, array of indices, or 'all'
 * @param {on} - default toggles | true | false
 * @return {Object} redux action
 */
export const checkItemInCart = (index, on) => {
    return (dispatch, getState) => {
        let payload = {
            index: index,
            on,
        }
        dispatch({
            type: ACTIONS.CHECK_ITEM_IN_CART,
            payload: payload,
        })
    }
}

export const restoreCart = (items, replace, selectOnly = false) => ({
    type: ACTIONS.RESTORE_CART,
    payload: { items, replace, selectOnly },
})

export const undoCartRestore = (snapshot) => ({
    type: ACTIONS.RESTORE_CART,
    payload: { snapshot },
})

export const retryFolderEstimate = (index, uri) => async (dispatch) => {
    try {
        const query = folderDownloadQuery(uri)
        if (!query) {throw new Error('Missing folder query')}
        const response = await axios.post(`${domain}${endpoints.search}`, {
            query,
            size: 0,
            track_total_hits: true,
            aggs: { count: { sum: { field: 'archive.size' } } },
        }, { ...getHeader(), validateStatus: (status) => status >= 200 && status < 300 })
        const count = response.data?.hits?.total?.value
        const size = response.data?.aggregations?.count?.value
        if (!Number.isFinite(count) || !Number.isFinite(size) || count < 0 || size < 0) {throw new Error('Missing folder estimate')}
        dispatch({ type: ACTIONS.UPDATE_FOLDER_ESTIMATE, payload: { index, uri, count, size } })
    } catch {
        dispatch(setSnackBarText('Could not estimate the folder. Please try again.', 'error'))
    }
}

/**
 * Remove from the cart
 *
 * @param {index} - i | 'all'
 * @return {Object} redux action
 */
export const removeFromCart = (index) => {
    return (dispatch, getState) => {
        let payload = {
            index: index,
        }
        dispatch({
            type: ACTIONS.REMOVE_FROM_CART,
            payload: payload,
        })
    }
}

// GENERIC ====

/**
 * Sets the informational snackbar's text
 *
 * @param {text} - string | false
 * @return {Object} redux action
 */
export const setSnackBarText = (text, severity) => {
    return (dispatch, getState) => {
        let payload = {
            text,
            severity,
        }
        dispatch({
            type: ACTIONS.SET_SNACKBAR_TEXT,
            payload: payload,
        })
    }
}

/**
 * Sets generic data holding
 *
 * @param {string} name - name/tag for the data
 * @param {Object} data - anything
 * @return {Object} redux action
 */
export const setData = (name, data) => {
    return {
        type: ACTIONS.SET_DATA,
        payload: {
            name,
            data,
        },
    }
}

/**
 * A wrapper for utils.js' copyToClipboard
 * Pulls data from various parts of store
 * And triggers the snackbar
 *
 * @param {type} - 'DSL' | 'Python' | 'CURL' | 'Fetch'
 * @return {null}
 */
export const copyToClipboardAction = (type) => {
    return (dispatch, getState) => {
        const formattedLastDSL = JSON.parse(JSON.stringify(lastDSL))
        if (formattedLastDSL.aggs) delete formattedLastDSL.aggs
        if (formattedLastDSL.track_total_hits != null) delete formattedLastDSL.track_total_hits

        switch (type.toLowerCase()) {
            case 'python':
                copyToClipboard(
                    [
                        `# Queries the Atlas PDS search API with the current Atlas search and prints the JSON response.`,
                        `# Requires Python 3 and the requests package: pip install requests`,
                        `# Run: save as atlas_search.py, then: python atlas_search.py`,
                        `import json`,
                        `import requests`,
                        `query = json.loads(r"""${JSON.stringify(formattedLastDSL, null, 2)}""")`,
                        `r = requests.post("${domain}${endpoints.search}", json=query)`,
                        `print(r.text)`,
                    ].join('\n')
                )
                dispatch(setSnackBarText('Copied Python Command to Clipboard!', 'success'))
                break
            case 'dsl':
                copyToClipboard(JSON.stringify(formattedLastDSL, null, 2))
                dispatch(setSnackBarText('Copied Query to Clipboard!', 'success'))
                break
            case 'curl':
                copyToClipboard(
                    [
                        `# Queries the Atlas PDS search API with the current Atlas search and prints the JSON response.`,
                        `# Requires only curl. Run: paste into a POSIX shell (bash, zsh, Git Bash).`,
                        `curl -XPOST "${domain}${endpoints.search}" -d '${JSON.stringify(
                            formattedLastDSL
                        ).replace(/'/g, "'\\''")}'`,
                    ].join('\n')
                )
                dispatch(setSnackBarText('Copied CURL Command to Clipboard!', 'success'))
                break
            case 'fetch':
                copyToClipboard(
                    [
                        `// Queries the Atlas PDS search API with the current Atlas search and logs the JSON response.`,
                        `// Requires Node.js 18+ (built-in fetch); no packages to install.`,
                        `// Run: save as atlas_search.mjs, then: node atlas_search.mjs`,
                        `fetch('${domain}${endpoints.search}', {`,
                        `method: "POST",`,
                        `body: JSON.stringify(${JSON.stringify(formattedLastDSL, null, 2)})`,
                        `})`,
                        `.then((res) => res.json())`,
                        `.then((json) => console.log(json))`,
                        `.catch((err) => console.log(err))`,
                    ].join('\n')
                )
                dispatch(setSnackBarText('Copied Node Fetch Command to Clipboard!', 'success'))
                break
            default:
                break
        }
    }
}
