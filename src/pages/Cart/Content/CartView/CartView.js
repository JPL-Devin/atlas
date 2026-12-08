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
import CartEntryType, { getCartEntryType } from '../CartEntryType'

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
import ProductIcons from '../../../../components/ProductIcons/ProductIcons'
import ContextMenu, {
    useContextMenu,
    buildRecordMenuItems,
    archiveExplorerMenuItem,
    isNewTabClick,
    openRecordInNewTab,
    recordPageUrl,
} from '../../../../components/ContextMenu/ContextMenu'

const gridItemHeight = 170
const gridItemGap = 10

const useStyles = makeStyles((theme) => ({
    CartView: {
        minWidth: 0, minHeight: 0, flex: 1, display: 'flex', flexDirection: 'column',
        background: theme.palette.swatches.grey.grey100,
    },
    head: {
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
        padding: 12, borderBottom: '1px solid #dbe1eb', background: 'white',
        '& output': { marginRight: 'auto', color: '#194f92', fontWeight: 'bold' },
    },
    content: { flex: 1, minHeight: 0, overflow: 'auto', padding: gridItemGap },
    list: { display: 'grid', gap: 6 },
    card: {
        'display': 'grid', 'gap': 4, 'minWidth': 0, 'padding': 6, 'position': 'relative',
        'border': '1px solid #dbe1eb', 'borderTop': '3px solid var(--stripe)',
        'borderRadius': 6, 'background': 'white', 'color': '#18243a',
        '&[data-selected=true]': { background: '#eff6ff', boxShadow: 'inset 0 0 0 1px #86aeec' },
        '& .CartProductToolbar': { position: 'static', width: 'auto', opacity: 1 },
        '& .ProductToolbarInner': { background: 'transparent !important' },
        '& .ProductToolbarInner > *': { color: '#254d85 !important', background: 'transparent !important' },
    },
    galleryCard: {
        '& .ProductToolbarInner > .CartProductCheckbox': {
            position: 'absolute', top: 9, left: 9, zIndex: 2,
            borderRadius: 4, background: 'white !important',
        },
    },
    thumb: {
        display: 'grid', placeItems: 'center', height: 58,
        background: 'var(--tint)', color: 'var(--type)', overflow: 'hidden', borderRadius: 4,
        '& img': { width: '100%', height: '100%', objectFit: 'cover', minHeight: 0 },
        '&[data-type=query] img': {
            width: '66%', height: '67%', border: '2px solid white', borderRadius: 4,
            boxShadow: '-5px 3px 0 var(--stripe),4px -3px 0 white',
        },
    },
    row: {
        borderTop: '1px solid #dbe1eb', gridTemplateColumns: 'minmax(0,1fr) auto auto', alignItems: 'center',
        [theme.breakpoints.down('sm')]: { gridTemplateColumns: 'minmax(0,1fr) auto' },
    },
    text: {
        minWidth: 0, fontSize: 12, overflowWrap: 'anywhere',
        '& h3': { margin: '2px 0', fontSize: 13 },
        '& a': { color: 'inherit', textDecoration: 'none' },
        '& a::after': { content: '""', position: 'absolute', inset: 0 },
        '& a:hover': { textDecoration: 'underline' },
        '& code': { display: 'block', color: '#415c7b', fontSize: 11, overflowWrap: 'anywhere' },
    },
    branch: { color: '#52749e', fontFamily: 'monospace', marginRight: 4 },
    metrics: { color: '#415c7b', fontSize: 11, fontVariantNumeric: 'tabular-nums' },
    downloaded: { display: 'inline-block', marginTop: 4, borderRadius: 12, padding: '1px 6px', color: '#194f92', background: '#e6efff', fontSize: 10 },
    actions: {
        display: 'flex', justifyContent: 'end', alignItems: 'center',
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
            width: Math.max((width || 0) - gridItemGap * 2, 0),
            columnWidth: gridItemHeight,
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
            <div className={c.head}>
                <Button size="small" color="inherit" disabled={checked === cart.length} onClick={() => dispatch(checkItemInCart('all', true))}>Select all</Button>
                <Button size="small" color="inherit" disabled={!checked} onClick={() => dispatch(checkItemInCart('all', false))}>Deselect all</Button>
                <output aria-live="polite">{checked} of {cart.length} selected</output>
                <ToggleButtonGroup size="small" value={view} exclusive aria-label="Cart view" onChange={(_, next) => {
                    if (!next) {return}
                    setView(next)
                    gridContainerRef.current?.scrollTo(0, 0)
                    try { localStorage.setItem('atlas-cart-view', next) } catch { return }
                }}>
                    <ToggleButton value="gallery">Gallery</ToggleButton>
                    <ToggleButton value="list">List</ToggleButton>
                </ToggleButtonGroup>
            </div>
            <div className={c.content} id="CartViewContent" ref={contentRef}>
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
    const [failedPreview, setFailedPreview] = useState(false)

    let images
    if (data.type === 'query' || data.type === 'image') {
        images = data.type === 'query' ? data.item.images || [] : [data.item.related?.browse?.uri]
    }

    const imgAlt =
        data.type === 'query' ? 'Collection of images' : getFilename(getIn(data, 'item.uri', ''))
    // Icon fallback follows the source product's type, not the (missing) browse image's
    const iconName = data.type === 'image' ? getIn(data, 'item.uri', '') : ''

    let title
    if (data.type === 'query' || data.type === 'regex')
        title = JSON.stringify(data.item.query, null, 1)
    else title = data.item.uri

    const getBundleVolumeName = (uri) => {
        if (!uri) return null
        const parts = uri.split(':')
        if (parts.length < 2) return null
        const relativePath = parts[parts.length - 1]
        const match = relativePath.match(/^\/([^\/]+)\/$/)
        return match ? match[1] : null
    }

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
        menuTitle = getBundleVolumeName(data.item.uri) || getFilename(data.item.uri) || title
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
                    copyToClipboard(title)
                    dispatch(setSnackBarText('Copied query to clipboard!', 'success'))
                },
            },
        ]
    }

    const [typeLabel, TypeIcon, color, tint, stripe] = getCartEntryType(data.type)
    const name = data.type === 'query' || data.type === 'regex' ? typeLabel
        : (getBundleVolumeName(data.item.uri) || getFilename(data.item.uri) || typeLabel) + (data.type === 'directory' ? '/' : '')
    const path = data.type === 'regex'
        ? getIn(data.item, ['query', 'bool', 'must', '0', 'regexp', 'uri', 'value'], title)
        : title
    const source = data.item.related?.src
    const count = source?.count ?? (data.type === 'image' || data.type === 'file' ? 1 : data.item.total)
    const size = source?.value ?? source?.size
    const thumbnail = !asList && images?.[0]
        ? getPDSUrl(images[0], release_id, AVAILABLE_URI_SIZES.sm) : null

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
                    {thumbnail && !failedPreview ? (
                        <img src={thumbnail} alt={imgAlt} onError={() => setFailedPreview(true)} loading="lazy" />
                    ) : data.type === 'image' ? <ProductIcons filename={iconName} /> : <TypeIcon />}
                </div>
            )}
            <div className={c.text}>
                {asList && <span className={c.branch} aria-hidden="true">└</span>}
                <CartEntryType type={data.type} />
                <h3 title={name}>{navigatesToRecord ? (
                    <a href={recordPageUrl(data.item.uri)} onClick={toRecord}>{name}</a>
                ) : name}</h3>
                {path && <code>{data.type === 'query' && !asList ? `${count ?? 0} matching products` : path}</code>}
                {data.downloaded && <span className={c.downloaded}>Downloaded {new Date(data.downloaded).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
            </div>
            <div className={c.metrics}>{count == null ? 'Unknown file count' : `${count.toLocaleString()} ${count === 1 ? 'file' : 'files'}`} · {size == null ? 'Unknown size' : humanFileSize(size)}</div>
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
