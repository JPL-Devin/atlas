import React, { useState, useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { makeStyles, withStyles } from '@mui/styles'
import PropTypes from 'prop-types'
import clsx from 'clsx'

import {
    setModal,
    removeActiveFilters,
    clearResults,
    search,
    setFieldState,
    loadFilterFacets,
} from '../../core/redux/actions/actions.js'
import { facetsStatuses } from '../../core/constants.js'
import { SEARCH_ERROR_MESSAGES } from '../../core/searchError'
import { encodeGeoState, normalizeGeoState } from '../../core/geoFilters.js'
import { hasFilterValue } from '../../core/searchPresetState'

import MuiAccordion from '@mui/material/Accordion'
import MuiAccordionSummary from '@mui/material/AccordionSummary'
import MuiAccordionDetails from '@mui/material/AccordionDetails'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import CircularProgress from '@mui/material/CircularProgress'
import Button from '@mui/material/Button'
import Collapse from '@mui/material/Collapse'
import Badge from '@mui/material/Badge'
import TextField from '@mui/material/TextField'
import InputAdornment from '@mui/material/InputAdornment'
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'

import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import SettingsIcon from '@mui/icons-material/Settings'
import SearchIcon from '@mui/icons-material/Search'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import CloseIcon from '@mui/icons-material/Close'
import ClearAllIcon from '@mui/icons-material/ClearAll'

import InputFilter from './subcomponents/InputFilter/InputFilter'
import ListFilter from './subcomponents/ListFilter/ListFilter'
import SliderRangeFilter from './subcomponents/SliderRangeFilter/SliderRangeFilter'
import InputRangeFilter from './subcomponents/InputRangeFilter/InputRangeFilter'
import DateRangeFilter from './subcomponents/DateRangeFilter/DateRangeFilter'
import GeoBoundsFilter from './subcomponents/GeoBoundsFilter/GeoBoundsFilter'

const Accordion = withStyles({
    root: {
        'boxShadow': 'none',
        '&:not(:last-child)': {
            borderBottom: 0,
        },
        '&:before': {
            display: 'none',
        },
        '&.Mui-expanded': {
            margin: 'auto',
        },
        '& .MuiCollapse-wrapper': {
            borderLeft: 'none !important',
        },
        'position': 'inherit',
        'overflow': 'hidden',
        'borderRadius': '0 !important',
    },
    expanded: {},
})(MuiAccordion)

const AccordionSummary = withStyles((theme) => ({
    root: {
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'height': theme.headHeights[2],
        'minHeight': theme.headHeights[2],
        'flexDirection': 'row-reverse',
        'background': theme.palette.swatches.grey.grey100,
        'color': theme.palette.text.primary,
        'boxSizing': 'border-box',
        'zIndex': 2,
        'borderLeft': '2px solid rgba(0,0,0,0)',
        'borderRight': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'transition': 'unset',
        'alignItems': 'flex-start',
        '&:hover': {
            background: theme.palette.swatches.grey.grey50,
        },
        '&.Mui-expanded': {
            minHeight: theme.headHeights[2],
            background: theme.palette.swatches.grey.grey0,
            borderLeft: `4px solid ${theme.palette.swatches.yellow.yellow800}`,
        },
    },
    content: {
        'margin': '4px 0',
        '&.Mui-expanded': {
            margin: '4px 0',
        },
    },
    expandIcon: {
        margin: '0px 0px 0px -12px',
        color: theme.palette.swatches.grey.grey700,
        overflow: 'hidden',
        padding: '9px 12px',
    },
    expanded: {},
    expandIconWrapper: {
        alignItems: 'center',
        height: '100%',
        color: theme.palette.swatches.grey.grey900,
    },
}))(MuiAccordionSummary)

const AccordionDetails = withStyles((theme) => ({
    root: {
        padding: `${theme.spacing(2)} 0px`,
        background: theme.palette.swatches.grey.grey0,
        boxShadow: `inset 2px 2px 3px 0px rgba(0,0,0,0.12)`,
        flexFlow: 'column',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRight: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderLeft: `4px solid ${theme.palette.swatches.yellow.yellow800}`,
    },
}))(MuiAccordionDetails)

const useStyles = makeStyles((theme) => ({
    Filter: {},
    title: {
        fontWeight: 400,
        lineHeight: '30px',
        textTransform: 'capitalize',
        maxWidth: '190px',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        letterSpacing: '0.00938em',
        fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    },
    header: {
        flex: 1,
        display: 'flex',
        justifyContent: 'space-between',
        marginLeft: '8px',
    },
    headerButtons: {},
    settingsButton: {
        'fontSize': 16,
        'padding': '7px',
        'color': theme.palette.swatches.grey.grey400,
        'borderRadius': '3px',
        'transition': 'color 0.2s ease-out, background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.accent.main,
            color: theme.palette.text.secondary,
        },
    },
    settingsButtonActive: {
        background: theme.palette.accent.main,
        color: theme.palette.text.secondary,
    },
    infoButton: {
        'fontSize': 16,
        'padding': '7px',
        'color': theme.palette.swatches.grey.grey400,
        'borderRadius': '3px',
        'transition': 'color 0.2s ease-out, background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.accent.main,
            color: theme.palette.text.secondary,
        },
    },
    removeButton: {
        'fontSize': 16,
        'padding': '7px',
        'color': theme.palette.swatches.grey.grey400,
        'borderRadius': '3px',
        'transition': 'color 0.2s ease-out, background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.red.red500,
            color: theme.palette.text.secondary,
        },
    },
    clearButton: {
        'fontSize': 16,
        'padding': '7px',
        'color': theme.palette.swatches.grey.grey400,
        'borderRadius': '3px',
        'transition': 'color 0.2s ease-out, background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.orange.orange500,
            color: theme.palette.text.secondary,
        },
    },
    list: {
        padding: theme.spacing(1),
        margin: 0,
        listStyleType: 'none',
    },
    countBadge: {
        '& .MuiBadge-badge': {
            background: theme.palette.swatches.red.red500,
            color: theme.palette.text.secondary,
            right: -12,
            top: 15,
            border: `2px solid ${theme.palette.swatches.grey.grey100}`,
            padding: '0px 4px 0px 3px',
        },
    },
    filterDownWrapper: {
        display: 'flex',
        justifyContent: 'space-between',
        position: 'relative',
        left: '-41px',
        width: 'calc(100% + 50px)',
    },
    filterDown: {
        'flex': 1,
        'height': '40px',
        '& > div': {
            height: '40px',
        },
        '& .MuiFilledInput-input': {
            paddingTop: '9px',
        },
        '& .MuiInputAdornment-positionStart': {
            marginTop: '3px !important',
        },
        '& .MuiFilledInput-underline:after': {
            borderBottom: `2px solid ${theme.palette.accent.main}`,
        },
    },
    filterDownSubmit: {
        'height': '40px',
        'width': '32px',
        'background': theme.palette.accent.main,
        'color': theme.palette.text.secondary,
        'fontSize': '16px',
        'position': 'absolute',
        'right': '0px',
        '&:hover': {
            background: theme.palette.swatches.blue.blue600,
        },
    },
    filterDownClear: {
        position: 'absolute',
        height: '40px',
        width: '38px',
        right: '32px',
    },
    filterDownCount: {
        position: 'absolute',
        right: '75px',
        top: '50%',
        transform: 'translateY(-50%)',
        color: theme.palette.swatches.grey.grey600,
        padding: '2px 0px',
        fontSize: '11px',
        minWidth: '40px',
        textAlign: 'center',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
    },
    accordionHead: {
        '& > div:first-child': {
            display: 'flex',
            flexFlow: 'column',
            transition: 'unset',
        },
        '& > div:first-child > div:first-child': {
            transition: 'unset',
        },
    },
    facetsStatus: {
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing(0.5),
        minHeight: '24px',
        padding: `0px ${theme.spacing(2)} ${theme.spacing(1)}`,
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey600,
    },
    facetsStatusRow: {
        display: 'flex',
        alignItems: 'center',
        gap: theme.spacing(1),
        width: '100%',
    },
    facetsStatusWarning: {
        margin: `0px ${theme.spacing(2)} ${theme.spacing(1)}`,
        padding: `${theme.spacing(0.5)} ${theme.spacing(1)}`,
        borderRadius: '2px',
        background: theme.palette.swatches.yellow.yellow700,
        color: theme.palette.swatches.grey.grey900,
        fontWeight: 500,
    },
    facetsStatusText: {
        flex: 1,
    },
    facetsDetailsToggle: {
        'alignSelf': 'flex-start',
        'minWidth': 'unset',
        'padding': '0px 4px',
        'fontSize': '11px',
        'textTransform': 'none',
        'color': 'inherit',
        'opacity': 0.85,
        '&:hover': {
            opacity: 1,
            background: 'rgba(0, 0, 0, 0.08)',
        },
    },
    facetsDetailsContent: {
        margin: `${theme.spacing(0.5)} 0 0`,
        padding: theme.spacing(0.75),
        maxHeight: '120px',
        overflowY: 'auto',
        borderRadius: '2px',
        background: 'rgba(0, 0, 0, 0.08)',
        fontFamily: 'monospace',
        fontSize: '11px',
        lineHeight: 1.35,
        fontWeight: 400,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
    },
    expandIconSlot: {
        position: 'relative',
        display: 'flex',
    },
    expandIconHidden: {
        visibility: 'hidden',
    },
    facetsSpinner: {
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
    },
    facetsRetry: {
        'minWidth': 'unset',
        'padding': '0px 6px',
        'fontSize': '12px',
        'textTransform': 'none',
        'color': 'inherit',
        'fontWeight': 600,
        'textDecoration': 'underline',
        '&:hover': {
            background: 'rgba(0, 0, 0, 0.08)',
        },
    },
    accordionHeadOpen: {
        'height': '80px',
        '& > div:first-child': {
            height: '80px',
            margin: '0px !important',
        },
        '& > div:first-child > div:first-child': {
            paddingTop: '4px',
        },
    },
}))

