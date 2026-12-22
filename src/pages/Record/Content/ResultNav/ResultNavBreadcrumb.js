import React from 'react'
import { useSelector } from 'react-redux'

import { makeStyles } from '@mui/styles'

import ButtonBase from '@mui/material/ButtonBase'
import CircularProgress from '@mui/material/CircularProgress'
import Tooltip from '@mui/material/Tooltip'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'

import { HASH_PATHS } from '../../../../core/constants'
import { getPublicUrl } from '../../../../core/runtimeConfig'
import { removeComments, getSortURLParams } from '../../../../core/utils'
import { PRESET_PARAM } from '../../../../config/filterPresets'
import {
    archiveExplorerUrl,
    isNewTabClick,
    openRecordInNewTab,
    openUrlInNewTab,
} from '../../../../components/ContextMenu/ContextMenu'
import { getSearchURL } from '../../../Search/Panels/FiltersPanel/subcomponents/FilterList/FilterList'
import { useRecordResultNav } from './ResultNavContext'

const useStyles = makeStyles((theme) => ({
    ResultNavBreadcrumb: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        height: '36px',
        padding: '0 10px',
        background: theme.palette.swatches.grey.grey100,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        fontSize: '12px',
        boxSizing: 'border-box',
    },
    side: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        flexShrink: 0,
    },
    navButton: {
        'display': 'inline-flex',
        'alignItems': 'center',
        'justifyContent': 'center',
        'gap': '2px',
        'height': '24px',
        'padding': '0 7px',
        'borderRadius': '3px',
        'background': theme.palette.swatches.grey.grey0,
        'border': `1px solid ${theme.palette.swatches.grey.grey300}`,
        'fontSize': '12px',
        'fontWeight': 500,
        'lineHeight': 1,
        'color': theme.palette.swatches.grey.grey800,
        'whiteSpace': 'nowrap',
        'transition': 'background 0.12s ease-out, border-color 0.12s ease-out, color 0.12s ease-out',
        '&:hover': {
            background: theme.palette.swatches.grey.grey150,
            borderColor: theme.palette.swatches.grey.grey400,
            color: theme.palette.swatches.grey.grey900,
        },
        '&.Mui-disabled': {
            background: theme.palette.swatches.grey.grey100,
            borderColor: theme.palette.swatches.grey.grey200,
            color: theme.palette.swatches.grey.grey400,
        },
    },
    prevButton: {
        paddingLeft: '4px',
    },
    nextButton: {
        paddingRight: '4px',
    },
    chevron: {
        display: 'block',
        fontSize: '16px !important',
        flexShrink: 0,
    },
    btnLabel: {
        display: 'inline-flex',
        alignItems: 'center',
        lineHeight: 1,
    },
    keyHint: {
        fontSize: '10.5px',
        lineHeight: 1,
        color: theme.palette.swatches.grey.grey400,
        userSelect: 'none',
        whiteSpace: 'nowrap',
        [theme.breakpoints.down('sm')]: {
            display: 'none',
        },
    },
    keyHintDisabled: {
        color: theme.palette.swatches.grey.grey300,
    },
    backButton: {
        'display': 'inline-flex',
        'alignItems': 'center',
        'justifyContent': 'center',
        'gap': '4px',
        'padding': '3px 7px',
        'borderRadius': '3px',
        'fontSize': '12px',
        'fontWeight': 600,
        'lineHeight': 1,
        'color': theme.palette.swatches.grey.grey800,
        'whiteSpace': 'nowrap',
        'minWidth': 0,
        '&:hover': {
            color: theme.palette.swatches.grey.grey900,
            background: theme.palette.swatches.grey.grey150,
            textDecoration: 'underline',
        },
    },
    counter: {
        fontSize: '11.5px',
        fontWeight: 400,
        color: theme.palette.swatches.grey.grey500,
        fontVariantNumeric: 'tabular-nums',
    },
    spinner: {
        color: theme.palette.swatches.grey.grey700,
    },
}))

