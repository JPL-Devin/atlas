import { fromJS } from 'immutable'
import { localStorageCart } from '../../constants'
import { getAppConfig } from '../../appConfig'
import { readCart } from '../../cartStorage'

/* Globals */
/* These are general variables that DO NOT trigger component updates
    but help in their own ways. Often workarounds for performance.
 */
window.atlasGlobal = {
    imageRotation: 0,
}

let cartStorageRecovered = false
const storageCart = readCart(() => window.localStorage, localStorageCart, () => {cartStorageRecovered = true})
    .map((entry) => ({ ...entry, checked: entry.checked !== false }))

export const INITIAL = (() => {
    return fromJS({
        // ==================== SEARCH RELATED ====================
        // Which workspace panels are active
        workspace: {
            main: {
                filters: true,
                mobileFilters: false,
                resultsView: 'Grid',
                filtersSize: '360px',
                advancedFiltersSize: '520px',
                mapSize: '50%',
            },
        },
        // Which modal are on
        modals: {
            addFilter: false,
            filterHelp: false,
            information: false,
            removeFromCart: false,
            editColumns: false,
            advancedFilter: false,
            advancedFilterReturn: false,
            regex: false,
        },
        mappings: {
            atlas: false,
            all: false,
        },
        // Will switch search()'s query construction
        filterType: 'basic', // or 'advanced'
        // Which filters are initially active
        // will be an object when set
        initialActiveFilters: false,
        // Which filters are active
        activeFilters: {},
        // Which missions are active
        // empty == all
        activeMissions: [],
        // agg buckets for a geo grid heatmap on the map
        geoGrid: [],
        expandedFilter: '_text',
        facetsStatus: {},
        facetsErrors: {},
        // Whether the map panel is open
        mapVisible: false,
        // Full string in the Advanced Filters editor.
        advancedFilters: null,
        // Parsed advancedFilters query (or error if invalid)
        advancedFiltersExpression: {},
        // Currently loaded results
        // The ordering matches activeResultPages
        // This WILL NOT BE IMMUTABLE.JSed to avoid the hit of parsing it as it gets large
        results: [],
        resultKeysChecked: [],
        //
        resultsStatus: {
            status: 'searching', // successful none loading searching warning error
            message: {},
        },
        resultsPaging: {
            // Current result page user is looking at
            page: 0,
            // activePages:
            /*  Start -> Page [0]
                Scroll to bottom -> Page [0, 1]
                Set page to 10 -> Page [10]
                Scroll to top -> Page [9, 10]
                Scroll to bottom -> Page [9, 10, 11]
                Set page to 50 -> Page [50]
            */
            activePages: [],
            resultsPerPage: 100,
            total: null,
        },
        resultSorting: {
            field: getAppConfig().defaultSortField,
            direction: getAppConfig().defaultSortDirection,
            defaultField: getAppConfig().defaultSortField,
        },
        resultsTable: {
            columns: [
                'gather.pds_archive.file_name',
                'gather.time.start_time',
                'gather.common.mission',
                'gather.common.spacecraft',
                'gather.common.target',
                'gather.common.instrument',
                'gather.common.product_type',
            ],
            defaultColumns: [
                'gather.pds_archive.file_name',
                'gather.time.start_time',
                'gather.common.mission',
                'gather.common.spacecraft',
                'gather.common.target',
                'gather.common.instrument',
                'gather.common.product_type',
            ],
        },
        gridSize: 192,
        lastQuery: null,

        // ==================== RECORD RELATED ====================
        recordData: {},
        labelData: {},
        // Which record view tab are we on
        recordViewTab: 'overview',
        // Which filename segment the record page explains
        recordFilenamePart: { selected: null, showAll: false },
        // URI of the last record viewed from search results (highlighted on return)
        lastViewedRecordUri: null,

        // ================= FILE-EXPLORER RELATED =================
        columns: [],
        filexPreview: {},
        lastFilexFilterDoc: null,
        lastRegexQuery: null,
        showDeprecated: false,

        // ================= CART RELATED =================
        cart: storageCart,
        cartStorageRecovered,

        // ================= GENERAL =================
        // if text false, snackbar is hidden
        snackBarText: {
            text: false,
            severity: null,
        },
        data: {
            mlClassification: {},
        },
    })
})()