const getSubFilters = (filter, filterKey, settingsActive) => {
    let subFilters = []

    filter.facets.forEach((facet, i) => {
        switch (facet.component) {
            case 'geo_bounds':
                subFilters.push(<GeoBoundsFilter key={i} facetId={i} filterKey={filterKey} />)
                break
            case 'text':
                subFilters.push(
                    <InputFilter
                        key={i}
                        facetId={i}
                        filterKey={filterKey}
                        alone={false}
                        settingsActive={settingsActive}
                    />
                )
                break
            case 'number':
                subFilters.push(
                    <InputFilter
                        key={i}
                        facetId={i}
                        filterKey={filterKey}
                        alone={false}
                        type="number"
                        settingsActive={settingsActive}
                    />
                )
                break
            case 'list':
                subFilters.push(
                    <ListFilter
                        key={i}
                        facetId={i}
                        filterKey={filterKey}
                        alone={filter.facets.length === 1}
                        settingsActive={settingsActive}
                    />
                )
                break
            case 'slider_range':
                subFilters.push(
                    <SliderRangeFilter
                        key={i}
                        facetId={i}
                        filterKey={filterKey}
                        alone={filter.facets.length === 1}
                        settingsActive={settingsActive}
                    />
                )
                break
            case 'input_range':
                subFilters.push(
                    <InputRangeFilter
                        key={i}
                        facetId={i}
                        filterKey={filterKey}
                        alone={filter.facets.length === 1}
                        settingsActive={settingsActive}
                    />
                )
                break
            case 'date_range':
                subFilters.push(
                    <DateRangeFilter
                        key={i}
                        facetId={i}
                        filterKey={filterKey}
                        alone={filter.facets.length === 1}
                        settingsActive={settingsActive}
                    />
                )
                break
            default:
                console.warn(`Unknown facet type ${facet.component}.`)
                break
        }
    })
    return subFilters
}

