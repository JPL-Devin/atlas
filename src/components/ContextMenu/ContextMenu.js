import React, { useCallback, useState } from 'react'
import PropTypes from 'prop-types'
import { useSelector } from 'react-redux'

import { makeStyles } from '@mui/styles'

import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import ListItemIcon from '@mui/material/ListItemIcon'
import Divider from '@mui/material/Divider'

import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import GetAppIcon from '@mui/icons-material/GetApp'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'
import RemoveShoppingCartIcon from '@mui/icons-material/RemoveShoppingCart'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'

import { HASH_PATHS, ES_PATHS } from '../../core/constants'
import { getIn, getPDSUrl, getFilename, copyToClipboard } from '../../core/utils'
import { getPublicUrl } from '../../core/runtimeConfig'
import { getAppConfig } from '../../core/appConfig'
import { streamDownloadFile } from '../../core/downloaders/ZipStream.js'
import {
    addToCart,
    removeFromCart,
    setSnackBarText,
    getArchiveExplorerPath,
    openInArchiveExplorer,
} from '../../core/redux/actions/actions'

// Index of a record uri in the cart, or -1
export const cartIndexOf = (cart, uri) =>
    uri == null ? -1 : (cart || []).findIndex((c) => getIn(c, 'item.uri', 'unset') === uri)

export const useCartIndex = (uri) =>
    useSelector((state) => cartIndexOf(state.get('cart').toJS(), uri))

// Add-or-remove cart menu item; removes when cartIndex >= 0
export const cartMenuItem = (dispatch, type, item, cartIndex) =>
    cartIndex >= 0
        ? {
              label: 'Remove from Cart',
              icon: 'removeCart',
              danger: true,
              onClick: () => {
                  dispatch(removeFromCart(cartIndex))
                  dispatch(setSnackBarText('Removed from Cart!', 'success'))
              },
          }
        : {
              label: 'Add to Cart',
              icon: 'cart',
              onClick: () => {
                  dispatch(addToCart(type, item))
                  dispatch(setSnackBarText('Added to Cart!', 'success'))
              },
          }

// "Open in Archive Explorer" menu item, or null when the explorer is disabled
export const archiveExplorerMenuItem = (dispatch, navigate, uri, pdsOverride) => {
    if (!uri || !navigate || !getAppConfig().enableArchiveExplorer) {return null}
    const href = archiveExplorerUrl(uri, pdsOverride)
    return {
        label: 'Open in Archive Explorer',
        icon: 'archive',
        href: href || undefined,
        onClick: () => dispatch(openInArchiveExplorer(uri, navigate, pdsOverride)),
    }
}

// Cart payload for a search record `_source`, mirroring ProductToolbar's add-to-cart
export const recordCartItem = (s) => {
    const related = { ...(getIn(s, ES_PATHS.related) || {}) }
    related.src = { ...(related.src || {}) }
    related.src.size = getIn(s, ES_PATHS.archive.size)
    related.src.uri = getIn(s, ES_PATHS.uri)
    return {
        type: 'image',
        item: {
            uri: getIn(s, ES_PATHS.source),
            related,
            release_id: getIn(s, ES_PATHS.release_id),
        },
    }
}

const useStyles = makeStyles((theme) => ({
    paper: {
        background: theme.palette.swatches.grey.grey800,
        color: theme.palette.text.secondary,
        minWidth: '120px',
        maxWidth: '320px',
        borderTopLeftRadius: '0px',
        // Corner notch marking the click point the menu is anchored to
        '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            borderTop: `10px solid ${theme.palette.swatches.yellow.yellow700}`,
            borderRight: '10px solid transparent',
        },
    },
    title: {
        'fontSize': '13px',
        'fontWeight': 'bold',
        'color': theme.palette.swatches.yellow.yellow700,
        'whiteSpace': 'normal',
        'overflowWrap': 'anywhere',
        'display': 'block',
        'opacity': '1 !important',
        'cursor': 'default',
        '&.Mui-disabled': {
            opacity: 1,
        },
    },
    item: {
        'fontSize': '14px',
        'borderLeft': '4px solid rgba(0,0,0,0)',
        'transition': 'background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.grey.grey700,
        },
    },
    danger: {
        'color': theme.palette.swatches.red.red500,
        '& $icon': {
            color: theme.palette.swatches.red.red500,
        },
    },
    icon: {
        'minWidth': '32px !important',
        'color': theme.palette.swatches.grey.grey400,
        '& svg': {
            fontSize: '18px',
        },
    },
    divider: {
        'borderColor': `${theme.palette.swatches.grey.grey600} !important`,
        'margin': '4px 0px !important',
    },
}))

