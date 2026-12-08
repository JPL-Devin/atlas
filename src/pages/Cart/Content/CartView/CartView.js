import React, { useState } from 'react'
import PropTypes from 'prop-types'
import { useSelector, useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { makeStyles } from '@mui/styles'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'

import CheckIcon from '@mui/icons-material/Check'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'

import { getAppConfig } from '../../../../core/appConfig'
import { HASH_PATHS, AVAILABLE_URI_SIZES } from '../../../../core/constants'
import { checkItemInCart, setModal, setRecordData, setSnackBarText } from '../../../../core/redux/actions/actions'
import { cartEntryIdentity } from '../../../../core/downloaders/downloadHistory'
import { getPDSUrl, getFilename, humanFileSize, copyToClipboard } from '../../../../core/utils.js'

import ProductToolbar from '../../../../components/ProductToolbar/ProductToolbar'
import ContextMenu, {
    useContextMenu,
    buildRecordMenuItems,
    archiveExplorerMenuItem,
    isNewTabClick,
    recordPageUrl,
} from '../../../../components/ContextMenu/ContextMenu'
import CartEntryType, { cartEntryTypes, getCartEntryType } from '../CartEntryType'
import { cartEntryDisplay } from '../cartEntryDisplay'
import { savedCartRegex, savedCartSearch } from '../cartEntryNavigation'

const previewLimit = 3

const useStyles = makeStyles((theme) => ({
    CartView: {
        minWidth: 0, minHeight: 0, flex: 1, display: 'flex', flexDirection: 'column',
        background: theme.palette.swatches.grey.grey50, border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRadius: 8, overflow: 'hidden', boxShadow: theme.shadows[1],
    },
    head: {
        padding: '12px 14px', borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`, background: 'white',
        [theme.breakpoints.down('sm')]: { padding: '8px 10px' },
    },
    heading: { fontSize: 18, fontWeight: 'bold', margin: '0 0 8px' },
    controls: {
        'display': 'flex', 'alignItems': 'center', 'gap': 6,
        '& output': { whiteSpace: 'nowrap', color: theme.palette.accent.secondary, background: theme.palette.swatches.blue.blue50, borderRadius: 12, padding: '2px 7px', fontSize: 12, fontWeight: 'bold' },
        '& button': { minWidth: 0, whiteSpace: 'nowrap', padding: '4px 7px', textTransform: 'none' },
        '& button.Mui-disabled': { color: theme.palette.swatches.grey.grey600, background: theme.palette.swatches.grey.grey100 },
    },
    legend: {
        display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5,
        color: theme.palette.swatches.grey.grey600, fontSize: 12, marginTop: 10,
    },
    content: { flex: 1, minHeight: 0, overflow: 'auto', padding: 12, paddingBottom: 16 },
    list: { display: 'grid', gap: 8 },
    card: {
        'display': 'grid',
        'gridTemplateColumns': 'minmax(0,1fr) 232px 82px 128px',
        'gridTemplateAreas': '"description strip metrics actions"',
        'alignItems': 'center', 'gap': 10, 'minWidth': 0, 'minHeight': 102,
        'padding': '8px 8px 8px 42px', 'position': 'relative',
        'boxSizing': 'border-box',
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`, 'borderTop': '3px solid var(--stripe)',
        'borderRadius': 6, 'background': 'white', 'color': theme.palette.text.primary,
        '&[data-selected=true]': { background: theme.palette.swatches.blue.blue50, boxShadow: `inset 0 0 0 1px ${theme.palette.swatches.blue.blue300}` },
        '& .CartProductToolbar': { position: 'static', width: 'auto', opacity: 1 },
        '& .ProductToolbarInner': { display: 'grid !important', gridTemplateColumns: '32px 32px', background: 'transparent !important' },
        '& .ProductToolbarInner > *': { color: `${theme.palette.accent.secondary} !important`, background: 'transparent !important' },
        '& .ProductToolbarInner > :last-child': { gridColumn: 2 },
        '& .ProductToolbarInner > .CartProductCheckbox': { position: 'absolute', left: 5, top: 8, zIndex: 2 },
        [theme.breakpoints.down('sm')]: {
            gridTemplateColumns: 'minmax(0,1fr) 128px',
            gridTemplateAreas: '"description description" "metrics actions" "strip strip"',
            gap: '6px 4px', padding: 8,
            '& $text': { paddingLeft: 34 },
            '& $metrics': { justifyItems: 'start', gridAutoFlow: 'column', justifyContent: 'start', gap: 4 },
            '& $glyph': { height: 42 },
        },
    },
    strip: {
        gridArea: 'strip', height: 82, minWidth: 0, display: 'flex', gap: 4, overflow: 'hidden', borderRadius: 4,
        '& img': { flex: '1 1 0', width: 0, minWidth: 0, height: '100%', objectFit: 'cover', borderRadius: 3 },
        '& img:only-child': { flex: '0 1 150px', width: 150 },
    },
    glyph: {
        display: 'grid', placeItems: 'center', background: theme.palette.swatches.grey.grey100,
        color: theme.palette.swatches.grey.grey600,
    },
    more: {
        display: 'grid', placeContent: 'center', flex: '0 0 50px', background: theme.palette.swatches.grey.grey150,
        color: theme.palette.text.primary, borderRadius: 4, fontSize: 11, fontWeight: 'bold', textAlign: 'center',
    },
    text: {
        'gridArea': 'description', 'minWidth': 0, 'overflowWrap': 'anywhere',
        '& h3': {
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
            overflow: 'hidden', margin: '3px 0', fontSize: 14,
        },
        '& code': { display: 'block', color: theme.palette.swatches.grey.grey600, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    },
    metrics: {
        gridArea: 'metrics', display: 'grid', justifyItems: 'end', gap: 1,
        color: theme.palette.swatches.grey.grey600, fontSize: 12, fontVariantNumeric: 'tabular-nums',
        '& > *': { whiteSpace: 'nowrap' },
    },
    downloaded: {
        display: 'inline-flex', alignItems: 'center', gap: 3, marginTop: 4, borderRadius: 4, padding: '1px 5px',
        color: theme.palette.swatches.grey.grey600, background: theme.palette.swatches.grey.grey100, fontSize: 12,
        '& svg': { fontSize: 14 },
    },
    actions: {
        'gridArea': 'actions', 'display': 'grid', 'gridTemplateColumns': '32px 32px 64px',
        'alignItems': 'center',
        '& > .CartProductToolbar': { gridColumn: 3 },
        '& button, & a': { width: 32, height: 32, padding: 4, color: theme.palette.accent.secondary },
    },
    info: { gridColumn: 2 },
    emptyContainer: { padding: theme.spacing(4), textAlign: 'center' },
    emptyMessage: { fontSize: 20, marginBottom: theme.spacing(1) },
    emptyButtons: { display: 'flex', gap: 6, justifyContent: 'center' },
    button1: { height: 30 },
}))

const CartView = ({ badgeDates }) => {
    const c = useStyles()
    const navigate = useNavigate()
    const dispatch = useDispatch()
    const stored = useSelector((state) => state.get('cart'))
    const cart = stored.toJS()
    const checked = cart.filter((entry) => entry.checked).length

    return (
        <div className={`${c.CartView} fade-in`}>
            {cart.length > 0 && <div className={c.head}>
                <h2 className={c.heading}>Cart items</h2>
                <div className={c.controls}>
                    <Button size="small" color="inherit" disabled={checked === cart.length} onClick={() => dispatch(checkItemInCart('all', true))}>Select all</Button>
                    <Button size="small" color="inherit" disabled={!checked} onClick={() => dispatch(checkItemInCart('all', false))}>Deselect all</Button>
                    <output aria-live="polite">{checked} of {cart.length} selected</output>
                </div>
                <div className={c.legend}>Item types {cartEntryTypes.map((type) => <CartEntryType key={type} type={type} />)}</div>
            </div>}
            <div className={c.content} id="CartViewContent" hidden={!cart.length}>
                <div className={c.list}>
                    {cart.map((entry, index) => {
                        const identity = cartEntryIdentity(entry)
                        return <CartRow key={`${identity}:${index}`} index={index} data={entry} downloaded={badgeDates.get(identity)} />
                    })}
                </div>
            </div>
            {!cart.length && (
                <div className={c.emptyContainer}>
                    <Typography className={c.emptyMessage} variant="h3">Your Cart's Empty</Typography>
                    <div className={c.emptyButtons}>
                        <Button className={c.button1} variant="contained" aria-label="search images button" size="small" onClick={() => navigate(HASH_PATHS.search)}>Search Images</Button>
                        <Button className={c.button1} variant="contained" aria-label="search files button" size="small" onClick={() => navigate(HASH_PATHS.fileExplorer)}>Search Files</Button>
                    </div>
                </div>
            )}
        </div>
    )
}

const CartRow = ({ index, data, downloaded }) => {
    const c = useStyles()
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu()
    const [failedPreviews, setFailedPreviews] = useState([])
    const { type, item } = data
    const { title: name, detail, full } = cartEntryDisplay(type, item)
    const { uri, release_id: releaseId, related } = item
    const isProduct = type === 'image' || type === 'file'

    let open
    let menuItems
    if (isProduct) {
        const recordUri = type === 'file' ? related?.uri || uri : uri
        if (recordUri) {
            open = {
                label: 'Open record detail',
                href: recordPageUrl(recordUri),
                onClick: (event) => {
                    if (isNewTabClick(event) || event.shiftKey || event.altKey) {return}
                    event.preventDefault()
                    dispatch(setRecordData({}))
                    navigate(`${HASH_PATHS.record}?uri=${recordUri}`)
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
    } else if (type === 'directory') {
        const folder = archiveExplorerMenuItem(dispatch, navigate, uri)
        if (folder) {open = { ...folder, label: 'Open folder in Archive Explorer' }}
        menuItems = uri ? [
            {
                label: 'Copy name',
                icon: 'copy',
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
    } else {
        const regex = type === 'regex' && savedCartRegex(item.query)
        const search = type === 'query' && savedCartSearch(item)
        if (regex && getAppConfig().enableArchiveExplorer) {
            open = {
                label: 'Open regex in Archive Explorer',
                onClick: () => {
                    navigate(HASH_PATHS.fileExplorer)
                    dispatch(setModal('regex', regex))
                },
            }
        } else if (search) {
            open = { label: 'Open query in Search', onClick: () => navigate(HASH_PATHS.search, { state: { cartSearch: search } }) }
        }
        menuItems = [{
            label: 'Copy query',
            icon: 'copy',
            onClick: () => {
                copyToClipboard(JSON.stringify(item.query, null, 1))
                dispatch(setSnackBarText('Copied query to clipboard!', 'success'))
            },
        }]
    }

    const [, TypeIcon, , , stripe] = getCartEntryType(type)
    const source = related?.src
    const count = source?.count ?? (isProduct ? 1 : item.total)
    const size = source?.value ?? source?.size ?? item.size
    const browse = related?.browse?.uri
    const previewUrls = [...new Set((item.images || [])
        .filter((value) => value && !value.startsWith('null') && !value.startsWith('undefined'))
        .map((value) => getPDSUrl(value, null, AVAILABLE_URI_SIZES.sm))
        .filter(Boolean))].filter((url) => !failedPreviews.includes(url)).slice(0, previewLimit)
    if (type === 'image' && browse) {
        const url = [getPDSUrl(browse, releaseId, AVAILABLE_URI_SIZES.sm), getPDSUrl(browse, releaseId)]
            .find((candidate) => !failedPreviews.includes(candidate))
        if (url) {previewUrls.push(url)}
    }
    const more = type === 'query' || type === 'regex'
        ? Math.max(0, (item.total ?? count ?? 0) - previewUrls.length)
        : 0

    return (
        <article
            cart-index={index}
            className={c.card}
            style={{ '--stripe': stripe }}
            data-type={type}
            data-selected={Boolean(data.checked)}
            onContextMenu={openContextMenu}
        >
            <div className={c.text}>
                <CartEntryType type={type} />
                <h3 title={name}>{name}</h3>
                {detail && <code title={full}>{detail}</code>}
                {downloaded && <span className={c.downloaded}><CheckIcon />Downloaded {new Date(downloaded).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
            </div>
            <div data-cart-preview className={previewUrls.length ? c.strip : `${c.strip} ${c.glyph}`}>
                {previewUrls.length ? (
                    <>
                        {previewUrls.map((url, previewIndex) => <img key={url} src={url} alt={type === 'image' ? getFilename(uri) : `Browse preview ${previewIndex + 1}`} loading="lazy" onError={() => setFailedPreviews((urls) => urls.concat(url))} />)}
                        {more > 0 && <span className={c.more}>+{more.toLocaleString()}<br />more</span>}
                    </>
                ) : <TypeIcon />}
            </div>
            <div className={c.metrics}>
                <strong>{count == null ? 'Files unknown' : `${count.toLocaleString()} ${count === 1 ? 'file' : 'files'}`}</strong>
                <span>{size == null ? 'Size unknown' : humanFileSize(size)}</span>
            </div>
            <div className={c.actions}>
                {open && <Tooltip title={open.label} arrow><IconButton aria-label={open.label} size="small" href={open.href} onClick={open.onClick}><OpenInNewIcon fontSize="small" /></IconButton></Tooltip>}
                <Tooltip title="Item info and actions" arrow>
                    <IconButton className={c.info} aria-label="Item info and actions" size="small" onClick={openContextMenu}>
                        <InfoOutlinedIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
                <ProductToolbar result={data} isCart cartIndex={index} noHover />
            </div>
            <ContextMenu contextMenu={contextMenu} onClose={closeContextMenu} title={name} items={menuItems} />
        </article>
    )
}

CartView.propTypes = { badgeDates: PropTypes.instanceOf(Map).isRequired }
CartRow.propTypes = {
    index: PropTypes.number.isRequired,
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
            total: PropTypes.number,
            size: PropTypes.number,
        }).isRequired,
    }).isRequired,
}

export default CartView
