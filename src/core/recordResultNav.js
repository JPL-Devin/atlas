import { ES_PATHS } from './constants.js'
import { getIn } from './utils.js'

export const RECORD_SOURCES = {
    SEARCH: 'search',
    ARCHIVE_EXPLORER: 'archive-explorer',
    CART: 'cart',
    DIRECT: 'direct',
}

export const resolveRecordSource = ({ locationState, searchParams, historyIdx = 0 }) => {
    const stateSource = locationState?.recordSource
    if (stateSource === RECORD_SOURCES.SEARCH) {
        return RECORD_SOURCES.SEARCH
    }
    if (stateSource === RECORD_SOURCES.ARCHIVE_EXPLORER && historyIdx > 0) {
        return RECORD_SOURCES.ARCHIVE_EXPLORER
    }
    if (stateSource === RECORD_SOURCES.CART && historyIdx > 0) {
        return RECORD_SOURCES.CART
    }
    if (searchParams?.get?.('back') === 'page' && historyIdx > 0) {
        return RECORD_SOURCES.ARCHIVE_EXPLORER
    }
    return RECORD_SOURCES.DIRECT
}

export const getBackLinkConfig = (source) => {
    switch (source) {
        case RECORD_SOURCES.SEARCH:
            return {
                label: 'Back to results',
                ariaLabel: 'back to results',
                target: 'search',
            }
        case RECORD_SOURCES.ARCHIVE_EXPLORER:
            return {
                label: 'Back to Archive Explorer',
                ariaLabel: 'back to archive explorer',
                target: 'history',
            }
        case RECORD_SOURCES.CART:
            return {
                label: 'Back to Cart',
                ariaLabel: 'back to cart',
                target: 'history',
            }
        default:
            return null
    }
}

export const getResultHitUri = (hit) => {
    const source = hit?._source
    if (!source) {
        return null
    }
    return getIn(source, ES_PATHS.source, null) || getIn(source, ES_PATHS.uri, null)
}

export const getResultHitTitle = (hit) => {
    const source = hit?._source
    if (!source) {
        return ''
    }
    return getIn(source, ES_PATHS.file_name, '') || getResultHitUri(hit) || ''
}

export const computeResultNavState = ({
    source,
    uri,
    results,
    paging,
    pendingDirection = null,
}) => {
    const backLink = getBackLinkConfig(source)
    const empty = {
        source,
        backLink,
        index: -1,
        globalIndex: -1,
        total: 0,
        prev: null,
        next: null,
        canPrev: false,
        canNext: false,
        needsPrevPage: false,
        needsNextPage: false,
        prevPage: null,
        nextPage: null,
        loadingPrev: false,
        loadingNext: false,
    }

    if (source !== RECORD_SOURCES.SEARCH || !uri || !Array.isArray(results) || results.length === 0) {
        return empty
    }

    const index = results.findIndex((hit) => getResultHitUri(hit) === uri)
    if (index === -1) {
        return empty
    }

    const resultsPerPage = paging?.resultsPerPage || 100
    const activePages = Array.isArray(paging?.activePages) ? paging.activePages : []
    const firstActivePage = activePages.length > 0 ? activePages[0] : 0
    const lastActivePage = activePages.length > 0 ? activePages[activePages.length - 1] : 0

    const hit = results[index]
    const globalIndex =
        typeof hit?.result_key === 'number' ? hit.result_key : firstActivePage * resultsPerPage + index
    const total = typeof paging?.total === 'number' ? paging.total : results.length

    const prevHit = index > 0 ? results[index - 1] : null
    const nextHit = index < results.length - 1 ? results[index + 1] : null

    const needsPrevPage = prevHit == null && globalIndex > 0 && firstActivePage > 0
    const needsNextPage = nextHit == null && globalIndex < total - 1

    const prevPage = needsPrevPage ? firstActivePage - 1 : null
    const nextPage = needsNextPage
        ? activePages.length > 0
            ? lastActivePage + 1
            : Math.floor((globalIndex + 1) / resultsPerPage)
        : null

    const loadingPrev = pendingDirection === 'prev'
    const loadingNext = pendingDirection === 'next'

    const prev = prevHit
        ? {
              uri: getResultHitUri(prevHit),
              title: getResultHitTitle(prevHit),
              index: index - 1,
              globalIndex: globalIndex - 1,
          }
        : null
    const next = nextHit
        ? {
              uri: getResultHitUri(nextHit),
              title: getResultHitTitle(nextHit),
              index: index + 1,
              globalIndex: globalIndex + 1,
          }
        : null

    return {
        source,
        backLink,
        index,
        globalIndex,
        total,
        prev,
        next,
        canPrev: !loadingPrev && !loadingNext && (prev != null || needsPrevPage),
        canNext: !loadingPrev && !loadingNext && (next != null || needsNextPage),
        needsPrevPage,
        needsNextPage,
        prevPage,
        nextPage,
        loadingPrev,
        loadingNext,
    }
}

const IGNORED_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
const IGNORED_ROLES_SELECTOR =
    '[role="listbox"], [role="menu"], [role="dialog"], [role="combobox"], [role="slider"], [role="tab"], [role="tablist"], [role="tree"], [role="treeitem"]'

export const shouldIgnoreArrowKey = (event) => {
    if (!event || event.defaultPrevented) {
        return true
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return true
    }

    const target = event.target
    if (!target) {
        return false
    }
    if (IGNORED_TAGS.has(target.tagName)) {
        return true
    }
    if (target.isContentEditable) {
        return true
    }
    if (typeof target.closest === 'function' && target.closest(IGNORED_ROLES_SELECTOR)) {
        return true
    }
    return false
}