export const contextMenuIcons = {
    copy: ContentCopyIcon,
    open: OpenInNewIcon,
    download: GetAppIcon,
    cart: AddShoppingCartIcon,
    removeCart: RemoveShoppingCartIcon,
    archive: FolderOpenIcon,
}

export const recordPageUrl = (uri) => `${getPublicUrl()}${HASH_PATHS.record}?uri=${uri}`

export const archiveExplorerUrl = (uri, pdsOverride) => {
    const path = uri ? getArchiveExplorerPath(uri, pdsOverride) : null
    return path ? `${getPublicUrl()}${path}` : null
}

export const openUrlInNewTab = (url) => {
    if (url) {window.open(url, '_blank', 'noopener')}
}

export const openRecordInNewTab = (uri) => {
    if (uri) {openUrlInNewTab(recordPageUrl(uri))}
}

// True when a mouse event should open the target in a new tab instead of
// navigating in-app (ctrl/cmd+click or middle-click)
export const isNewTabClick = (e) => e != null && (e.ctrlKey || e.metaKey || e.button === 1)

// True when a click carries any browser link modifier (new tab, new window, download)
export const isModifiedClick = (e) => e != null && (isNewTabClick(e) || e.shiftKey || e.altKey)

// Shared click handling for elements that navigate to a record page
export const recordClickHandlers = (uri, navigate, extraParams, navOptions) => {
    const params = extraParams ? `&${extraParams}` : ''
    return {
        onClick: (e) => {
            if (!uri) {return}
            if (isNewTabClick(e)) {
                e.preventDefault()
                window.open(`${recordPageUrl(uri)}${params}`, '_blank')
            } else {
                navigate(`${HASH_PATHS.record}?uri=${uri}${params}`, navOptions)
            }
        },
        onAuxClick: (e) => {
            if (!uri) {return}
            if (e.button === 1) {
                e.preventDefault()
                window.open(`${recordPageUrl(uri)}${params}`, '_blank')
            }
        },
    }
}

// Props for the keyboard-focusable link inside an element that uses recordClickHandlers;
// activation bubbles to that element, which does the navigating. Shift is left to the browser,
// which opens a new window
export const recordLinkProps = (uri) => ({
    href: uri ? recordPageUrl(uri) : undefined,
    draggable: false,
    onClick: (e) => {
        if (e.shiftKey) {
            e.stopPropagation()
        } else {
            e.preventDefault()
        }
    },
})

/**
 * Builds the standard set of context menu items for a product record.
 * Items whose underlying uri is missing are omitted.
 * @param {Object} opts
 * @param {string} opts.sourceUri  product source uri (also used for "Open in new tab")
 * @param {string} opts.labelUri
 * @param {string} opts.browseUri
 * @param {string|number} opts.releaseId
 * @param {Function} opts.dispatch redux dispatch
 * @param {Function} opts.navigate react-router navigate; adds "Open in Archive Explorer" when provided
 * @param {boolean} opts.openInNewTab include "Open in new tab" (default true)
 * @param {{type: string, item: Object}} opts.cartItem adds "Add to Cart" when provided
 * @param {number} opts.cartIndex index in cart (>= 0 switches the item to "Remove from Cart")
 */
export const buildRecordMenuItems = ({
    filename,
    sourceUri,
    labelUri,
    browseUri,
    releaseId,
    dispatch,
    navigate,
    openInNewTab = true,
    recordUri = sourceUri,
    sourceReleaseId = releaseId,
    cartItem,
    cartIndex = -1,
    archiveExplorerPds,
}) => {
    const name = filename || getFilename(sourceUri)
    const copy = (text, what) => () => {
        copyToClipboard(text).then((ok) =>
            dispatch(
                ok
                    ? setSnackBarText(`Copied ${what} to clipboard!`, 'success')
                    : setSnackBarText(`Could not copy ${what} to clipboard`, 'error')
            )
        )
    }
    const download = (uri, rid = releaseId) => () => {
        streamDownloadFile(getPDSUrl(uri, rid), getFilename(uri))
    }
    const copyItem = (what, copyValue) => ({
        label: `Copy ${what}`, icon: 'copy', copyValue, onClick: copy(copyValue, what),
    })

    const copyItems = []
    if (name) {copyItems.push(copyItem('filename', name))}
    if (labelUri) {copyItems.push(copyItem('label URL', getPDSUrl(labelUri, releaseId)))}
    if (browseUri) {copyItems.push(copyItem('browse URL', getPDSUrl(browseUri, releaseId)))}
    if (sourceUri) {copyItems.push(copyItem('source URL', getPDSUrl(sourceUri, sourceReleaseId)))}

    const openItems = []
    if (openInNewTab && recordUri)
        {openItems.push({
            label: 'Open in new tab',
            icon: 'open',
            href: recordPageUrl(recordUri),
            target: '_blank',
            rel: 'noopener noreferrer',
            onClick: () => openRecordInNewTab(recordUri),
        })}
    const archiveItem = archiveExplorerMenuItem(
        dispatch,
        navigate,
        sourceUri,
        archiveExplorerPds
    )
    if (archiveItem) {openItems.push(archiveItem)}

    const downloadItems = []
    if (labelUri)
        {downloadItems.push({ label: 'Download label', icon: 'download', onClick: download(labelUri) })}
    if (browseUri)
        {downloadItems.push({
            label: 'Download browse',
            icon: 'download',
            onClick: download(browseUri),
        })}
    if (sourceUri)
        {downloadItems.push({
            label: 'Download source',
            icon: 'download',
            onClick: download(sourceUri, sourceReleaseId),
        })}

    const cartItems = []
    if (cartItem && getAppConfig().enableCart)
        {cartItems.push(cartMenuItem(dispatch, cartItem.type, cartItem.item, cartIndex))}

    const items = []
    ;[copyItems, openItems, downloadItems, cartItems].forEach((group) => {
        if (group.length === 0) {return}
        if (items.length > 0) {items.push('-')}
        items.push(...group)
    })
    return items
}

