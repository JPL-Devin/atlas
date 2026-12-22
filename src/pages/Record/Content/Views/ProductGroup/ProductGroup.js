import React, { useMemo, useState } from 'react'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'

import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import ClearIcon from '@mui/icons-material/Clear'
import SearchIcon from '@mui/icons-material/Search'

import { getAppConfig } from '../../../../../core/appConfig'
import { humanFileSize } from '../../../../../core/utils'
import {
    SIS_CATEGORY_ORDER,
    getGeometryDescription,
    getGeometryLabel,
    groupAndDeduplicateProducts,
} from '../../../../../core/recordGroups'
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
    },
    groupMeta: {
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey600,
        fontFamily: 'monospace',
        whiteSpace: 'nowrap',
    },
    filterRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        flexWrap: 'wrap',
    },
    pillGroup: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        flexWrap: 'wrap',
    },
    pillLabel: {
        fontSize: '11px',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        color: theme.palette.swatches.grey.grey600,
        marginRight: '2px',
    },
    pillBtn: {
        minWidth: 0,
        height: '24px',
        padding: '0 8px',
        fontSize: '11px',
        textTransform: 'capitalize',
        borderRadius: '2px',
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
        '& .MuiFormControlLabel-label': {
            fontSize: '12px',
            color: theme.palette.swatches.grey.grey700,
        },
    },
    catRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        flexWrap: 'wrap',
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
        flexWrap: 'wrap',
    },
    codeBadge: {
        fontFamily: 'monospace',
        fontWeight: 700,
        fontSize: '12px',
        padding: '1px 6px',
        borderRadius: '2px',
        background: theme.palette.swatches.grey.grey150 || theme.palette.swatches.grey.grey200,
        color: theme.palette.swatches.grey.grey900,
    },
    codeBadgePrimary: {
        background: theme.palette.swatches.blue.blue50,
        color: theme.palette.accent.secondary,
    },
    shortName: {
        fontSize: '13px',
        fontWeight: 500,
        color: theme.palette.text.primary,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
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
    metaLine: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey600,
        minWidth: 0,
    },
    metaEye: {
        width: '44px',
        flexShrink: 0,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    metaGeom: {
        width: '66px',
        flexShrink: 0,
        whiteSpace: 'nowrap',
        textDecoration: 'underline dotted',
        textUnderlineOffset: '2px',
    },
    metaSize: {
        width: '64px',
        flexShrink: 0,
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
    },
    filename: {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey500,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        flex: 1,
        minWidth: 0,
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

const ProductGroup = ({ recordData }) => {
    const c = useStyles()
    const recordGroup = useRecordGroup()
    const enableCart = getAppConfig().enableCart

    const items = useMemo(() => recordGroup?.items || [], [recordGroup?.items])
    const currentUri = recordGroup?.currentUri
    const currentItem = recordGroup?.currentItem
    const availableEyes = recordGroup?.availableEyes || []
    const availableGeometries = recordGroup?.availableGeometries || []
    const cartUris = useMemo(() => recordGroup?.cartUris || new Set(), [recordGroup?.cartUris])

    const [search, setSearch] = useState('')
    const [eyeFilter, setEyeFilter] = useState('all')
    const [geomFilter, setGeomFilter] = useState('all')
    const [categoryFilter, setCategoryFilter] = useState('all')
    const [includeThumbnails, setIncludeThumbnails] = useState(Boolean(currentItem?.isThumbnail))
    const [selectedUris, setSelectedUris] = useState(() => new Set())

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
            <PanelHeader recordData={recordData} />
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
                            <Tooltip title={`gather.ancillary.group_id: ${recordGroup.groupId}`} arrow>
                                <span className={c.groupMeta}>
                                    {visibleItems.length} shown · {recordGroup.totalHits} in group
                                </span>
                            </Tooltip>
                        )}
                    </div>

                    <div className={c.filterRow}>
                        {availableEyes.length > 1 && (
                            <div className={c.pillGroup} role="group" aria-label="filter by eye">
                                <span className={c.pillLabel}>Eye</span>
                                {['all', ...availableEyes].map((eye) => (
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
                                ))}
                            </div>
                        )}

                        {availableGeometries.length > 1 && (
                            <div
                                className={c.pillGroup}
                                role="group"
                                aria-label="filter by geometry"
                            >
                                <span className={c.pillLabel}>Geom</span>
                                {['all', ...availableGeometries].map((geom) => {
                                    const desc =
                                        geom === 'all'
                                            ? 'Show all geometric projections'
                                            : getGeometryDescription(geom)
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
                                            {geom === 'all' ? 'All' : getGeometryLabel(geom)}
                                        </Button>
                                    )
                                    return desc ? (
                                        <Tooltip key={geom} title={desc} arrow>
                                            {btn}
                                        </Tooltip>
                                    ) : (
                                        btn
                                    )
                                })}
                            </div>
                        )}

                        {thumbnailCount > 0 && (
                            <FormControlLabel
                                className={c.thumbToggle}
                                control={
                                    <Checkbox
                                        size="small"
                                        checked={includeThumbnails}
                                        onChange={(e) => setIncludeThumbnails(e.target.checked)}
                                        inputProps={{ 'aria-label': 'show thumbnails' }}
                                    />
                                }
                                label={`Thumbnails (${thumbnailCount})`}
                            />
                        )}
                    </div>

                    {availableCategories.length > 1 && (
                        <div className={c.catRow} role="group" aria-label="filter by SIS category">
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
                                <Chip
                                    key={category}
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
                            ))}
                        </div>
                    )}
                </div>

                <div className={c.list}>
                    {groupedVisible.length === 0 ? (
                        <div className={c.empty}>
                            No products in this group match the current filters.
                        </div>
                    ) : (
                        groupedVisible.map(({ category, items: catItems }) => {
                            const allCatSelected = catItems.every((i) => selectedUris.has(i.uri))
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
                                                    selectItems(catItems, !allCatSelected)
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
                                        return (
                                            <div
                                                key={item.uri}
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
                                                        if (e.key === 'Enter' || e.key === ' ') {
                                                            e.preventDefault()
                                                            recordGroup.switchProduct(item.uri)
                                                        }
                                                    }}
                                                >
                                                    <div className={c.rowTitleLine}>
                                                        <Tooltip
                                                            title={
                                                                item.description || item.shortName
                                                            }
                                                            arrow
                                                            placement="top-start"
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
                                                        </Tooltip>
                                                        <Tooltip
                                                            title={
                                                                item.description || item.shortName
                                                            }
                                                            arrow
                                                            placement="top-start"
                                                        >
                                                            <span className={c.shortName}>
                                                                {item.shortName}
                                                            </span>
                                                        </Tooltip>
                                                        {item.isThumbnail && (
                                                            <span className={c.subtleTag}>
                                                                Thumb
                                                            </span>
                                                        )}
                                                        {item.instanceCount > 1 && (
                                                            <Tooltip
                                                                title={`Showing best of ${item.instanceCount} matching files (tiles/versions) in this group per M20 SIS §19.3`}
                                                                arrow
                                                            >
                                                                <span className={c.subtleTag}>
                                                                    ×{item.instanceCount}
                                                                </span>
                                                            </Tooltip>
                                                        )}
                                                        {isActive && (
                                                            <span className={c.viewingTag}>
                                                                Viewing
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className={c.metaLine}>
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
                                                        <Tooltip
                                                            title={
                                                                getGeometryDescription(
                                                                    item.geometry
                                                                ) || getGeometryLabel(item.geometry)
                                                            }
                                                            arrow
                                                        >
                                                            <span className={c.metaGeom}>
                                                                {getGeometryLabel(item.geometry)}
                                                            </span>
                                                        </Tooltip>
                                                        <span className={c.metaSize}>
                                                            {item.size != null
                                                                ? humanFileSize(item.size)
                                                                : '—'}
                                                        </span>
                                                        <span
                                                            className={c.filename}
                                                            title={item.filename}
                                                        >
                                                            {item.filename}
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
                                {selectedUris.size > 0
                                    ? `${selectedUris.size} selected`
                                    : 'Select products to stage for cart'}
                            </span>
                            <Button
                                size="small"
                                className={c.footerAction}
                                onClick={() => selectItems(visibleItems, true)}
                                disabled={visibleItems.length === 0}
                            >
                                Select visible ({visibleItems.length})
                            </Button>
                            {selectedUris.size > 0 && (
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
