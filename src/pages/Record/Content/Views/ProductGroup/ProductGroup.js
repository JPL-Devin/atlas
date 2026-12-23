import React, { useMemo, useState } from 'react'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'

import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import ClearIcon from '@mui/icons-material/Clear'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight'
import SearchIcon from '@mui/icons-material/Search'

import { getAppConfig } from '../../../../../core/appConfig'
import { humanFileSize } from '../../../../../core/utils'
import {
    SIS_CATEGORY_ORDER,
    getGeometryDescription,
    getGeometryLabel,
    getSisCategoryDescription,
    groupAndDeduplicateProducts,
    splitFilenameByDiff,
    splitM20FilenameHighlight,
} from '../../../../../core/recordGroups'
import { InstrumentTooltip } from '../../../../../components/InstrumentBlurb/InstrumentBlurb'
import { LIGHT_COLORS } from '../../../filenameColors'
import LabelActions from '../../PanelHeader/LabelActions'
import PanelHeader from '../../PanelHeader/PanelHeader'
import { useRecordGroup } from '../../Group/RecordGroupContext'

const useStyles = makeStyles((theme) => ({
    ProductGroup: {
        width: 'var(--record-panel-width)',
        minWidth: 'var(--record-panel-width)',
        height: '100%',
        display: 'flex',
        flexFlow: 'column',
        background: theme.palette.swatches.grey.grey0,
        borderRight: `1px solid ${theme.palette.swatches.grey.grey200}`,
        boxSizing: 'border-box',
        [theme.breakpoints.down('lg')]: {
            display: 'contents',
            width: '100%',
            minWidth: 0,
            borderRight: 'none',
        },
    },
    body: {
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexFlow: 'column',
        overflow: 'hidden',
        [theme.breakpoints.down('lg')]: {
            overflow: 'visible',
        },
    },
    controls: {
        padding: '12px 16px 10px',
        background: theme.palette.swatches.grey.grey100,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        display: 'flex',
        flexFlow: 'column',
        gap: '8px',
        flexShrink: 0,
    },
    topRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        flexWrap: 'wrap',
    },
    searchField: {
        flex: 1,
        minWidth: '200px',
        background: theme.palette.swatches.grey.grey0,
        '& .MuiInputBase-root': {
            fontSize: '13px',
            height: '32px',
        },
        '& .MuiOutlinedInput-root': {
            '& .MuiOutlinedInput-notchedOutline': {
                borderColor: theme.palette.swatches.grey.grey300,
            },
            '&:hover .MuiOutlinedInput-notchedOutline': {
                borderColor: theme.palette.swatches.grey.grey500,
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                borderColor: theme.palette.accent.main,
                borderWidth: '1.5px',
            },
        },
    },
    groupMeta: {
        fontSize: '11px',
        fontWeight: 600,
        color: theme.palette.swatches.grey.grey700,
        background: theme.palette.swatches.grey.grey200,
        padding: '3px 8px',
        borderRadius: '10px',
        fontFamily: 'monospace',
        whiteSpace: 'nowrap',
        flexShrink: 0,
    },
    resetBtn: {
        minWidth: 0,
        height: '24px',
        padding: '0 8px',
        fontSize: '11px',
        textTransform: 'none',
        color: `${theme.palette.accent.main} !important`,
        flexShrink: 0,
    },
    railRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
    },
    railRowBetween: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        flexWrap: 'wrap',
    },
    railRowCategory: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: '8px',
        paddingTop: '8px',
        borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    railGroup: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        minWidth: 0,
    },
    railLabel: {
        width: '74px',
        flexShrink: 0,
        fontSize: '10px',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        color: theme.palette.swatches.grey.grey600,
        lineHeight: '24px',
    },
    railLabelCategory: {
        width: '74px',
        flexShrink: 0,
        fontSize: '10px',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        color: theme.palette.swatches.grey.grey600,
        lineHeight: '22px',
    },
    railControls: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        flexWrap: 'wrap',
        flex: 1,
        minWidth: 0,
    },
    pillBtn: {
        minWidth: 0,
        height: '24px',
        padding: '0 8px',
        fontSize: '11px',
        textTransform: 'capitalize',
        borderRadius: '3px',
        borderColor: `${theme.palette.swatches.grey.grey300} !important`,
        color: `${theme.palette.swatches.grey.grey700} !important`,
        background: theme.palette.swatches.grey.grey0,
    },
    pillBtnActive: {
        background: `${theme.palette.accent.main} !important`,
        borderColor: `${theme.palette.accent.main} !important`,
        color: `${theme.palette.swatches.grey.grey0} !important`,
        '&:hover': {
            background: `${theme.palette.accent.secondary} !important`,
            borderColor: `${theme.palette.accent.secondary} !important`,
        },
    },
    thumbToggle: {
        marginLeft: 'auto',
        marginRight: 0,
        flexShrink: 0,
        '& .MuiFormControlLabel-label': {
            fontSize: '11px',
            color: theme.palette.swatches.grey.grey700,
        },
    },
    catChip: {
        height: '22px',
        fontSize: '11px',
        borderRadius: '3px',
        background: theme.palette.swatches.grey.grey0,
        color: theme.palette.swatches.grey.grey700,
        borderColor: theme.palette.swatches.grey.grey300,
    },
    catChipActive: {
        background: `${theme.palette.accent.main} !important`,
        color: `${theme.palette.swatches.grey.grey0} !important`,
        borderColor: `${theme.palette.accent.main} !important`,
        '&:hover': {
            background: `${theme.palette.accent.secondary} !important`,
        },
    },
    list: {
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        padding: '8px 0 16px',
    },
    sectionHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 16px 4px',
        background: theme.palette.swatches.grey.grey50 || theme.palette.swatches.grey.grey100,
        borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        marginTop: '6px',
        '&:first-child': {
            marginTop: 0,
            borderTop: 'none',
        },
    },
    sectionTitle: {
        fontSize: '11px',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        color: theme.palette.swatches.grey.grey700,
    },
    sectionAction: {
        fontSize: '11px',
        textTransform: 'none',
        minWidth: 0,
        padding: '1px 6px',
        color: `${theme.palette.accent.main} !important`,
    },
    row: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '6px 12px 6px 10px',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey150 || theme.palette.swatches.grey.grey200}`,
        transition: 'background 0.12s ease-out',
        '&:hover': {
            background: theme.palette.swatches.grey.grey100,
        },
    },
    rowActive: {
        background: theme.palette.swatches.blue.blue50,
        borderLeft: `3px solid ${theme.palette.accent.main}`,
        paddingLeft: '7px',
        '&:hover': {
            background: theme.palette.swatches.blue.blue100,
        },
    },
    rowMain: {
        flex: 1,
        minWidth: 0,
        cursor: 'pointer',
        display: 'flex',
        flexFlow: 'column',
        gap: '2px',
    },
    rowTitleLine: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        minWidth: 0,
    },
    codeBadge: {
        fontFamily: 'monospace',
        fontWeight: 700,
        fontSize: '12px',
        padding: '1px 6px',
        borderRadius: '2px',
        background: theme.palette.swatches.grey.grey150 || theme.palette.swatches.grey.grey200,
        color: theme.palette.swatches.grey.grey900,
        flexShrink: 0,
    },
    codeBadgePrimary: {
        background: theme.palette.swatches.blue.blue50,
        color: theme.palette.accent.secondary,
    },
    titleFilename: {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontWeight: 500,
        color: theme.palette.text.primary,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        minWidth: 0,
        flex: 1,
    },
    shortName: {
        fontSize: '11px',
        fontWeight: 400,
        color: theme.palette.swatches.grey.grey600,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        minWidth: 0,
        flex: 1,
    },
    viewingTag: {
        fontSize: '10px',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        padding: '1px 5px',
        borderRadius: '2px',
        background: theme.palette.accent.main,
        color: theme.palette.swatches.grey.grey0,
        flexShrink: 0,
    },
    subtleTag: {
        fontSize: '10px',
        fontWeight: 600,
        padding: '0 5px',
        borderRadius: '2px',
        border: `1px solid ${theme.palette.swatches.grey.grey300}`,
        background: theme.palette.swatches.grey.grey100,
        color: theme.palette.swatches.grey.grey600,
        flexShrink: 0,
    },
    instanceToggleBtn: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '1px',
        fontSize: '10px',
        fontWeight: 700,
        padding: '0 4px 0 5px',
        lineHeight: '16px',
        borderRadius: '2px',
        border: `1px solid ${theme.palette.swatches.grey.grey300}`,
        background: theme.palette.swatches.grey.grey100,
        color: theme.palette.accent.secondary,
        cursor: 'pointer',
        flexShrink: 0,
        fontFamily: 'inherit',
        '& .MuiSvgIcon-root': {
            fontSize: '13px',
        },
        '&:hover': {
            borderColor: theme.palette.accent.main,
            background: theme.palette.swatches.blue.blue50,
            color: theme.palette.accent.main,
        },
    },
    instanceToggleBtnActive: {
        borderColor: theme.palette.accent.main,
        background: theme.palette.swatches.blue.blue50,
        color: theme.palette.accent.main,
    },
    instanceList: {
        background: theme.palette.swatches.grey.grey50,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderLeft: `3px solid ${theme.palette.swatches.blue.blue200 || theme.palette.accent.main}`,
        marginLeft: '14px',
    },
    instanceRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '4px 14px 4px 8px',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey150 || theme.palette.swatches.grey.grey200}`,
        '&:last-child': {
            borderBottom: 'none',
        },
        '&:hover': {
            background: theme.palette.swatches.grey.grey100,
        },
    },
    instanceRowActive: {
        background: theme.palette.swatches.blue.blue50,
        '&:hover': {
            background: theme.palette.swatches.blue.blue50,
        },
    },
    instanceMain: {
        flex: 1,
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        cursor: 'pointer',
    },
    fnDiff: {
        fontWeight: 700,
        color: '#9A3412',
        background: 'rgba(234, 88, 12, 0.14)',
        borderRadius: '2px',
        padding: '0 1px',
    },
    metaLine: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey600,
        minWidth: 0,
    },
    filename: {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey500,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        minWidth: 0,
        flex: 1,
    },
    fnProductType: {
        fontWeight: 700,
        color: LIGHT_COLORS.violet,
        background: 'rgba(138, 52, 160, 0.1)',
        borderRadius: '2px',
        padding: '0 1px',
    },
    fnGeometry: {
        fontWeight: 700,
        color: LIGHT_COLORS.green,
        background: 'rgba(44, 122, 49, 0.12)',
        borderRadius: '2px',
        padding: '0 1px',
    },
    fnThumbnail: {
        fontWeight: 700,
        color: LIGHT_COLORS.blue,
        background: 'rgba(11, 95, 194, 0.1)',
        borderRadius: '2px',
        padding: '0 1px',
    },
    metaTail: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        flexShrink: 0,
        whiteSpace: 'nowrap',
    },
    metaSep: {
        color: theme.palette.swatches.grey.grey400,
    },
    metaEye: {
        width: '36px',
        flexShrink: 0,
        textAlign: 'right',
    },
    metaSize: {
        width: '58px',
        flexShrink: 0,
        textAlign: 'right',
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey600,
        fontVariantNumeric: 'tabular-nums',
    },
    cartBtn: {
        flexShrink: 0,
        minWidth: 0,
        padding: '3px 8px',
        fontSize: '11px',
        textTransform: 'none',
        borderRadius: '2px',
        color: `${theme.palette.accent.main} !important`,
        borderColor: `${theme.palette.swatches.grey.grey300} !important`,
        background: theme.palette.swatches.grey.grey0,
        '&:hover': {
            borderColor: `${theme.palette.accent.main} !important`,
            background: theme.palette.swatches.blue.blue50,
        },
    },
    inCartTag: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '11px',
        fontWeight: 600,
        color: theme.palette.success.dark || '#1b5e20',
        flexShrink: 0,
        padding: '0 6px',
        '& .MuiSvgIcon-root': {
            fontSize: '15px',
        },
    },
    empty: {
        padding: '28px 20px',
        textAlign: 'center',
        fontSize: '13px',
        color: theme.palette.swatches.grey.grey600,
    },
    footer: {
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        padding: '8px 14px',
        background: theme.palette.swatches.grey.grey100,
        borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
        flexWrap: 'wrap',
    },
    footerLeft: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey700,
    },
    footerAction: {
        fontSize: '12px',
        textTransform: 'none',
        minWidth: 0,
        padding: '2px 6px',
        color: `${theme.palette.accent.main} !important`,
    },
    batchAddBtn: {
        fontSize: '12px',
        textTransform: 'none',
        borderRadius: '2px',
    },
}))

