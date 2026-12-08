import React, { useCallback, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useSelector, useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import {
    HASH_PATHS,
    AVAILABLE_URI_SIZES,
} from '../../../../core/constants'

import clsx from 'clsx'

import { useResizeDetector } from 'react-resize-detector'
import { useScroller } from 'mini-virtual-list'
import {
    usePositioner,
    useResizeObserver,
    useMasonry,
} from 'masonic'

import { makeStyles } from '@mui/styles'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'

import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import GridViewIcon from '@mui/icons-material/GridView'
import ViewListIcon from '@mui/icons-material/ViewList'
import PreviewImage from 'mui-image'
import CartEntryType, { cartEntryTypes, getCartEntryType } from '../CartEntryType'
import { cartEntryDisplay } from '../cartEntryDisplay'

import { checkItemInCart, setRecordData, setSnackBarText } from '../../../../core/redux/actions/actions'
import { cartEntryIdentity } from '../../../../core/downloaders/downloadHistory'

import {
    getIn,
    getPDSUrl,
    getFilename,
    humanFileSize,
    copyToClipboard,
} from '../../../../core/utils.js'

import ProductToolbar from '../../../../components/ProductToolbar/ProductToolbar'
import ContextMenu, {
    useContextMenu,
    buildRecordMenuItems,
    archiveExplorerMenuItem,
    isNewTabClick,
    openRecordInNewTab,
    recordPageUrl,
} from '../../../../components/ContextMenu/ContextMenu'

const gridItemGap = 12

const useStyles = makeStyles((theme) => ({
    CartView: {
        minWidth: 0, minHeight: 0, flex: 1, display: 'flex', flexDirection: 'column',
        background: theme.palette.swatches.grey.grey50, border: `1px solid ${theme.palette.swatches.grey.grey200}`, borderRadius: 8,
        overflow: 'hidden', boxShadow: theme.shadows[1],
    },
    head: {
        padding: '12px 14px', borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`, background: 'white',
        [theme.breakpoints.down('sm')]: { padding: '8px 10px' },
    },
    heading: { fontSize: 18, fontWeight: 'bold', margin: '0 0 8px' },
    controls: {
        'display': 'flex', 'alignItems': 'center', 'gap': 6,
        '& output': { marginRight: 'auto', whiteSpace: 'nowrap', color: theme.palette.accent.secondary, background: theme.palette.swatches.blue.blue50, borderRadius: 12, padding: '2px 7px', fontSize: 12, fontWeight: 'bold' },
        '& button': { minWidth: 0, whiteSpace: 'nowrap', padding: '4px 7px', textTransform: 'none' },
        '& button.Mui-disabled': { color: theme.palette.swatches.grey.grey600, background: theme.palette.swatches.grey.grey100 },
        '& .MuiToggleButton-root svg': { fontSize: 17, marginRight: 4 },
        '& .Mui-selected': { color: `${theme.palette.accent.secondary} !important`, background: `${theme.palette.swatches.blue.blue50} !important` },
        [theme.breakpoints.down('sm')]: {
            'gap': 4, '& button': { fontSize: 11, paddingInline: 5 },
            '& output': { fontSize: 11, paddingInline: 5 },
            '& .MuiToggleButton-root': { padding: 6 },
            '& .MuiToggleButton-root svg': { marginRight: 0 },
            '& .CartViewToggleLabel': { display: 'none' },
        },
    },
    legend: {
        display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5,
        color: theme.palette.swatches.grey.grey600, fontSize: 12, marginTop: 10,
    },
    content: { flex: 1, minHeight: 0, overflow: 'auto', padding: gridItemGap, paddingBottom: 16 },
    list: { display: 'grid', gap: 6 },
    card: {
        'display': 'grid', 'gap': 5, 'minWidth': 0, 'padding': 8, 'position': 'relative',
        'boxSizing': 'border-box',
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`, 'borderTop': '3px solid var(--stripe)',
        'borderRadius': 6, 'background': 'white', 'color': theme.palette.text.primary,
        '&[data-selected=true]': { background: theme.palette.swatches.blue.blue50, boxShadow: `inset 0 0 0 1px ${theme.palette.swatches.blue.blue300}` },
        '& .CartProductToolbar': { position: 'static', width: 'auto', opacity: 1 },
        '& .ProductToolbarInner': { display: 'grid !important', gridTemplateColumns: '28px 28px', background: 'transparent !important' },
        '& .ProductToolbarInner > *': { color: `${theme.palette.accent.secondary} !important`, background: 'transparent !important' },
    },
    galleryCard: {
        'display': 'flex', 'flexDirection': 'column', 'height': 234,
        '& $name h3': {
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
            overflow: 'hidden', margin: '3px 0 0',
        },
        '& .ProductToolbarInner > .CartProductCheckbox': {
            position: 'absolute', top: 9, left: 9, zIndex: 2,
            borderRadius: 4, background: 'white !important',
        },
        '& .ProductToolbarInner > :last-child': { gridColumn: 2 },
    },
    thumb: {
        display: 'grid', placeItems: 'center', height: 76, flexShrink: 0,
        background: 'var(--tint)', color: 'var(--type)', overflow: 'hidden', borderRadius: 4,
        '& svg': { width: 40, height: 40, padding: 8, boxSizing: 'border-box', border: '1px solid currentColor', borderRadius: 7, background: 'white' },
        '& img': { width: '100%', height: '100%', objectFit: 'cover', minHeight: 0 },
    },
    previewStack: {
        'display': 'flex', 'alignItems': 'center', 'gridArea': '1 / 1',
        'width': '100%', 'height': '100%', 'overflow': 'hidden', 'background': theme.palette.swatches.grey.grey800,
        '& .mui-image-wrapper': {
            position: 'relative !important', flexShrink: 0, minWidth: 0, paddingTop: 'unset',
        },
        '& img': {
            borderRight: `1px solid ${theme.palette.swatches.grey.grey0}`, boxShadow: theme.shadows[3],
        },
    },
    rowPreview: {
        width: 44, height: 32, borderRadius: 4, flexShrink: 0,
        [theme.breakpoints.down('sm')]: { display: 'none' },
    },
    row: {
        'borderTop': `1px solid ${theme.palette.swatches.grey.grey200}`, 'gridTemplateColumns': 'minmax(0,1fr) 104px 86px', 'alignItems': 'center',
        'paddingLeft': 36, 'height': 60,
        '& $text': { display: 'flex', alignItems: 'center', gap: 8 },
        '& $name': { display: 'flex', alignItems: 'center' },
        '& $name > span': { flexShrink: 0, whiteSpace: 'nowrap' },
        '& $name h3': { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' },
        '& $detail': { display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 },
        '& $downloaded': { marginTop: 0, whiteSpace: 'nowrap' },
        '& .ProductToolbarInner > .CartProductCheckbox': { position: 'absolute', left: 4, top: '50%', transform: 'translateY(-50%)', zIndex: 2 },
        '& .ProductToolbarInner > :last-child': { gridColumn: 2 },
        '& $metrics': { display: 'grid', justifyItems: 'end', gap: 1, whiteSpace: 'nowrap' },
        [theme.breakpoints.down('sm')]: {
            'gridTemplateColumns': 'minmax(0,1fr) 84px', 'gridTemplateRows': '1fr 28px',
            'height': 76, 'gap': 2,
            '& $text': { gridRow: 'span 2' },
            '& $metrics': { 'fontSize': 11, 'paddingRight': 4, '& span': { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' } },
            '& $actions': { gap: 0 },
        },
    },
    labels: { flex: 1, minWidth: 0 },
    detail: { minWidth: 0 },
    text: {
        minWidth: 0, fontSize: 12, overflowWrap: 'anywhere',
        '& h3': { display: 'inline', margin: '0 0 0 5px', fontSize: 13 },
        '& a': { color: 'inherit', textDecoration: 'none' },
        '& a::after': { content: '""', position: 'absolute', inset: 0 },
        '& a:hover': { textDecoration: 'underline' },
        '& code': { display: 'block', color: theme.palette.swatches.grey.grey600, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    },
    name: { minWidth: 0 },
    metrics: { display: 'flex', flexWrap: 'wrap', gap: '0 8px', color: theme.palette.swatches.grey.grey600, fontSize: 12, fontVariantNumeric: 'tabular-nums' },
    downloaded: { display: 'inline-block', marginTop: 4, borderRadius: 12, padding: '1px 6px', color: theme.palette.accent.secondary, background: theme.palette.swatches.blue.blue50, fontSize: 12 },
    actions: {
        display: 'flex', justifyContent: 'end', alignItems: 'center',
        marginTop: 'auto',
        '& button': { width: 28, height: 28, padding: 3 },
        '& button, & .CartProductCheckbox': { position: 'relative', zIndex: 1 },
    },
    emptyContainer: { padding: theme.spacing(4), textAlign: 'center' },
    emptyMessage: { fontSize: 20, marginBottom: theme.spacing(1) },
    emptyButtons: { display: 'flex', gap: 6, justifyContent: 'center' },
    button1: { height: 30 },
}))

const CartView = ({ badgeDates }) => {
    const c = useStyles()

    const navigate = useNavigate()
    const dispatch = useDispatch()
    const [view, setView] = useState(() => {
        try { return localStorage.getItem('atlas-cart-view') === 'list' ? 'list' : 'gallery' }
        catch { return 'gallery' }
    })

    const stored = useSelector((state) => state.get('cart'))
    const cart = stored.toJS().map((entry) => ({ ...entry, downloaded: badgeDates.get(cartEntryIdentity(entry)) }))

    const gridContainerRef = useRef(null)
    const { width, height, ref } = useResizeDetector()
    const contentRef = useCallback((element) => {
        gridContainerRef.current = element
        ref(element)
    }, [ref])
    const positioner = usePositioner(
        {
            width,
            columnWidth: width < 680 ? 144 : 218,
            maxColumnCount: width < 680 ? 2 : undefined,
            columnGutter: gridItemGap,
        },
        [cart.length]
    )

    const { scrollTop, isScrolling } = useScroller(gridContainerRef, 2)
    const resizeObserver = useResizeObserver(positioner)
    const gallery = useMasonry({
        positioner, resizeObserver, items: cart, height, scrollTop, isScrolling,
        overscanBy: 3, render: GridCard,
    })
    const checked = cart.filter((entry) => entry.checked).length

    return (
        <div className={`${c.CartView} fade-in`}>
            {cart.length > 0 && <div className={c.head}>
                <h2 className={c.heading}>Cart items</h2>
                <div className={c.controls}>
                <Button size="small" color="inherit" disabled={checked === cart.length} onClick={() => dispatch(checkItemInCart('all', true))}>Select all</Button>
                <Button size="small" color="inherit" disabled={!checked} onClick={() => dispatch(checkItemInCart('all', false))}>Deselect all</Button>
                <output aria-live="polite">{checked} of {cart.length} selected</output>
                <ToggleButtonGroup size="small" value={view} exclusive aria-label="Cart view" onChange={(_, next) => {
                    if (!next) {return}
                    setView(next)
                    gridContainerRef.current?.scrollTo(0, 0)
                    try { localStorage.setItem('atlas-cart-view', next) } catch { return }
                }}>
                    <ToggleButton value="gallery" aria-label="Gallery"><GridViewIcon /><span className="CartViewToggleLabel">Gallery</span></ToggleButton>
                    <ToggleButton value="list" aria-label="List"><ViewListIcon /><span className="CartViewToggleLabel">List</span></ToggleButton>
                </ToggleButtonGroup>
                </div>
                <div className={c.legend}>Item types {cartEntryTypes.map((type) => <CartEntryType key={type} type={type} />)}</div>
            </div>}
            <div className={c.content} id="CartViewContent" ref={contentRef} hidden={!cart.length}>
                {view === 'gallery' ? gallery : (
                    <div className={c.list}>
                        {cart.map((entry, index) => <GridCard key={index} index={index} data={entry} asList />)}
                    </div>
                )}
            </div>
            {cart.length == 0 ? (
                <div className={c.emptyContainer}>
                    <Typography className={c.emptyMessage} variant="h3">
                        Your Cart's Empty
                    </Typography>
                    <div className={c.emptyButtons}>
                        <Button
                            className={c.button1}
                            variant="contained"
                            aria-label="search images button"
                            size="small"
                            onClick={() => {
                                navigate(HASH_PATHS.search)
                            }}
                        >
                            Search Images
                        </Button>

                        <Button
                            className={c.button1}
                            variant="contained"
                            aria-label="search files button"
                            size="small"
                            onClick={() => {
                                navigate(HASH_PATHS.fileExplorer)
                            }}
                        >
                            Search Files
                        </Button>
                    </div>
                </div>
            ) : null}
        </div>
    )
}

const GridCard = ({ index, data, asList }) => {
    const c = useStyles()

    const dispatch = useDispatch()
    const navigate = useNavigate()
    const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu()
    const [failedPreviews, setFailedPreviews] = useState([])
    const { title: name, detail, full } = cartEntryDisplay(data.type, data.item)

    const imgAlt =
        data.type === 'query' ? 'Collection of images' : getFilename(getIn(data, 'item.uri', ''))
    const release_id = getIn(data, 'item.release_id', null)

    const navigatesToRecord =
        data.item?.uri && (data.type === 'query' || data.type === 'image')
    const toRecord = (e) => {
        e.preventDefault()
        if (isNewTabClick(e)) {
            openRecordInNewTab(data.item.uri)
        } else {
            // force a uri query
            dispatch(setRecordData({}))
            navigate(`${HASH_PATHS.record}?uri=${data.item.uri}`)
        }
    }

    let menuTitle
    let menuItems
    if (data.type === 'image' || data.type === 'file') {
        menuTitle = getFilename(data.item.uri)
        menuItems = buildRecordMenuItems({
            sourceUri: data.item.uri,
            labelUri: data.type === 'image' ? data.item.related?.label?.uri : null,
            browseUri: data.type === 'image' ? data.item.related?.browse?.uri : null,
            releaseId: release_id,
            dispatch,
            navigate,
            openInNewTab: data.type === 'image',
        })
    } else if (data.type === 'directory') {
        menuTitle = name
        menuItems = data.item.uri
            ? [
                  {
                      label: 'Copy name',
                      icon: 'copy',
                      onClick: () => {
                          copyToClipboard(menuTitle)
                          dispatch(setSnackBarText('Copied name to clipboard!', 'success'))
                      },
                  },
                  {
                      label: 'Copy URI',
                      icon: 'copy',
                      onClick: () => {
                          copyToClipboard(data.item.uri)
                          dispatch(setSnackBarText('Copied URI to clipboard!', 'success'))
                      },
                  },
                  archiveExplorerMenuItem(dispatch, navigate, data.item.uri),
              ].filter(Boolean)
            : []
    } else {
        menuTitle = data.type === 'regex' ? 'RegEx' : 'Query'
        menuItems = [
            {
                label: 'Copy query',
                icon: 'copy',
                onClick: () => {
                    copyToClipboard(JSON.stringify(data.item.query, null, 1))
                    dispatch(setSnackBarText('Copied query to clipboard!', 'success'))
                },
            },
        ]
    }

    const [, TypeIcon, color, tint, stripe] = getCartEntryType(data.type)
    const source = data.item.related?.src
    const count = source?.count ?? (data.type === 'image' || data.type === 'file' ? 1 : data.item.total)
    const size = source?.value ?? source?.size
    const browse = data.item.related?.browse
    const candidates = data.type === 'image' && browse?.uri
            ? [getPDSUrl(browse.uri, release_id, AVAILABLE_URI_SIZES.sm), getPDSUrl(browse.uri, release_id)]
            : []
    const thumbnail = !asList && candidates.find((url) => !failedPreviews.includes(url))
    const previews = ['query', 'regex'].includes(data.type)
        ? [...new Set((data.item.images || [])
            .filter((uri) => uri && !uri.startsWith('null'))
            .map((uri) => getPDSUrl(uri, null, AVAILABLE_URI_SIZES.sm))
            .filter(Boolean))].filter((url) => !failedPreviews.includes(url)).slice(-4)
        : []
    const previewOverlap = asList ? 4 : 16
    const previewStack = previews.length > 0 && (
        <div className={clsx(c.previewStack, asList && c.rowPreview)} aria-hidden="true">
            {previews.map((url, idx) => (
                <PreviewImage
                    key={url}
                    src={url}
                    alt=""
                    duration={250}
                    loading="lazy"
                    onError={() => setFailedPreviews((urls) => urls.concat(url))}
                    width={`calc((100% + ${(previews.length - 1) * previewOverlap}px) / ${previews.length})`}
                    style={{
                        left: `-${idx * previewOverlap}px`,
                        height: `calc(100% - ${(previews.length - idx - 1) * (asList ? 2 : 6)}px)`,
                        objectFit: 'cover',
                    }}
                />
            ))}
        </div>
    )

    return (
        <article
            cart-index={index}
            className={clsx(c.card, 'CartViewMasonryItem', asList ? c.row : c.galleryCard)}
            style={{ '--type': color, '--tint': tint, '--stripe': stripe }}
            data-type={data.type}
            data-selected={Boolean(data.checked)}
            onContextMenu={openContextMenu}
        >
            {!asList && (
                <div className={c.thumb} data-type={data.type}>
                    {previewStack || (thumbnail ? (
                        <img src={thumbnail} alt={imgAlt} onError={() => setFailedPreviews((urls) => urls.concat(thumbnail))} loading="lazy" />
                    ) : <TypeIcon />)}
                </div>
            )}
            <div className={c.text}>
                {asList && previewStack}
                <div className={c.labels}>
                    <div className={c.name}>
                        <CartEntryType type={data.type} />
                        <h3 title={name}>{navigatesToRecord ? (
                            <a href={recordPageUrl(data.item.uri)} onClick={toRecord}>{name}</a>
                        ) : name}</h3>
                    </div>
                    <div className={c.detail}>
                        {detail && (asList || detail !== name) && <code title={full}>{detail}</code>}
                        {data.downloaded && <span className={c.downloaded}>Downloaded {new Date(data.downloaded).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
                    </div>
                </div>
            </div>
            <div className={c.metrics}><span>{count == null ? 'Unknown file count' : `${count.toLocaleString()} ${count === 1 ? 'file' : 'files'}`}</span><span>{size == null ? 'Unknown size' : humanFileSize(size)}</span></div>
            <div className={c.actions}>
                <IconButton aria-label="Item info and actions" size="small" onClick={(e) => {
                    e.stopPropagation()
                    openContextMenu(e)
                }}><InfoOutlinedIcon fontSize="small" /></IconButton>
                <ProductToolbar result={data} isCart cartIndex={index} noHover />
            </div>
            <ContextMenu contextMenu={contextMenu} onClose={closeContextMenu} title={menuTitle} items={menuItems} />
        </article>
    )
}

CartView.propTypes = { badgeDates: PropTypes.instanceOf(Map).isRequired }

GridCard.propTypes = {
    index: PropTypes.number.isRequired,
    asList: PropTypes.bool,
    data: PropTypes.shape({
        type: PropTypes.string.isRequired,
        checked: PropTypes.bool,
        downloaded: PropTypes.string,
        item: PropTypes.shape({
            uri: PropTypes.string,
            images: PropTypes.arrayOf(PropTypes.string),
            related: PropTypes.object,
            query: PropTypes.object,
            total: PropTypes.number,
        }).isRequired,
    }).isRequired,
}

export default CartView