const FacetsStatus = ({ status, error, c }) => {
    const dispatch = useDispatch()
    const [expandedDetailsKey, setExpandedDetailsKey] = useState(null)
    const details = status === facetsStatuses.ERROR ? error?.get('details') || null : null
    const errorId = status === facetsStatuses.ERROR ? error?.get('id') : null
    const detailsKey = details ? `${status}:${errorId ?? details}` : null
    const showDetails = detailsKey != null && expandedDetailsKey === detailsKey

    if (status !== facetsStatuses.TIMED_OUT && status !== facetsStatuses.ERROR) {
        return null
    }

    const message =
        status === facetsStatuses.TIMED_OUT
            ? 'Search timed out. Counts may be incomplete.'
            : error?.get('message') || SEARCH_ERROR_MESSAGES.FACETS_FALLBACK
    return (
        <div className={clsx(c.facetsStatus, c.facetsStatusWarning)} role="status">
            <div className={c.facetsStatusRow}>
                <span className={c.facetsStatusText}>{message}</span>
                <Button className={c.facetsRetry} onClick={() => dispatch(loadFilterFacets(true))}>
                    Retry
                </Button>
            </div>
            {details && (
                <>
                    <Button
                        size="small"
                        className={c.facetsDetailsToggle}
                        onClick={() =>
                            setExpandedDetailsKey((prev) =>
                                prev === detailsKey ? null : detailsKey
                            )
                        }
                        aria-expanded={showDetails}
                        endIcon={
                            showDetails ? (
                                <ExpandLessIcon fontSize="small" />
                            ) : (
                                <ExpandMoreIcon fontSize="small" />
                            )
                        }
                    >
                        Technical details
                    </Button>
                    <Collapse in={showDetails} unmountOnExit>
                        <pre className={c.facetsDetailsContent}>{details}</pre>
                    </Collapse>
                </>
            )}
        </div>
    )
}