const getDisplayedItemsForRows = (rows, expandedBuckets) => {
    const out = []
    const seen = new Set()
    for (const item of rows) {
        const bucketKey = item.bucketKey || item.uri
        const isExpanded =
            item.instanceCount > 1 &&
            Array.isArray(item.instances) &&
            item.instances.length > 1 &&
            expandedBuckets.has(bucketKey)
        const targets = isExpanded ? item.instances : [item]
        for (const target of targets) {
            if (!seen.has(target.uri)) {
                seen.add(target.uri)
                out.push(target)
            }
        }
    }
    return out
}

const ProductGroup = ({ recordData }) => {
    const c = useStyles()
    const theme = useTheme()
    const isNarrow = useMediaQuery(theme.breakpoints.down('md'))
    const recordGroup = useRecordGroup()
    const enableCart = getAppConfig().enableCart

    const items = useMemo(() => recordGroup?.items || [], [recordGroup?.items])
    const currentUri = recordGroup?.currentUri
    const currentItem = recordGroup?.currentItem
    const availableEyes = recordGroup?.availableEyes || []
    const availableGeometries = recordGroup?.availableGeometries || []
    const cartUris = useMemo(() => recordGroup?.cartUris || new Set(), [recordGroup?.cartUris])

    const groupId = recordGroup?.groupId || null
    const defaultIncludeThumbnails = Boolean(currentItem?.isThumbnail)
    const [trackedGroupId, setTrackedGroupId] = useState(groupId)
    const [search, setSearch] = useState('')
    const [eyeFilter, setEyeFilter] = useState('all')
    const [geomFilter, setGeomFilter] = useState('all')
    const [categoryFilter, setCategoryFilter] = useState('all')
    const [includeThumbnails, setIncludeThumbnails] = useState(defaultIncludeThumbnails)
    const [selectedUris, setSelectedUris] = useState(() => new Set())
    const [expandedBuckets, setExpandedBuckets] = useState(() => new Set())

    if (trackedGroupId !== groupId) {
        setTrackedGroupId(groupId)
        setSearch('')
        setEyeFilter('all')
        setGeomFilter('all')
        setCategoryFilter('all')
        setIncludeThumbnails(defaultIncludeThumbnails)
        setSelectedUris(new Set())
        setExpandedBuckets(new Set())
    }

    const hasActiveFilters = Boolean(
        search.trim() ||
            eyeFilter !== 'all' ||
            geomFilter !== 'all' ||
            categoryFilter !== 'all' ||
            includeThumbnails !== defaultIncludeThumbnails
    )

    const handleResetFilters = () => {
        setSearch('')
        setEyeFilter('all')
        setGeomFilter('all')
        setCategoryFilter('all')
        setIncludeThumbnails(defaultIncludeThumbnails)
    }

    const GEOM_CODE_HINTS = {
        raw: '_',
        linearized: 'L',
        trapezoid: 'T',
        uncorrected: 'U',
    }

    const toggleBucket = (bucketKey) => {
        setExpandedBuckets((prev) => {
            const next = new Set(prev)
            if (next.has(bucketKey)) {
                next.delete(bucketKey)
            } else {
                next.add(bucketKey)
            }
            return next
        })
    }

    const thumbnailCount = useMemo(() => items.filter((i) => i.isThumbnail).length, [items])

    const filteredWithoutCategory = useMemo(
        () =>
            groupAndDeduplicateProducts(items, {
                eye: eyeFilter,
                geometry: geomFilter,
                includeThumbnails,
                currentUri,
                search,
            }),
        [items, eyeFilter, geomFilter, includeThumbnails, currentUri, search]
    )

    const availableCategories = useMemo(() => {
        const counts = new Map()
        for (const item of filteredWithoutCategory) {
            counts.set(item.category, (counts.get(item.category) || 0) + 1)
        }
        return SIS_CATEGORY_ORDER.filter((cat) => counts.has(cat)).map((cat) => ({
            category: cat,
            count: counts.get(cat),
        }))
    }, [filteredWithoutCategory])

    const visibleItems = useMemo(() => {
        if (categoryFilter === 'all') {
            return filteredWithoutCategory
        }
        return filteredWithoutCategory.filter((item) => item.category === categoryFilter)
    }, [filteredWithoutCategory, categoryFilter])

    const visibleDisplayedItems = useMemo(
        () => getDisplayedItemsForRows(visibleItems, expandedBuckets),
        [visibleItems, expandedBuckets]
    )

    const groupedVisible = useMemo(() => {
        const byCat = new Map()
        for (const item of visibleItems) {
            if (!byCat.has(item.category)) {
                byCat.set(item.category, [])
            }
            byCat.get(item.category).push(item)
        }
        return SIS_CATEGORY_ORDER.filter((cat) => byCat.has(cat)).map((cat) => ({
            category: cat,
            items: byCat.get(cat),
        }))
    }, [visibleItems])

    const toggleUri = (uri) => {
        setSelectedUris((prev) => {
            const next = new Set(prev)
            if (next.has(uri)) {
                next.delete(uri)
            } else {
                next.add(uri)
            }
            return next
        })
    }

    const selectItems = (targetList, select) => {
        setSelectedUris((prev) => {
            const next = new Set(prev)
            for (const item of targetList) {
                if (select) {
                    next.add(item.uri)
                } else {
                    next.delete(item.uri)
                }
            }
            return next
        })
    }

    const selectedItems = useMemo(
        () => items.filter((item) => selectedUris.has(item.uri)),
        [items, selectedUris]
    )

    const selectedNewCount = useMemo(
        () => selectedItems.filter((item) => !cartUris.has(item.uri)).length,
        [selectedItems, cartUris]
    )

    const handleBatchAdd = () => {
        if (!recordGroup || selectedItems.length === 0) {
            return
        }
        recordGroup.addItemsToCart(selectedItems)
        setSelectedUris(new Set())
    }

    return (
        <div className={c.ProductGroup}>
            <PanelHeader
                recordData={recordData}
                extraActions={!isNarrow ? <LabelActions recordData={recordData} /> : null}
            />
            <div className={c.body}>
                <div className={c.controls}>
                    <div className={c.topRow}>
                        <TextField
                            className={c.searchField}
                            size="small"
                            variant="outlined"
                            placeholder="Filter product code, SIS category, or filename…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            inputProps={{ 'aria-label': 'filter group products' }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon fontSize="small" />
                                    </InputAdornment>
                                ),
                                endAdornment: search ? (
                                    <InputAdornment position="end">
                                        <IconButton
                                            size="small"
                                            aria-label="clear group filter"
                                            onClick={() => setSearch('')}
                                        >
                                            <ClearIcon fontSize="small" />
                                        </IconButton>
                                    </InputAdornment>
                                ) : null,
                            }}
                        />
                        {recordGroup?.groupId && (
                            <Tooltip
                                title={`gather.ancillary.group_id: ${recordGroup.groupId} (${visibleItems.length} shown of ${recordGroup.totalHits} in group)`}
                                arrow
                            >
                                <span className={c.groupMeta}>
                                    {visibleItems.length} / {recordGroup.totalHits}
                                </span>
                            </Tooltip>
                        )}
                        {hasActiveFilters && (
                            <Button
                                size="small"
                                variant="text"
                                className={c.resetBtn}
                                onClick={handleResetFilters}
                            >
                                Reset
                            </Button>
                        )}
                    </div>

                    {(availableEyes.length > 1 || thumbnailCount > 0) && (
                        <div className={c.railRowBetween}>
                            {availableEyes.length > 1 && (
                                <div
                                    className={c.railGroup}
                                    role="group"
                                    aria-label="filter by eye"
                                >
                                    <span className={c.railLabel}>Eye</span>
                                    <div className={c.railControls}>
                                        {['all', ...availableEyes].map((eye) => {
                                            const btn = (
                                                <Button
                                                    key={eye}
                                                    size="small"
                                                    variant="outlined"
                                                    className={`${c.pillBtn} ${
                                                        eyeFilter === eye ? c.pillBtnActive : ''
                                                    }`}
                                                    onClick={() => setEyeFilter(eye)}
                                                >
                                                    {eye}
                                                </Button>
                                            )
                                            if (eye === 'all') {
                                                return btn
                                            }
                                            const eyeTitle =
                                                eye.charAt(0).toUpperCase() + eye.slice(1)
                                            return (
                                                <InstrumentTooltip
                                                    key={eye}
                                                    placement="top"
                                                    infos={{
                                                        id: `eye-${eye}`,
                                                        name: `${eyeTitle} camera eye`,
                                                        type: 'Stereo eye',
                                                        blurb: `Filter group products acquired with or derived from the ${eye} stereo camera.`,
                                                    }}
                                                >
                                                    {btn}
                                                </InstrumentTooltip>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}

                            {thumbnailCount > 0 && (
                                <InstrumentTooltip
                                    placement="top"
                                    infos={{
                                        id: 'group-thumbnails',
                                        name: 'Thumbnails',
                                        type: 'Product kind',
                                        blurb: 'Small downsampled preview products (position 28 = T in M20 filenames). Hidden by default when viewing a full-resolution product.',
                                    }}
                                >
                                    <FormControlLabel
                                        className={c.thumbToggle}
                                        control={
                                            <Switch
                                                size="small"
                                                checked={includeThumbnails}
                                                onChange={(e) =>
                                                    setIncludeThumbnails(e.target.checked)
                                                }
                                                inputProps={{ 'aria-label': 'show thumbnails' }}
                                            />
                                        }
                                        label={`Thumbnails (${thumbnailCount})`}
                                    />
                                </InstrumentTooltip>
                            )}
                        </div>
                    )}

                    {availableGeometries.length > 1 && (
                        <div
                            className={c.railRow}
                            role="group"
                            aria-label="filter by geometry"
                        >
                            <span className={c.railLabel}>Geometry</span>
                            <div className={c.railControls}>
                                {['all', ...availableGeometries].map((geom) => {
                                    const baseLabel =
                                        geom === 'all' ? 'All' : getGeometryLabel(geom)
                                    const hint = GEOM_CODE_HINTS[geom]
                                    const label = hint ? `${baseLabel} (${hint})` : baseLabel
                                    const desc =
                                        geom === 'all' ? '' : getGeometryDescription(geom)
                                    const btn = (
                                        <Button
                                            key={geom}
                                            size="small"
                                            variant="outlined"
                                            className={`${c.pillBtn} ${
                                                geomFilter === geom ? c.pillBtnActive : ''
                                            }`}
                                            onClick={() => setGeomFilter(geom)}
                                        >
                                            {label}
                                        </Button>
                                    )
                                    return desc ? (
                                        <InstrumentTooltip
                                            key={geom}
                                            placement="top"
                                            infos={{
                                                id: `geom-${geom}`,
                                                name: baseLabel,
                                                type: 'Geometry',
                                                blurb: desc,
                                            }}
                                        >
                                            {btn}
                                        </InstrumentTooltip>
                                    ) : (
                                        btn
                                    )
                                })}
                            </div>
                        </div>
                    )}

                    {availableCategories.length > 1 && (
                        <div
                            className={c.railRowCategory}
                            role="group"
                            aria-label="filter by SIS category"
                        >
                            <span className={c.railLabelCategory}>Category</span>
                            <div className={c.railControls}>
                                <Chip
                                    size="small"
                                    label={`All (${filteredWithoutCategory.length})`}
                                    variant="outlined"
                                    className={`${c.catChip} ${
                                        categoryFilter === 'all' ? c.catChipActive : ''
                                    }`}
                                    onClick={() => setCategoryFilter('all')}
                                />
                                {availableCategories.map(({ category, count }) => (
                                    <InstrumentTooltip
                                        key={category}
                                        placement="top"
                                        infos={{
                                            id: `sis-cat-${category}`,
                                            name: category,
                                            type: 'M20 SIS Category',
                                            blurb: getSisCategoryDescription(category),
                                        }}
                                    >
                                        <Chip
                                            size="small"
                                            label={`${category} (${count})`}
                                            variant="outlined"
                                            className={`${c.catChip} ${
                                                categoryFilter === category ? c.catChipActive : ''
                                            }`}
                                            onClick={() =>
                                                setCategoryFilter((prev) =>
                                                    prev === category ? 'all' : category
                                                )
                                            }
                                        />
                                    </InstrumentTooltip>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className={c.list}>
                    {recordGroup?.loading ? (
                        <div className={c.empty}>Loading group products…</div>
                    ) : groupedVisible.length === 0 ? (
                        <div className={c.empty}>
                            No products in this group match the current filters.
                        </div>
                    ) : (
                        groupedVisible.map(({ category, items: catItems }) => {
                            const catDisplayedItems = getDisplayedItemsForRows(
                                catItems,
                                expandedBuckets
                            )
                            const allCatSelected =
                                catDisplayedItems.length > 0 &&
                                catDisplayedItems.every((i) => selectedUris.has(i.uri))
                            return (
                                <div key={category}>
                                    <div className={c.sectionHeader}>
                                        <span className={c.sectionTitle}>
                                            {category} ({catItems.length})
                                        </span>
                                        {enableCart && (
                                            <Button
                                                size="small"
                                                className={c.sectionAction}
                                                onClick={() =>
                                                    selectItems(catDisplayedItems, !allCatSelected)
                                                }
                                            >
                                                {allCatSelected ? 'Clear' : 'Select category'}
                                            </Button>
                                        )}
                                    </div>
                                    {catItems.map((item) => {
                                        const isActive = item.uri === currentUri
                                        const inCart = cartUris.has(item.uri)
                                        const checked = selectedUris.has(item.uri)
                                        const bucketKey = item.bucketKey || item.uri
                                        const hasInstances =
                                            item.instanceCount > 1 &&
                                            Array.isArray(item.instances) &&
                                            item.instances.length > 1
                                        const isExpanded =
                                            hasInstances && expandedBuckets.has(bucketKey)
                                        const peerFilenames = isExpanded
                                            ? item.instances.map((inst) => inst.filename)
                                            : []
                                        return (
                                            <React.Fragment key={bucketKey}>
                                                <div
                                                    className={`${c.row} ${isActive ? c.rowActive : ''}`}
                                                >
                                                    {enableCart && (
                                                        <Checkbox
                                                            size="small"
                                                            checked={checked}
                                                            onChange={() => toggleUri(item.uri)}
                                                            inputProps={{
                                                                'aria-label': `select ${item.productType} ${item.eye}`,
                                                            }}
                                                        />
                                                    )}
                                                    <div
                                                        className={c.rowMain}
                                                        role="button"
                                                        tabIndex={0}
                                                        onClick={() =>
                                                            recordGroup.switchProduct(item.uri)
                                                        }
                                                        onKeyDown={(e) => {
                                                            if (
                                                                e.key === 'Enter' ||
                                                                e.key === ' '
                                                            ) {
                                                                e.preventDefault()
                                                                recordGroup.switchProduct(item.uri)
                                                            }
                                                        }}
                                                    >
                                                        <div className={c.rowTitleLine}>
                                                            <InstrumentTooltip
                                                                placement="top"
                                                                infos={{
                                                                    id: `pt-${item.productType}`,
                                                                    name: item.productType,
                                                                    fullName: item.shortName,
                                                                    type: item.category,
                                                                    blurb:
                                                                        item.description ||
                                                                        item.shortName,
                                                                }}
                                                            >
                                                                <span
                                                                    className={`${c.codeBadge} ${
                                                                        item.isPrimary
                                                                            ? c.codeBadgePrimary
                                                                            : ''
                                                                    }`}
                                                                >
                                                                    {item.productType}
                                                                </span>
                                                            </InstrumentTooltip>
                                                            {(() => {
                                                                const parts =
                                                                    splitM20FilenameHighlight(
                                                                        item.filename
                                                                    )
                                                                return (
                                                                    <span
                                                                        className={c.titleFilename}
                                                                        title={item.filename}
                                                                    >
                                                                        {parts ? (
                                                                            <>
                                                                                {parts.prefix}
                                                                                <span
                                                                                    className={
                                                                                        c.fnProductType
                                                                                    }
                                                                                >
                                                                                    {
                                                                                        parts.productType
                                                                                    }
                                                                                </span>
                                                                                <span
                                                                                    className={
                                                                                        c.fnGeometry
                                                                                    }
                                                                                >
                                                                                    {parts.geometry}
                                                                                </span>
                                                                                {item.isThumbnail ? (
                                                                                    <span
                                                                                        className={
                                                                                            c.fnThumbnail
                                                                                        }
                                                                                    >
                                                                                        {
                                                                                            parts.thumbnail
                                                                                        }
                                                                                    </span>
                                                                                ) : (
                                                                                    parts.thumbnail
                                                                                )}
                                                                                {parts.suffix}
                                                                            </>
                                                                        ) : (
                                                                            item.filename
                                                                        )}
                                                                    </span>
                                                                )
                                                            })()}
                                                            {item.isThumbnail && (
                                                                <span className={c.subtleTag}>
                                                                    Thumb
                                                                </span>
                                                            )}
                                                            {hasInstances && (
                                                                <InstrumentTooltip
                                                                    placement="top"
                                                                    infos={{
                                                                        id: `inst-${bucketKey}`,
                                                                        name: `${item.instanceCount} matching files`,
                                                                        type: 'M20 SIS §19.3',
                                                                        blurb: `Click to ${
                                                                            isExpanded
                                                                                ? 'hide'
                                                                                : 'expand'
                                                                        } all ${
                                                                            item.instanceCount
                                                                        } files sharing this product type and geometry. Highlighted characters show where filenames differ (e.g. eye, tile, version, downsample, or compression).`,
                                                                    }}
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        className={`${c.instanceToggleBtn} ${
                                                                            isExpanded
                                                                                ? c.instanceToggleBtnActive
                                                                                : ''
                                                                        }`}
                                                                        aria-expanded={isExpanded}
                                                                        aria-label={`${
                                                                            isExpanded
                                                                                ? 'Collapse'
                                                                                : 'Expand'
                                                                        } ${item.instanceCount} instances of ${item.productType}`}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation()
                                                                            toggleBucket(bucketKey)
                                                                        }}
                                                                        onKeyDown={(e) => {
                                                                            if (
                                                                                e.key === 'Enter' ||
                                                                                e.key === ' '
                                                                            ) {
                                                                                e.stopPropagation()
                                                                            }
                                                                        }}
                                                                    >
                                                                        ×{item.instanceCount}
                                                                        {isExpanded ? (
                                                                            <KeyboardArrowDownIcon />
                                                                        ) : (
                                                                            <KeyboardArrowRightIcon />
                                                                        )}
                                                                    </button>
                                                                </InstrumentTooltip>
                                                            )}
                                                            {isActive && (
                                                                <span className={c.viewingTag}>
                                                                    Viewing
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className={c.metaLine}>
                                                            {(() => {
                                                                const desc = item.shortName
                                                                    ? item.shortName
                                                                          .charAt(0)
                                                                          .toUpperCase() +
                                                                      item.shortName.slice(1)
                                                                    : ''
                                                                const geomLabel = getGeometryLabel(
                                                                    item.geometry
                                                                )
                                                                return (
                                                                    <span
                                                                        className={c.shortName}
                                                                        title={`${desc} | ${geomLabel}`}
                                                                    >
                                                                        {desc}
                                                                        <span className={c.metaSep}>
                                                                            {' | '}
                                                                        </span>
                                                                        {geomLabel}
                                                                    </span>
                                                                )
                                                            })()}
                                                            <span className={c.metaTail}>
                                                                {availableEyes.length > 1 && (
                                                                    <span className={c.metaEye}>
                                                                        {item.eye === 'mono'
                                                                            ? 'Mono'
                                                                            : item.eye
                                                                                  .charAt(0)
                                                                                  .toUpperCase() +
                                                                              item.eye.slice(1)}
                                                                    </span>
                                                                )}
                                                                <span className={c.metaSize}>
                                                                    {item.size != null
                                                                        ? humanFileSize(item.size)
                                                                        : '—'}
                                                                </span>
                                                            </span>
                                                        </div>
                                                    </div>
                                                    {enableCart &&
                                                        (inCart ? (
                                                            <span className={c.inCartTag}>
                                                                <CheckCircleOutlineIcon />
                                                                In cart
                                                            </span>
                                                        ) : (
                                                            <Button
                                                                size="small"
                                                                variant="outlined"
                                                                className={c.cartBtn}
                                                                startIcon={
                                                                    <AddShoppingCartIcon fontSize="small" />
                                                                }
                                                                aria-label={`add ${item.productType} to cart`}
                                                                onClick={() =>
                                                                    recordGroup.addItemsToCart(item)
                                                                }
                                                            >
                                                                Cart
                                                            </Button>
                                                        ))}
                                                </div>
                                                {isExpanded && (
                                                    <div
                                                        className={c.instanceList}
                                                        role="region"
                                                        aria-label={`${item.productType} instances`}
                                                    >
                                                        {item.instances.map((inst) => {
                                                            const instActive =
                                                                inst.uri === currentUri
                                                            const instInCart = cartUris.has(
                                                                inst.uri
                                                            )
                                                            const instChecked = selectedUris.has(
                                                                inst.uri
                                                            )
                                                            const diffRuns = splitFilenameByDiff(
                                                                inst.filename,
                                                                peerFilenames
                                                            )
                                                            return (
                                                                <div
                                                                    key={inst.uri}
                                                                    className={`${c.instanceRow} ${
                                                                        instActive
                                                                            ? c.instanceRowActive
                                                                            : ''
                                                                    }`}
                                                                >
                                                                    {enableCart && (
                                                                        <Checkbox
                                                                            size="small"
                                                                            checked={instChecked}
                                                                            onChange={() =>
                                                                                toggleUri(inst.uri)
                                                                            }
                                                                            inputProps={{
                                                                                'aria-label': `select ${inst.filename}`,
                                                                            }}
                                                                        />
                                                                    )}
                                                                    <div
                                                                        className={c.instanceMain}
                                                                        role="button"
                                                                        tabIndex={0}
                                                                        onClick={() =>
                                                                            recordGroup.switchProduct(
                                                                                inst.uri
                                                                            )
                                                                        }
                                                                        onKeyDown={(e) => {
                                                                            if (
                                                                                e.key === 'Enter' ||
                                                                                e.key === ' '
                                                                            ) {
                                                                                e.preventDefault()
                                                                                recordGroup.switchProduct(
                                                                                    inst.uri
                                                                                )
                                                                            }
                                                                        }}
                                                                    >
                                                                        <span
                                                                            className={c.filename}
                                                                            title={inst.filename}
                                                                        >
                                                                            {diffRuns.map(
                                                                                (run, idx) =>
                                                                                    run.diff ? (
                                                                                        <span
                                                                                            key={
                                                                                                idx
                                                                                            }
                                                                                            className={
                                                                                                c.fnDiff
                                                                                            }
                                                                                        >
                                                                                            {
                                                                                                run.text
                                                                                            }
                                                                                        </span>
                                                                                    ) : (
                                                                                        <React.Fragment
                                                                                            key={
                                                                                                idx
                                                                                            }
                                                                                        >
                                                                                            {
                                                                                                run.text
                                                                                            }
                                                                                        </React.Fragment>
                                                                                    )
                                                                            )}
                                                                        </span>
                                                                        {instActive && (
                                                                            <span
                                                                                className={
                                                                                    c.viewingTag
                                                                                }
                                                                            >
                                                                                Viewing
                                                                            </span>
                                                                        )}
                                                                        <span
                                                                            className={c.metaSize}
                                                                        >
                                                                            {inst.size != null
                                                                                ? humanFileSize(
                                                                                      inst.size
                                                                                  )
                                                                                : '—'}
                                                                        </span>
                                                                    </div>
                                                                    {enableCart &&
                                                                        (instInCart ? (
                                                                            <span
                                                                                className={
                                                                                    c.inCartTag
                                                                                }
                                                                            >
                                                                                <CheckCircleOutlineIcon />
                                                                                In cart
                                                                            </span>
                                                                        ) : (
                                                                            <Button
                                                                                size="small"
                                                                                variant="outlined"
                                                                                className={
                                                                                    c.cartBtn
                                                                                }
                                                                                startIcon={
                                                                                    <AddShoppingCartIcon fontSize="small" />
                                                                                }
                                                                                aria-label={`add ${inst.filename} to cart`}
                                                                                onClick={() =>
                                                                                    recordGroup.addItemsToCart(
                                                                                        inst
                                                                                    )
                                                                                }
                                                                            >
                                                                                Cart
                                                                            </Button>
                                                                        ))}
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                )}
                                            </React.Fragment>
                                        )
                                    })}
                                </div>
                            )
                        })
                    )}
                </div>

                {enableCart && (
                    <div className={c.footer} aria-label="group cart actions">
                        <div className={c.footerLeft}>
                            <span>
                                {selectedItems.length > 0
                                    ? `${selectedItems.length} selected`
                                    : 'Select products to stage for cart'}
                            </span>
                            <Button
                                size="small"
                                className={c.footerAction}
                                onClick={() => selectItems(visibleDisplayedItems, true)}
                                disabled={visibleDisplayedItems.length === 0}
                            >
                                Select visible ({visibleDisplayedItems.length})
                            </Button>
                            {selectedItems.length > 0 && (
                                <Button
                                    size="small"
                                    className={c.footerAction}
                                    onClick={() => setSelectedUris(new Set())}
                                >
                                    Clear
                                </Button>
                            )}
                        </div>
                        <Button
                            size="small"
                            variant="contained"
                            color="primary"
                            className={c.batchAddBtn}
                            startIcon={<AddShoppingCartIcon fontSize="small" />}
                            aria-label="add selected group products to cart"
                            disabled={selectedNewCount === 0}
                            onClick={handleBatchAdd}
                        >
                            {selectedNewCount > 0
                                ? `Add ${selectedNewCount} to cart`
                                : selectedUris.size > 0
                                  ? 'Already in cart'
                                  : 'Add selected to cart'}
                        </Button>
                    </div>
                )}
            </div>
        </div>
    )
}

ProductGroup.propTypes = {
    recordData: PropTypes.object.isRequired,
}

export default ProductGroup
