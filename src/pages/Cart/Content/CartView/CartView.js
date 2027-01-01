import React, { useLayoutEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useSelector, useDispatch } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import { makeStyles } from '@mui/styles'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'

import CheckIcon from '@mui/icons-material/Check'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import PageviewIcon from '@mui/icons-material/Pageview'
import RemoveShoppingCartOutlinedIcon from '@mui/icons-material/RemoveShoppingCartOutlined'

import { getAppConfig } from '../../../../core/appConfig'
import { compareCartAddedAt } from '../../../../core/cartStorage'
import { HASH_PATHS, AVAILABLE_URI_SIZES } from '../../../../core/constants'
import { regexSearchPath } from '../../../../core/regexSearch'
import { getPublicUrl } from '../../../../core/runtimeConfig'
import { checkItemInCart, retryFolderEstimate, setModal, setRecordData, setSnackBarText } from '../../../../core/redux/actions/actions'
import { cartEntryIdentity } from '../../../../core/downloaders/downloadHistory'
import { archiveDownloadUrl, archiveFilename } from '../../../../core/downloaders/archiveLayout'
import { getPDSUrl, humanFileSize, copyToClipboard } from '../../../../core/utils.js'

import ContextMenu, {
    useContextMenu,
    buildRecordMenuItems,
    archiveExplorerMenuItem,
    isModifiedClick,
    recordPageUrl,
} from '../../../../components/ContextMenu/ContextMenu'
import CartEntryType, { cartEntryTypes, getCartEntryType } from '../CartEntryType'
import { cartEntryDisplay } from '../cartEntryDisplay'
import {
    savedCartRegex,
    savedCartSearch,
    savedCartSearchUrl,
} from '../cartEntryNavigation'
import { cardBarBackground, cardBarDivider } from '../cardBarColors'
import CartItemDetails from './CartItemDetails'

const cartRenderLimit = 40
const cartPagingThreshold = 200
const cartSortKey = 'atlas-cart-sort'
const listInset = 12
const cardBorderWidth = 1
const cardBarInset = 5
const desktopRailWidth = 80
const mobileRailWidth = 56
const mobileBodyInset = 3
const mobileRailTrack = mobileRailWidth + cardBarInset + mobileBodyInset
const barDividerShadow = (theme) => `inset 0 -1px ${cardBarDivider(theme)}`