/**
 * Hook managing the open state/position of a ContextMenu.
 * `openContextMenu(e, data)` should be passed to an element's onContextMenu.
 */
export const useContextMenu = () => {
    const [contextMenu, setContextMenu] = useState(null)

    const openContextMenu = useCallback((e, data, anchor) => {
        e.preventDefault()
        e.stopPropagation()
        const bounds = anchor?.getBoundingClientRect()
        setContextMenu({ mouseX: bounds?.right ?? e.clientX, mouseY: bounds?.bottom ?? e.clientY, data })
    }, [])

    const closeContextMenu = useCallback(() => {
        setContextMenu(null)
    }, [])

    return { contextMenu, openContextMenu, closeContextMenu }
}

const ContextMenu = (props) => {
    const { contextMenu, onClose, title, items } = props
    const c = useStyles()

    const open = contextMenu != null

    return (
        <Menu
            open={open}
            onClose={onClose}
            anchorReference="anchorPosition"
            disableEnforceFocus
            anchorPosition={
                open ? { top: contextMenu.mouseY, left: contextMenu.mouseX } : undefined
            }
            classes={{ paper: c.paper }}
            MenuListProps={{ dense: true }}
            onClick={(e) => e.stopPropagation()}
            onAuxClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                // Right-click outside the paper: close and forward to whatever is underneath
                if (e.target.closest('.MuiPaper-root')) {return}
                const root = e.currentTarget
                root.style.pointerEvents = 'none'
                const under = document.elementFromPoint(e.clientX, e.clientY)
                root.style.pointerEvents = ''
                onClose()
                if (under)
                    {under.dispatchEvent(
                        new MouseEvent('contextmenu', {
                            bubbles: true,
                            cancelable: true,
                            clientX: e.clientX,
                            clientY: e.clientY,
                            button: 2,
                        })
                    )}
            }}
        >
            {title != null ? (
                <MenuItem className={c.title} disabled title={title}>
                    {title}
                </MenuItem>
            ) : null}
            {title != null && items.length > 0 ? <Divider className={c.divider} /> : null}
            {items.map((item, idx) => {
                if (item === '-') {return <Divider key={idx} className={c.divider} />}
                const Icon = item.icon ? contextMenuIcons[item.icon] : null
                return (
                    <MenuItem
                        key={idx}
                        component={item.href ? 'a' : 'li'}
                        href={item.href}
                        target={item.target}
                        rel={item.rel}
                        className={`${c.item} ${item.danger ? c.danger : ''}`}
                        disabled={item.disabled === true}
                        onClick={(e) => {
                            e.stopPropagation()
                            if (item.href && (item.target === '_blank' || isModifiedClick(e))) {
                                onClose()
                                return
                            }
                            if (item.href) {e.preventDefault()}
                            if (typeof item.onClick === 'function') {item.onClick(contextMenu.data, e)}
                            onClose()
                        }}
                        onAuxClick={(e) => {
                            e.stopPropagation()
                            if (e.button === 1 && item.href) {
                                onClose()
                            }
                        }}
                    >
                        {Icon ? (
                            <ListItemIcon className={c.icon}>
                                <Icon />
                            </ListItemIcon>
                        ) : null}
                        {item.label}
                    </MenuItem>
                )
            })}
        </Menu>
    )
}

ContextMenu.propTypes = {
    contextMenu: PropTypes.shape({
        mouseX: PropTypes.number,
        mouseY: PropTypes.number,
        data: PropTypes.any,
    }),
    onClose: PropTypes.func.isRequired,
    title: PropTypes.string,
    items: PropTypes.array.isRequired,
}

export default ContextMenu