FacetsStatus.propTypes = {
    status: PropTypes.string,
    error: PropTypes.object,
    c: PropTypes.object.isRequired,
}

// Longest a newly expanded filter stays closed waiting for its values
const OPEN_WAIT_MS = 1000

const Filter = (props) => {
    const { filterKey, filter, onExpand, expanded } = props
    const c = useStyles()

    const dispatch = useDispatch()

    const [settingsActive, setSettingsActive] = useState(false)
    const [isFilterDownOpen, setIsFilterDownOpen] = useState(false)
    const [filterDownValue, setFilterDownValue] = useState('')
    const [maxFieldsCount, setMaxFieldsCount] = useState(0)
    const [confirmRemove, setConfirmRemove] = useState(false)

    const subFilters = getSubFilters(filter, filterKey, settingsActive)
    const facetsStatus = useSelector((state) => state.getIn(['facetsStatus', filterKey]))
    const facetsError = useSelector((state) => state.getIn(['facetsErrors', filterKey]))
    const facetsLoading = facetsStatus === facetsStatuses.LOADING

    // A newly expanded filter waits (briefly) for its values so it opens once at its full height
    const [prevExpanded, setPrevExpanded] = useState(expanded)
    const [waitingToOpen, setWaitingToOpen] = useState(false)
    if (expanded !== prevExpanded) {
        setPrevExpanded(expanded)
        setWaitingToOpen(expanded)
    }
    if (waitingToOpen && !facetsLoading) {
        setWaitingToOpen(false)
    }
    useEffect(() => {
        if (!waitingToOpen || !facetsLoading) {
            return
        }
        const timeout = setTimeout(() => setWaitingToOpen(false), OPEN_WAIT_MS)
        return () => clearTimeout(timeout)
    }, [waitingToOpen, facetsLoading])
    const open = expanded && !(waitingToOpen && facetsLoading)

    // Track the maximum number of fields seen for this facet
    useEffect(() => {
        const currentFieldsCount = filter.facets?.[0]?.fields?.length || 0
        if (currentFieldsCount > maxFieldsCount) {
            setMaxFieldsCount(currentFieldsCount)
        }
    }, [filter.facets?.[0]?.fields?.length, maxFieldsCount])

    // Hide delete button?
    let permanent = filterKey[0] === '_' ? true : false

    const handleSettings = (e) => {
        // stop expand/collapse
        e.stopPropagation()
        if (expanded) setSettingsActive(!settingsActive)
    }
    const handleFilterDown = (e) => {
        // stop expand/collapse
        e.stopPropagation()
        if (expanded) setIsFilterDownOpen(!isFilterDownOpen)
    }
    const handleFilterDownSubmit = (e, clearFilterDownValue) => {
        filter.facets.forEach((facet, i) => {
            dispatch(
                setFieldState(filterKey, i, {
                    __filter: clearFilterDownValue ? null : filterDownValue,
                })
            )
        })
    }
    const handleInfo = (e) => {
        // stop expand/collapse
        e.stopPropagation()

        dispatch(
            setModal('filterHelp', {
                filter,
                filterKey,
            })
        )
    }
    const remove = () => {
        setConfirmRemove(false)
        dispatch(removeActiveFilters(filterKey))
        dispatch(clearResults())
        dispatch(search(0, true))
    }

    const handleRemove = (e) => {
        e.stopPropagation()
        if (hasFilterValue(filter)) {
            setConfirmRemove(true)
        } else {
            remove()
        }
    }

    const handleClearSelections = (e) => {
        // stop expand/collapse
        e.stopPropagation()

        // Clear the search filter input
        setFilterDownValue('')

        // Clear all selections in this facet by setting all state values to false/null
        filter.facets.forEach((facet, i) => {
            if (facet.state) {
                if (facet.type === 'geo_bounds') {
                    dispatch(setFieldState(filterKey, i, normalizeGeoState({}, facet.geoType)))
                    return
                }
                const clearedState = {}
                Object.keys(facet.state).forEach((key) => {
                    if (key === 'exclude') {
                        clearedState[key] = facet.state[key]
                    } else if (key === '__filter') {
                        clearedState[key] = null
                    } else {
                        clearedState[key] = false
                    }
                })
                dispatch(setFieldState(filterKey, i, clearedState))
            }
        })
    }

    const filterName = filter.display_name || filterKey

    // Turns a:b:c into ::c
    let friendlyFilterName = filterName.replaceAll('_', ' ')
    if (friendlyFilterName.includes(':'))
        friendlyFilterName = `${friendlyFilterName.replace(/[^:]/g, '')}${friendlyFilterName
            .split(':')
            .slice(-1)}`

    let count = 0
    if (filter.facets)
        filter.facets.forEach((f) => {
            if (f.type === 'geo_bounds') {
                if (encodeGeoState(f.state)) count++
                return
            }
            if (f.state)
                Object.keys(f.state).forEach((key) => {
                    if (key === 'exclude') return
                    if (f.state[key] != false && f.state[key] != '' && f.state[key] != null) count++
                })
        })

    const isListFilter = filter?.facets?.[0]?.component === 'list'

    // Calculate filtered results count for filter down
    const getFilteredResultsInfo = () => {
        const currentFields = filter.facets?.[0]?.fields?.length || 0
        const totalFields = Math.max(maxFieldsCount, currentFields) // Use the max seen

        if (!filterDownValue || !isListFilter || currentFields === 0) {
            const totalDisplay = totalFields === 500 ? '500+' : totalFields.toString()
            return `${currentFields}/${totalDisplay}`
        }

        const searchTerm = filterDownValue.toLowerCase()
        const filteredCount = filter.facets[0].fields.filter((field) =>
            field.key.toLowerCase().includes(searchTerm)
        ).length

        const totalDisplay = totalFields === 500 ? '500+' : totalFields.toString()
        return `${filteredCount}/${totalDisplay}`
    }

    const filteredResultsDisplay = getFilteredResultsInfo()

    return (
        <div className={c.Filter}>
            <Accordion expanded={open}>
                <AccordionSummary
                    className={clsx(c.accordionHead, {
                        [c.accordionHeadOpen]: expanded && isFilterDownOpen,
                    })}
                    expandIcon={
                        <div className={c.expandIconSlot}>
                            <ExpandMoreIcon
                                className={clsx({
                                    [c.expandIconHidden]: facetsLoading,
                                })}
                            />
                            {facetsLoading && (
                                <Tooltip title="Loading values…" arrow>
                                    <div className={c.facetsSpinner} role="status">
                                        <CircularProgress
                                            size={14}
                                            aria-label="Loading filter values"
                                        />
                                    </div>
                                </Tooltip>
                            )}
                        </div>
                    }
                    onClick={onExpand}
                    role=""
                >
                    <div className={c.header}>
                        <Badge className={c.countBadge} badgeContent={count}>
                            <Tooltip title={filterKey} arrow placement="right">
                                <Typography className={c.title}>{friendlyFilterName}</Typography>
                            </Tooltip>
                        </Badge>
                        <div className={c.headerButtons}>
                            {/*
                            {expanded && (
                                <Tooltip title="Settings" arrow>
                                    <IconButton
                                        className={clsx(c.settingsButton, {
                                            [c.settingsButtonActive]: settingsActive,
                                        })}
                                        aria-label={`show settings for ${filterName} filter`}
                                        size="small"
                                        onClick={handleSettings}
                                    >
                                        <SettingsIcon fontSize="inherit" />
                                    </IconButton>
                                </Tooltip>
                            )}
                            */}
                            {expanded && isListFilter && (
                                <Tooltip title="Search" arrow>
                                    <IconButton
                                        className={clsx(c.settingsButton, {
                                            [c.settingsButtonActive]: isFilterDownOpen,
                                        })}
                                        aria-label={`search ${filterName} options`}
                                        size="small"
                                        onClick={handleFilterDown}
                                    >
                                        <SearchIcon fontSize="inherit" />
                                    </IconButton>
                                </Tooltip>
                            )}
                            <Tooltip title="Info" arrow>
                                <IconButton
                                    className={c.infoButton}
                                    aria-label={`information about ${filterName} filter`}
                                    size="small"
                                    onClick={handleInfo}
                                >
                                    <InfoOutlinedIcon fontSize="inherit" />
                                </IconButton>
                            </Tooltip>
                            {count > 0 && (
                                <Tooltip title="Clear All Selections" arrow>
                                    <IconButton
                                        className={c.clearButton}
                                        aria-label={`clear all selections in ${filterName} filter`}
                                        size="small"
                                        onClick={handleClearSelections}
                                    >
                                        <ClearAllIcon fontSize="inherit" />
                                    </IconButton>
                                </Tooltip>
                            )}
                            {!permanent ? (
                                <Tooltip title="Remove" arrow>
                                    <IconButton
                                        className={c.removeButton}
                                        aria-label={`remove ${filterName} filter`}
                                        size="small"
                                        onClick={handleRemove}
                                    >
                                        <DeleteOutlinedIcon fontSize="inherit" />
                                    </IconButton>
                                </Tooltip>
                            ) : null}
                        </div>
                    </div>
                    {expanded && isFilterDownOpen && (
                        <div
                            className={c.filterDownWrapper}
                            onClick={(e) => {
                                e.stopPropagation()
                            }}
                        >
                            <TextField
                                className={c.filterDown}
                                placeholder="Search (regex supported)"
                                value={filterDownValue}
                                variant="filled"
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchIcon fontSize="small" />
                                        </InputAdornment>
                                    ),
                                }}
                                onChange={(e) => {
                                    setFilterDownValue(e.target.value)
                                }}
                                onKeyDown={(e) => {
                                    // Search when enter pressed
                                    if (e.keyCode == 13) handleFilterDownSubmit()
                                }}
                            />
                            {isListFilter && (
                                <div className={c.filterDownCount}>{filteredResultsDisplay}</div>
                            )}
                            <IconButton
                                className={c.filterDownClear}
                                aria-label="clear filter down"
                                onClick={() => {
                                    setFilterDownValue('')
                                    handleFilterDownSubmit(null, true)
                                }}
                                size="large"
                            >
                                <CloseIcon fontSize="inherit" />
                            </IconButton>
                            <IconButton
                                className={c.filterDownSubmit}
                                aria-label="submit filter down"
                                onClick={handleFilterDownSubmit}
                                size="large"
                            >
                                <ArrowForwardIcon fontSize="inherit" />
                            </IconButton>
                        </div>
                    )}
                </AccordionSummary>
                <AccordionDetails>
                    <FacetsStatus status={facetsStatus} error={facetsError} c={c} />
                    {subFilters}
                </AccordionDetails>
            </Accordion>
            {confirmRemove && <Dialog open onClose={() => setConfirmRemove(false)} aria-labelledby="remove-filter-title">
                <DialogTitle id="remove-filter-title">Remove {friendlyFilterName}?</DialogTitle>
                <DialogContent>This also clears its selected values from the search.</DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmRemove(false)}>Cancel</Button>
                    <Button color="secondary" onClick={remove}>Remove filter</Button>
                </DialogActions>
            </Dialog>}
        </div>
    )
}

Filter.propTypes = {
    filter: PropTypes.object.isRequired,
    filterKey: PropTypes.string.isRequired,
    onExpand: PropTypes.func.isRequired,
    expanded: PropTypes.bool,
}

export default Filter