const useStyles = makeStyles((theme) => ({
    CartView: {
        minWidth: 0, minHeight: 0, flex: 1, display: 'flex', flexDirection: 'column',
        background: theme.palette.swatches.grey.grey50, border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRadius: 8, overflow: 'hidden', boxShadow: theme.shadows[1],
        [theme.breakpoints.down('lg')]: {
            '@media (max-height: 500px)': { flex: '0 0 auto', overflow: 'visible' },
        },
        // On phones the header scrolls away with the list, so the list is not squeezed between two fixed blocks.
        [theme.breakpoints.down('sm')]: {
            '@media (min-height: 500.02px)': { overflowY: 'auto' },
        },
    },
    head: {
        padding: `10px ${listInset + cardBorderWidth}px 12px`, borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`, background: 'white',
    },
    headingRow: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6,
    },
    heading: { fontSize: 18, fontWeight: 'bold', margin: 0 },
    headerActions: { display: 'flex', gap: 6, flexShrink: 0 },
    headerAction: {
        'color': theme.palette.accent.secondary,
        'border': `1px solid ${theme.palette.swatches.grey.grey300}`,
        'borderRadius': 5,
        'whiteSpace': 'nowrap',
        '& svg': { display: 'none' },
        '@media (pointer: coarse)': { minWidth: 44, minHeight: 44 },
        [theme.breakpoints.down('sm')]: {
            'minWidth': 36, 'height': 32, 'padding': 4,
            '& span': { display: 'none' },
            '& svg': { display: 'block' },
        },
    },
    toolbar: {
        display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '6px 10px',
        [theme.breakpoints.down('sm')]: { flexDirection: 'column', alignItems: 'stretch', rowGap: 10 },
    },
    controls: {
        display: 'grid', gridTemplateColumns: `${desktopRailWidth}px minmax(0, 1fr)`, alignItems: 'center', columnGap: cardBarInset,
        [theme.breakpoints.down('sm')]: {
            gridTemplateColumns: `${mobileRailWidth}px minmax(0, 1fr)`,
            paddingInlineStart: cardBarInset, columnGap: 2 * mobileBodyInset,
        },
    },
    selection: {
        'display': 'flex', 'alignItems': 'center', 'flexWrap': 'wrap', 'gap': 6,
        '& output': { maxWidth: '100%', boxSizing: 'border-box', color: theme.palette.accent.secondary, background: theme.palette.swatches.blue.blue50, borderRadius: 12, padding: '2px 7px', fontSize: 12, fontWeight: 'bold' },
    },
    masterLabel: { display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', whiteSpace: 'nowrap', fontSize: 13 },
    sortControl: {
        'position': 'relative',
        '& svg': {
            position: 'absolute', insetInlineEnd: 4, top: '50%', transform: 'translateY(-50%)',
            fontSize: 12, color: theme.palette.accent.secondary, pointerEvents: 'none',
            [theme.breakpoints.down('sm')]: { insetInlineEnd: 2, fontSize: 10 },
        },
    },
    sort: {
        'appearance': 'none', 'display': 'block', 'width': '100%', 'boxSizing': 'border-box', 'minHeight': 28,
        'border': `1px solid ${theme.palette.swatches.grey.grey300}`, 'borderRadius': 5,
        'padding': '0 18px 0 6px', 'textAlign': 'center', 'color': theme.palette.accent.secondary, 'background': 'white',
        'font': 'inherit', 'fontSize': 13,
        '&:focus-visible': { outline: `2px solid ${theme.palette.accent.secondary}`, outlineOffset: 1 },
        '@media (pointer: coarse)': { minHeight: 44 },
        [theme.breakpoints.down('sm')]: { fontSize: 11, padding: '0 12px 0 3px' },
    },
    filters: {
        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 5, marginInlineStart: 'auto',
        [theme.breakpoints.down('sm')]: { justifyContent: 'flex-start', marginInlineStart: 0 },
    },
    filter: {
        'minWidth': 0, 'height': 26, 'gap': 4, 'padding': '2px 6px', 'fontSize': 13, 'lineHeight': 1.5, 'textTransform': 'none',
        'color': 'var(--type-ink)', 'background': 'var(--type-fill)', 'border': '1px solid transparent',
        '&:hover, &[aria-pressed=true]': { background: 'var(--type-fill)', borderColor: 'var(--type-ink)' },
        '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.accent.secondary}`, outlineOffset: 1 },
        '& svg': { fontSize: 14, flexShrink: 0 },
        '& span': { fontVariantNumeric: 'tabular-nums' },
        '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 },
    },
    clearFilters: {
        'minWidth': 0, 'height': 26, 'padding': '2px 6px', 'textTransform': 'none', 'color': theme.palette.accent.secondary,
        '&:disabled': { display: 'none' },
        [theme.breakpoints.down('sm')]: { order: 1 },
        '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 },
    },
    content: {
        flex: 1, minHeight: 0, overflow: 'auto', padding: listInset, paddingBottom: 16,
        [theme.breakpoints.down('lg')]: {
            '@media (max-height: 500px)': { flex: '0 0 auto', overflow: 'visible' },
        },
        [theme.breakpoints.down('sm')]: { flex: '0 0 auto', overflow: 'visible' },
    },
    list: { display: 'grid', gap: 8 },
    card: {
        'minWidth': 0, 'display': 'grid', 'gridTemplateColumns': `${desktopRailWidth}px minmax(0,1fr)`, 'minHeight': desktopRailWidth,
        'border': `${cardBorderWidth}px solid ${theme.palette.swatches.grey.grey200}`,
        'borderRadius': 6, 'background': 'white', 'color': theme.palette.text.primary,
        [theme.breakpoints.down('sm')]: { gridTemplateColumns: `${mobileRailTrack}px minmax(0,1fr)`, minHeight: 0, containerType: 'inline-size' },
        '&[data-selected=true] $bar': { boxShadow: `inset 3px 0 ${theme.palette.accent.main}, ${barDividerShadow(theme)}` },
    },
    embedded: { border: 0 },
    rowContent: {
        minWidth: 0, containerType: 'inline-size', display: 'flex', flexDirection: 'column',
        [theme.breakpoints.down('sm')]: { display: 'contents', containerType: 'normal' },
    },
    rail: {
        'position': 'relative', 'display': 'grid', 'placeItems': 'center',
        'borderRadius': '5px 0 0 5px', 'overflow': 'hidden',
        '& svg': { fontSize: 24 },
        '& img': { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' },
        [theme.breakpoints.down('sm')]: {
            gridArea: '2 / 1', width: mobileRailWidth, height: mobileRailWidth, alignSelf: 'start',
            margin: `4px 0 4px ${cardBarInset}px`, borderRadius: 4,
        },
    },
    bar: {
        display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto', alignItems: 'center', gap: 5,
        padding: `0 ${cardBarInset}px`, borderRadius: '0 5px 0 0', background: cardBarBackground(theme),
        boxShadow: barDividerShadow(theme),
        '@container (max-width: 350px)': { minHeight: 40 },
        [theme.breakpoints.down('sm')]: { gridArea: '1 / 1 / 2 / -1', borderRadius: '5px 5px 0 0' },
    },
    readOnlyBar: { display: 'flex', minHeight: 28, paddingInline: 8 },
    compactBar: { gridTemplateColumns: 'minmax(0,1fr) auto' },
    embeddedBar: { background: 'transparent', boxShadow: 'none', '& $itemBadges': { flexWrap: 'wrap' } },
    itemBadges: {
        'display': 'flex', 'alignItems': 'center', 'gap': 5, 'minWidth': 0,
        '@container (max-width: 350px)': { flexWrap: 'wrap' },
        '& > :first-child': { flexShrink: 0, whiteSpace: 'nowrap' },
    },
    itemBadgePair: {
        'display': 'flex', 'alignItems': 'center', 'gap': 5, 'maxWidth': '100%', 'whiteSpace': 'normal',
        '& > :first-child': { flexShrink: 0, whiteSpace: 'nowrap' },
    },
    checkbox: {
        width: 28, height: 28, flexShrink: 0, padding: 4, color: theme.palette.swatches.grey.grey600,
        '&.Mui-checked, &.MuiCheckbox-indeterminate': { color: theme.palette.accent.secondary },
        '@media (pointer: coarse)': { width: 44, height: 44 },
    },
    body: {
        'display': 'grid', 'flex': 1, 'alignItems': 'center', 'alignContent': 'center', 'gap': '2px 6px', 'padding': '5px 8px',
        'gridTemplate': '"title metrics" 20px "detail metrics" 20px / minmax(0,1fr) auto',
        '@container (max-width: 230px)': {
            'gridTemplate': '"title" 20px "detail" 20px "metrics" auto / minmax(0,1fr)',
        },
        [theme.breakpoints.down('sm')]: { gridArea: '2 / 2', minWidth: 0, padding: `4px 8px 4px ${mobileBodyInset}px` },
        '@media (max-width: 360px)': { gridTemplate: '"title" 20px "detail" 20px "metrics" auto / minmax(0,1fr)' },
    },
    bodyWithCheckbox: {
        gridTemplate: '"check title metrics" 20px "check detail metrics" 20px / auto minmax(0,1fr) auto',
        '@media (max-width: 360px)': {
            gridTemplate: '"title title" 20px "check detail" 20px "check metrics" auto / auto minmax(0,1fr)',
        },
    },
    bodyCheckbox: { gridArea: 'check' },
    embeddedBody: {
        gridTemplate: '"title" 20px "detail" 20px / minmax(0,1fr)',
    },
    title: {
        gridArea: 'title', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0, fontSize: 14,
    },
    directoryCopyChip: {
        display: 'inline-block',
        verticalAlign: 'middle',
        borderRadius: 3,
        marginLeft: 8,
        padding: '1px 5px',
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: '.5px',
        lineHeight: '14px',
        height: 'fit-content',
    },
    directoryCopyChipPds3: {
        background: '#e7e7e7',
        color: '#444',
    },
    directoryCopyChipPds4: {
        background: '#dfe9fb',
        color: '#1c4fa8',
    },
    detail: {
        'gridArea': 'detail', 'display': 'flex', 'alignItems': 'center', 'gap': 6, 'minWidth': 0,
        '& code': { color: theme.palette.swatches.grey.grey600, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    },
    metrics: {
        'gridArea': 'metrics', 'alignSelf': 'stretch', 'display': 'grid', 'gridTemplateRows': '1fr 1fr',
        'gridTemplateColumns': 'minmax(0,1fr)', 'alignItems': 'center', 'justifyItems': 'end', 'gap': 2, 'whiteSpace': 'nowrap',
        'color': theme.palette.swatches.grey.grey600, 'fontSize': 12, 'fontVariantNumeric': 'tabular-nums',
        '& > *': { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' },
        '& strong': { color: theme.palette.text.primary, fontSize: 13 },
    },
    downloaded: {
        display: 'inline-flex', minWidth: 0, alignItems: 'center', gap: 3, borderRadius: 4, padding: '1px 4px',
        color: theme.palette.swatches.grey.grey600, background: theme.palette.swatches.grey.grey150, fontSize: 12, whiteSpace: 'nowrap',
        '& svg': { fontSize: 13, flexShrink: 0 },
        '@container (max-width: 300px)': { '& $downloadedText': { display: 'none' } },
        [theme.breakpoints.down('sm')]: {
            fontSize: 11, gap: 2, padding: '1px 3px',
            '& $downloadDate': { display: 'none' },
        },
    },
    downloadDate: {},
    downloadedText: { overflow: 'hidden', textOverflow: 'ellipsis' },
    actions: {
        'display': 'flex', 'alignItems': 'center',
        '& button, & a': { width: 28, height: 28, padding: 4, color: theme.palette.accent.secondary },
        '@media (pointer: coarse)': { '& button, & a': { width: 44, height: 44 } },
        '@container (max-width: 255px)': { gridColumn: '1 / -1', justifySelf: 'end' },
        '@container (max-width: 380px)': {
            '@media (pointer: coarse)': { gridColumn: '1 / -1', justifySelf: 'end' },
        },
        '& svg': { fontSize: 17 },
        '& button[aria-label="remove from cart"]': { color: theme.palette.swatches.grey.grey600 },
        '& button:hover, & a:hover': { background: theme.palette.swatches.blue.blue50, color: theme.palette.accent.secondary },
        '& button[aria-label="remove from cart"]:hover, & button[aria-label="remove from cart"]:focus-visible': {
            color: theme.palette.error.dark, background: theme.palette.error.light + '22',
        },
    },
    emptyContainer: { padding: theme.spacing(4), textAlign: 'center' },
    emptyMessage: { fontSize: 20, marginBottom: theme.spacing(1) },
    emptyButtons: { display: 'flex', gap: 6, justifyContent: 'center' },
    button1: { height: 30 },
}))

const CartView = ({ badgeDates, filters, setFilters }) => {
    const c = useStyles()
    const compact = useMediaQuery((theme) => theme.breakpoints.down('sm'))
    const dispatch = useDispatch()
    const stored = useSelector((state) => state.get('cart'))
    const [sort, setSort] = useState(() => {
        try {
            return window.localStorage.getItem(cartSortKey) === 'oldest' ? 'oldest' : 'newest'
        } catch {
            return 'newest'
        }
    })
    const [renderLimit, setRenderLimit] = useState(cartRenderLimit)
    const [pageStart, setPageStart] = useState(0)
    const nextFocus = useRef(null)
    const list = useRef(null)
    const master = useRef(null)
    useLayoutEffect(() => {
        if (nextFocus.current != null) {
            list.current?.querySelector(`[cart-index="${nextFocus.current}"] input[type="checkbox"]`)?.focus()
            nextFocus.current = null
        }
    }, [renderLimit, pageStart])
    const cart = stored.toJS()
    const typeCounts = new Map()
    cart.forEach(({ type }) => typeCounts.set(type, (typeCounts.get(type) || 0) + 1))
    const activeFilters = filters.filter((type) => typeCounts.has(type))
    const visible = cart.map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => !activeFilters.length || activeFilters.includes(entry.type))
        .sort((a, b) => sort === 'oldest' ? compareCartAddedAt(a, b) : compareCartAddedAt(b, a))
    const paged = visible.length > cartPagingThreshold
    const start = paged ? Math.min(pageStart, Math.floor((visible.length - 1) / cartRenderLimit) * cartRenderLimit) : 0
    const end = Math.min(paged ? start + cartRenderLimit : renderLimit, visible.length)
    const goToPage = (index) => {
        nextFocus.current = visible[index].index
        setPageStart(index)
    }
    const checked = cart.filter((entry) => entry.checked).length
    const visibleChecked = visible.filter(({ entry }) => entry.checked).length
    const hiddenChecked = checked - visibleChecked
    const allVisibleChecked = visible.length > 0 && visibleChecked === visible.length
    const partiallyChecked = visibleChecked > 0 && !allVisibleChecked
    const selectVisible = (on) => dispatch(checkItemInCart(
        activeFilters.length ? visible.map(({ index }) => index) : 'all', on
    ))
    const changeSort = (event) => {
        const order = event.target.value
        setSort(order)
        setRenderLimit(cartRenderLimit)
        setPageStart(0)
        list.current?.parentElement?.scrollTo(0, 0)
        try {
            window.localStorage.setItem(cartSortKey, order)
        } catch {
            return
        }
    }

    return (
        <div className={`${c.CartView} fade-in`}>
            {cart.length > 0 && <div className={c.head} data-cart-header>
                <div className={c.headingRow}>
                    <h3 className={c.heading}>Cart items</h3>
                    <div className={c.headerActions} role="group" aria-label="Cart actions">
                        <Tooltip title="Remove selected items" arrow>
                            <Button className={c.headerAction} variant="outlined" size="small" aria-label="Remove selected items"
                                onClick={() => dispatch(setModal('removeFromCart', { type: 'selected', index: 'checked' }))}>
                                <DeleteOutlineIcon fontSize="small" /><span>Remove selected items</span>
                            </Button>
                        </Tooltip>
                        <Tooltip title="Empty cart" arrow>
                            <Button className={c.headerAction} variant="outlined" size="small" aria-label="Empty cart"
                                onClick={() => dispatch(setModal('removeFromCart', { type: 'all', index: 'all' }))}>
                                <RemoveShoppingCartOutlinedIcon fontSize="small" /><span>Empty cart</span>
                            </Button>
                        </Tooltip>
                    </div>
                </div>
                <div className={c.toolbar}>
                    <div className={c.controls}>
                        <div className={c.sortControl}>
                            <select className={c.sort} aria-label="Sort cart by time added"
                                title={sort === 'newest' ? 'Newest first' : 'Oldest first'} value={sort} onChange={changeSort}>
                                <option value="newest">Newest</option>
                                <option value="oldest">Oldest</option>
                            </select>
                            <ExpandMoreIcon />
                        </div>
                        <div className={c.selection}>
                            <label className={c.masterLabel} htmlFor="cart-select-visible">
                                <Checkbox
                                    id="cart-select-visible"
                                    className={c.checkbox}
                                    size="small"
                                    checked={allVisibleChecked}
                                    indeterminate={partiallyChecked}
                                    inputRef={(input) => {
                                        master.current = input
                                        if (input) { input.indeterminate = partiallyChecked }
                                    }}
                                    inputProps={{ 'aria-checked': partiallyChecked ? 'mixed' : undefined }}
                                    onChange={() => selectVisible(!allVisibleChecked)}
                                />
                                {activeFilters.length ? 'Select all matching items' : 'Select all items'}
                            </label>
                            <output aria-live="polite">{checked} of {cart.length} selected{hiddenChecked > 0 && ` · ${hiddenChecked} hidden`}</output>
                        </div>
                    </div>
                    <div className={c.filters} role="group" aria-label="Item types">
                        <Button className={c.clearFilters} size="small" disabled={!activeFilters.length} aria-label="Clear item type filters" onClick={() => {
                            master.current?.focus()
                            setFilters([])
                            setRenderLimit(cartRenderLimit)
                            setPageStart(0)
                        }}>Clear</Button>
                        {cartEntryTypes.filter((type) => typeCounts.has(type)).map((type) => {
                            const [label, Icon, color, background] = getCartEntryType(type)
                            const pressed = activeFilters.includes(type)
                            return <Button
                                key={type}
                                className={c.filter}
                                size="small"
                                aria-pressed={pressed}
                                style={{ '--type-ink': color, '--type-fill': background }}
                                onClick={() => {
                                    setFilters(pressed ? activeFilters.filter((value) => value !== type) : [...activeFilters, type])
                                    setRenderLimit(cartRenderLimit)
                                    setPageStart(0)
                                }}
                            >
                                {pressed ? <CheckIcon /> : <Icon />}{label} <span>{typeCounts.get(type)}</span>
                            </Button>
                        })}
                    </div>
                </div>
            </div>}
            <div className={c.content} id="CartViewContent" hidden={!cart.length}>
                <div ref={list} className={c.list}>
                    {visible.slice(start, end).map(({ entry, index }) => {
                        const identity = cartEntryIdentity(entry)
                        return <CartRow key={`${identity}:${index}`} index={index} data={entry} downloaded={badgeDates.get(identity)} compact={compact} />
                    })}
                    {visible.length > cartRenderLimit && <Typography role="status" variant="caption">
                        Showing {paged ? `${start + 1}–${end}` : end} of {visible.length} items
                    </Typography>}
                    {paged && <div role="group" aria-label="Cart pages">
                        <Button disabled={!start} onClick={() => goToPage(start - cartRenderLimit)} sx={{ color: 'accent.secondary', minHeight: 44 }}>Previous items</Button>
                        <Button disabled={end === visible.length} onClick={() => goToPage(end)} sx={{ color: 'accent.secondary', minHeight: 44 }}>Next items</Button>
                    </div>}
                    {!paged && visible.length > renderLimit && <Button onClick={() => {
                        nextFocus.current = visible[renderLimit].index
                        setRenderLimit(renderLimit + cartRenderLimit)
                    }}
                        variant="outlined" sx={{ color: 'accent.secondary', minHeight: 44 }}>
                        Show more cart items ({renderLimit} of {visible.length} shown)
                    </Button>}
                </div>
            </div>
            {!cart.length && (
                <div className={c.emptyContainer}>
                    <Typography className={c.emptyMessage} component="h3" id="cart-empty-heading" tabIndex={-1}>Your Cart&apos;s Empty</Typography>
                    <p>Add products from Image Search or Archive Explorer.</p>
                    <div className={c.emptyButtons}>
                        <Button className={c.button1} variant="contained" aria-label="search images button" size="small" component={Link} to={HASH_PATHS.search}>Search Images</Button>
                        <Button className={c.button1} variant="outlined" color="inherit" size="small" component={Link} to={HASH_PATHS.fileExplorer}>Archive Explorer</Button>
                    </div>
                </div>
            )}
        </div>
    )
}

export const CartRow = ({ index, data, downloaded, compact = false, readOnly = false, embedded = false, heading = 'h4', typeBadgeSuffix, badges }) => {
    const Heading = heading
    const c = useStyles()
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu()
    const [failedPreviews, setFailedPreviews] = useState([])
    const [details, setDetails] = useState(null)
    const [estimating, setEstimating] = useState(false)
    const remove = () => dispatch(setModal('removeFromCart', { type: 'single', index }))
    const { type, item } = data
    const { title: name, detail, full, pdsStandard } = cartEntryDisplay(type, item)
    const { uri, release_id: releaseId, related } = item
    const isProduct = type === 'image' || type === 'file'

    let open
    let menuItems
    if (!readOnly && isProduct) {
        const recordUri = type === 'file' ? related?.uri || uri : uri
        const directFile = type === 'file' && /\.(?:xml|lbl)$/i.test(archiveFilename(uri) ?? '') &&
            archiveDownloadUrl(uri, releaseId)
        if (directFile) {
            open = { label: 'Open file in new tab', href: directFile, external: true }
        } else if (recordUri) {
            open = {
                label: 'Open record',
                href: recordPageUrl(recordUri),
                onClick: (event) => {
                    if (isModifiedClick(event)) {return}
                    event.preventDefault()
                    dispatch(setRecordData({}))
                    navigate(`${HASH_PATHS.record}?uri=${recordUri}`, {
                        state: { recordSource: 'cart' },
                    })
                },
            }
        }
        const parent = uri?.slice(0, uri.lastIndexOf('/') + 1)
        const folder = archiveExplorerMenuItem(dispatch, navigate, parent)
        menuItems = buildRecordMenuItems({
            sourceUri: uri,
            recordUri,
            labelUri: type === 'image' ? related?.label?.uri : null,
            browseUri: type === 'image' ? related?.browse?.uri : null,
            releaseId,
            dispatch,
            navigate,
            openInNewTab: Boolean(recordUri),
        })
        if (folder) {menuItems.unshift({ ...folder, label: 'Open containing folder in Archive Explorer' })}
    } else if (!readOnly && type === 'directory') {
        const folder = archiveExplorerMenuItem(dispatch, navigate, uri)
        if (folder) {
            open = {
                ...folder,
                label: 'Open folder in Archive Explorer',
                onClick: (event) => {
                    if (folder.href && isModifiedClick(event)) {return}
                    if (folder.href) {event.preventDefault()}
                    folder.onClick()
                },
            }
        }
        menuItems = uri ? [
            {
                label: 'Copy name',
                icon: 'copy',
                copyValue: name,
                onClick: () => {
                    copyToClipboard(name)
                    dispatch(setSnackBarText('Copied name to clipboard!', 'success'))
                },
            },
            {
                label: 'Copy URI',
                icon: 'copy',
                onClick: () => {
                    copyToClipboard(uri)
                    dispatch(setSnackBarText('Copied URI to clipboard!', 'success'))
                },
            },
            folder,
        ].filter(Boolean) : []
    } else if (!readOnly) {
        const regex = type === 'regex' && savedCartRegex(item.query)
        const search = type === 'query' && savedCartSearch(item)
        if (regex && getAppConfig().enableArchiveExplorer) {
            const path = regexSearchPath({ ...regex, ...item.regexDraft, scope: item.scope, fromCart: true })
            open = {
                label: 'Open regex',
                href: getPublicUrl() + path,
                onClick: (event) => {
                    if (isModifiedClick(event)) {return}
                    event.preventDefault()
                    navigate(path)
                },
            }
        } else if (search) {
            const href = savedCartSearchUrl(search)
            open = {
                label: 'Open query in Search',
                href: href || undefined,
                onClick: (event) => {
                    if (href && isModifiedClick(event)) {return}
                    if (href) {event.preventDefault()}
                    navigate(HASH_PATHS.search, { state: { cartSearch: search } })
                },
            }
        }
        const serializeQuery = () => JSON.stringify(item.query, null, 1)
        menuItems = [{
            label: 'Copy query',
            icon: 'copy',
            copyValue: details ? serializeQuery() : undefined,
            onClick: () => {
                copyToClipboard(serializeQuery())
                dispatch(setSnackBarText('Copied query to clipboard!', 'success'))
            },
        }]
    }
    const OpenIcon = open?.external ? OpenInNewIcon : PageviewIcon
    const detailActions = details ? menuItems.filter((action) => ['archive', 'open', 'copy'].includes(action.icon) &&
        (action.icon !== 'copy' || typeof action.copyValue === 'string') && action.onClick !== open?.onClick) : []

    const [, TypeIcon, typeColor, typeBackground] = getCartEntryType(type)
    const source = related?.src
    const count = source?.count ?? (isProduct ? 1 : item.total)
    const size = source?.value ?? source?.size ?? item.size
    const fileCount = count == null ? 'Files unknown' : `${count.toLocaleString()} ${count === 1 ? 'file' : 'files'}`
    const compactCount = count >= 1000000 ? `${count.toLocaleString(undefined, { notation: 'compact', maximumFractionDigits: 1 })} files` : fileCount
    const browse = related?.browse?.uri
    const storedPreviews = (item.images || [])
        .filter((value) => value && !value.startsWith('null') && !value.startsWith('undefined'))
        .map((value) => getPDSUrl(value, null, AVAILABLE_URI_SIZES.sm))
    const browsePreviews = isProduct && browse
        ? [getPDSUrl(browse, releaseId, AVAILABLE_URI_SIZES.sm), getPDSUrl(browse, releaseId)]
        : []
    const preview = [...browsePreviews, ...storedPreviews].find((url) => url && !failedPreviews.includes(url))
    const downloadDate = downloaded && new Date(downloaded).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    const Root = embedded ? 'div' : 'article'
    const checkbox = !readOnly && <Checkbox
        className={compact ? `${c.checkbox} ${c.bodyCheckbox}` : c.checkbox}
        size="small"
        checked={Boolean(data.checked)}
        inputProps={{ 'aria-label': `Select ${name}` }}
        onChange={() => dispatch(checkItemInCart(index))}
    />

    return (
        <Root
            cart-index={readOnly ? undefined : index}
            className={embedded ? `${c.card} ${c.embedded}` : c.card}
            data-type={type}
            data-selected={readOnly ? undefined : Boolean(data.checked)}
            onContextMenu={readOnly ? undefined : openContextMenu}
        >
            <div data-cart-preview className={c.rail} aria-hidden="true" style={{ color: typeColor, background: typeBackground }}>
                <TypeIcon />
                {preview && <img key={preview} src={preview} alt="" loading="lazy" onError={() => setFailedPreviews((urls) => urls.concat(preview))} />}
            </div>
            <div className={c.rowContent}>
                <div className={[c.bar, readOnly && c.readOnlyBar, embedded && c.embeddedBar, compact && c.compactBar].filter(Boolean).join(' ')} data-cart-bar>
                    {!compact && checkbox}
                    <div className={c.itemBadges}>
                        {typeBadgeSuffix ? <div className={c.itemBadgePair}>
                            <CartEntryType type={type} />
                            {typeBadgeSuffix}
                        </div> : <CartEntryType type={type} />}
                        {badges}
                        {downloadDate && <span className={c.downloaded} title={`Downloaded ${downloadDate}`}><CheckIcon /><span className={c.downloadedText}>Downloaded<span className={c.downloadDate}> {downloadDate}</span></span></span>}
                    </div>
                    {!readOnly && <div className={c.actions} role="group" aria-label="Item actions">
                        <Tooltip title="Item details" arrow>
                            <IconButton aria-label="Item details" size="small" aria-haspopup="dialog" onClick={() => setDetails('open')}>
                                <InfoOutlinedIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                        {open && <Tooltip title={open.label} arrow>
                            <IconButton aria-label={open.label} size="small" href={open.href} onClick={open.onClick}
                                target={open.external ? '_blank' : undefined} rel={open.external ? 'noopener' : undefined}>
                                    <OpenIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>}
                        <Tooltip title="Remove from Cart" arrow>
                            <IconButton aria-label="remove from cart" size="small" onClick={remove}>
                                <DeleteOutlineIcon />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="More actions" arrow>
                            <IconButton aria-label="More actions" size="small" aria-haspopup="menu" aria-expanded={Boolean(contextMenu)}
                                onClick={(event) => openContextMenu(event, null, event.currentTarget)}>
                                <MoreVertIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </div>}
                </div>
                <div className={[c.body, embedded && c.embeddedBody, compact && c.bodyWithCheckbox].filter(Boolean).join(' ')}>
                    {compact && checkbox}
                    <Heading className={c.title} title={name}>
                        {name}
                        {pdsStandard && (
                            <span
                                className={`${c.directoryCopyChip} ${
                                    pdsStandard === 'pds4'
                                        ? c.directoryCopyChipPds4
                                        : c.directoryCopyChipPds3
                                }`}
                            >
                                {pdsStandard.toUpperCase()}
                            </span>
                        )}
                    </Heading>
                    {!embedded && <div className={c.metrics} data-cart-metrics>
                        <strong title={size == null ? 'Size unknown' : undefined}>{size == null ? 'Unknown' : humanFileSize(size)}</strong>
                        <span title={compactCount !== fileCount ? fileCount : undefined} aria-label={compactCount !== fileCount ? fileCount : undefined}>{compactCount}</span>
                        {!readOnly && type === 'directory' && (count == null || size == null) && (
                            <Button size="small" disabled={estimating} sx={{ color: 'accent.secondary', textTransform: 'none', p: 0 }}
                                onClick={async () => {
                                    setEstimating(true)
                                    try {
                                        await dispatch(retryFolderEstimate(index, uri))
                                    } finally {
                                        setEstimating(false)
                                    }
                                }}>
                                {estimating ? 'Estimating…' : 'Retry estimate'}
                            </Button>
                        )}
                    </div>}
                    <div className={c.detail}>
                        {detail && <code title={full}>{detail}</code>}
                    </div>
                </div>
            </div>
            {!readOnly && <ContextMenu contextMenu={contextMenu} onClose={closeContextMenu} title={name} items={menuItems} />}
            {details && <CartItemDetails entry={data} title={name} count={count} size={size} actions={detailActions}
                primaryAction={open && { ...open, Icon: OpenIcon }}
                open={details === 'open'} previews={[...browsePreviews].reverse().concat(storedPreviews)}
                onClose={() => setDetails(null)} onRemove={() => setDetails('removing')} onExited={() => {
                    setDetails(null)
                    if (details === 'removing') {remove()}
                }} />}
        </Root>
    )
}

CartView.propTypes = {
    badgeDates: PropTypes.instanceOf(Map).isRequired,
    filters: PropTypes.arrayOf(PropTypes.string).isRequired,
    setFilters: PropTypes.func.isRequired,
}
CartRow.propTypes = {
    badges: PropTypes.node,
    typeBadgeSuffix: PropTypes.node,
    heading: PropTypes.oneOf(['h4', 'h5']),
    index: PropTypes.number,
    compact: PropTypes.bool,
    readOnly: PropTypes.bool,
    embedded: PropTypes.bool,
    downloaded: PropTypes.string,
    data: PropTypes.shape({
        type: PropTypes.string.isRequired,
        checked: PropTypes.bool,
        item: PropTypes.shape({
            uri: PropTypes.string,
            release_id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
            images: PropTypes.arrayOf(PropTypes.string),
            related: PropTypes.object,
            query: PropTypes.object,
            regexDraft: PropTypes.shape({
                segments: PropTypes.arrayOf(PropTypes.object),
                remainder: PropTypes.string,
            }),
            scope: PropTypes.string,
            total: PropTypes.number,
            size: PropTypes.number,
        }).isRequired,
    }).isRequired,
}

export default CartView