const ResultNavBreadcrumb = () => {
    const nav = useRecordResultNav()
    const c = useStyles()
    const activeFilters = useSelector((state) => state.get('activeFilters'))
    const presetId = useSelector((state) => state.get('searchPresetId'))
    const resultSorting = useSelector((state) => state.get('resultSorting'))
    const filterType = useSelector((state) => state.get('filterType'))
    const advancedFilters = useSelector((state) => state.get('advancedFilters'))

    if (!nav) {
        return null
    }

    const isSearchSource = nav.backLink?.target === 'search'

    const prevTooltip = nav.prev
        ? nav.prev.title
        : nav.needsPrevPage && !nav.loadingPrev
        ? 'Loads the previous page'
        : ''

    const nextTooltip = nav.next
        ? nav.next.title
        : nav.needsNextPage && !nav.loadingNext
        ? 'Loads the next page'
        : ''

    const positionText =
        isSearchSource && nav.globalIndex >= 0 && nav.total > 0
            ? `${(nav.globalIndex + 1).toLocaleString()} / ${nav.total.toLocaleString()}`
            : ''

    const backTooltip = positionText
        ? `Result ${(nav.globalIndex + 1).toLocaleString()} of ${nav.total.toLocaleString()}`
        : ''

    const buildSearchBackUrl = () => {
        const base = getPublicUrl()
        const sorting = typeof resultSorting?.toJS === 'function' ? resultSorting.toJS() : resultSorting
        if (filterType === 'advanced' && typeof advancedFilters === 'string') {
            const params = [`_adv=${encodeURIComponent(removeComments(advancedFilters))}`]
            if (presetId) {
                params.push(`${PRESET_PARAM}=${encodeURIComponent(presetId)}`)
            }
            params.push(...getSortURLParams(sorting))
            return `${base}${HASH_PATHS.search}?${params.join('&')}`
        }
        const filters = typeof activeFilters?.toJS === 'function' ? activeFilters.toJS() : activeFilters || {}
        return `${base}${getSearchURL(filters, presetId, sorting)}`
    }

    const currentUri = new URLSearchParams(window.location.search).get('uri')
    const backUrl =
        nav.backLink?.ariaLabel === 'back to archive explorer'
            ? archiveExplorerUrl(currentUri) || `${getPublicUrl()}${HASH_PATHS.fileExplorer}`
            : nav.backLink?.ariaLabel === 'back to cart'
            ? `${getPublicUrl()}${HASH_PATHS.cart}`
            : buildSearchBackUrl()

    return (
        <nav className={c.ResultNavBreadcrumb} aria-label="result navigation">
            <div className={c.side}>
                <Tooltip title={prevTooltip} arrow>
                    <span>
                        <ButtonBase
                            className={`${c.navButton} ${c.prevButton}`}
                            aria-label="previous result"
                            aria-busy={nav.loadingPrev}
                            disabled={!nav.canPrev}
                            onClick={(e) => {
                                if (isNewTabClick(e) && nav.prev?.uri) {
                                    e.preventDefault()
                                    openRecordInNewTab(nav.prev.uri)
                                    return
                                }
                                nav.goPrev()
                            }}
                            onAuxClick={(e) => {
                                if (e.button === 1 && nav.prev?.uri) {
                                    e.preventDefault()
                                    openRecordInNewTab(nav.prev.uri)
                                }
                            }}
                        >
                            {nav.loadingPrev ? (
                                <>
                                    <CircularProgress className={c.spinner} size={10} />
                                    <span className={c.btnLabel}>Loading</span>
                                </>
                            ) : (
                                <>
                                    <ChevronLeftIcon className={c.chevron} aria-hidden="true" />
                                    <span className={c.btnLabel}>Prev</span>
                                </>
                            )}
                        </ButtonBase>
                    </span>
                </Tooltip>
                {isSearchSource && (
                    <span
                        className={`${c.keyHint} ${!nav.canPrev ? c.keyHintDisabled : ''}`}
                        aria-hidden="true"
                    >
                        (left arrow)
                    </span>
                )}
            </div>

            {nav.backLink ? (
                <Tooltip title={backTooltip} arrow>
                    <ButtonBase
                        className={c.backButton}
                        aria-label={nav.backLink.ariaLabel}
                        onClick={(e) => {
                            if (isNewTabClick(e)) {
                                e.preventDefault()
                                openUrlInNewTab(backUrl)
                                return
                            }
                            nav.goBack()
                        }}
                        onAuxClick={(e) => {
                            if (e.button === 1) {
                                e.preventDefault()
                                openUrlInNewTab(backUrl)
                            }
                        }}
                    >
                        <span>{nav.backLink.label}</span>
                        {positionText && (
                            <span className={c.counter} data-testid="result-nav-counter">
                                · {positionText}
                            </span>
                        )}
                    </ButtonBase>
                </Tooltip>
            ) : (
                <span />
            )}

            <div className={c.side}>
                {isSearchSource && (
                    <span
                        className={`${c.keyHint} ${!nav.canNext ? c.keyHintDisabled : ''}`}
                        aria-hidden="true"
                    >
                        (right arrow)
                    </span>
                )}
                <Tooltip title={nextTooltip} arrow>
                    <span>
                        <ButtonBase
                            className={`${c.navButton} ${c.nextButton}`}
                            aria-label="next result"
                            aria-busy={nav.loadingNext}
                            disabled={!nav.canNext}
                            onClick={(e) => {
                                if (isNewTabClick(e) && nav.next?.uri) {
                                    e.preventDefault()
                                    openRecordInNewTab(nav.next.uri)
                                    return
                                }
                                nav.goNext()
                            }}
                            onAuxClick={(e) => {
                                if (e.button === 1 && nav.next?.uri) {
                                    e.preventDefault()
                                    openRecordInNewTab(nav.next.uri)
                                }
                            }}
                        >
                            {nav.loadingNext ? (
                                <>
                                    <span className={c.btnLabel}>Loading</span>
                                    <CircularProgress className={c.spinner} size={10} />
                                </>
                            ) : (
                                <>
                                    <span className={c.btnLabel}>Next</span>
                                    <ChevronRightIcon className={c.chevron} aria-hidden="true" />
                                </>
                            )}
                        </ButtonBase>
                    </span>
                </Tooltip>
            </div>
        </nav>
    )
}

export default ResultNavBreadcrumb
