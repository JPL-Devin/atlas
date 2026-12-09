import React, { useState, useEffect, useRef } from 'react'
import PropTypes from 'prop-types'
import { useSelector, useStore } from 'react-redux'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { makeStyles } from '@mui/styles'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'

import CartView from './CartView/CartView'
import History from './History/History'
import Panel from './Panel/Panel'
import { downloadMethods } from './Panel/DownloadPreview'
import MobileDownloadBar from './MobileDownloadBar/MobileDownloadBar'
import RemoveFromCartModal from '../Modals/RemoveFromCartModal/RemoveFromCartModal'
import { cartEntryIdentity, historyStorageKey, readHistory, subscribeHistory } from '../../../core/downloaders/downloadHistory'
import { getAppConfig } from '../../../core/appConfig'
import { HASH_PATHS } from '../../../core/constants'
import { restoreCart, setSnackBarText } from '../../../core/redux/actions/actions'

const downloadColumn = 'min(42%, 520px)'
const cartPath = HASH_PATHS.cart
const historyPath = `${cartPath}?view=history`

const useStyles = makeStyles((theme) => ({
    Content: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
    },
    header: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        minHeight: 49, padding: '0 16px 0 8px', flexShrink: 0, gap: 6, background: 'white',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        [theme.breakpoints.down('lg')]: { padding: '0 10px 0 4px', flexWrap: 'wrap' },
    },
    headingGroup: { display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 },
    back: { padding: 4, color: theme.palette.text.primary, '@media (pointer: coarse)': { minWidth: 44, minHeight: 44 } },
    heading: {
        margin: 0, fontSize: 18, fontWeight: 'bold', whiteSpace: 'nowrap',
        [theme.breakpoints.down('sm')]: { fontSize: 16 },
    },
    navigation: {
        display: 'grid', gridTemplateColumns: '1fr 1fr',
        minWidth: 166, height: 36, boxSizing: 'border-box', flexShrink: 0, gap: 2, padding: 2,
        border: `1px solid ${theme.palette.swatches.grey.grey300}`, borderRadius: 6,
        background: theme.palette.swatches.grey.grey100,
        '@media (pointer: coarse)': { height: 50 },
        [theme.breakpoints.down(351)]: { minWidth: 132 },
    },
    segment: {
        'display': 'flex', 'justifyContent': 'center', 'alignItems': 'center', 'gap': 4,
        'minWidth': 0, 'padding': '0 4px', 'borderRadius': 3,
        'fontSize': 12, 'fontWeight': 'bold', 'whiteSpace': 'nowrap', 'textDecoration': 'none',
        'color': theme.palette.accent.secondary,
        [theme.breakpoints.down(351)]: { padding: '0 2px', gap: 3, fontSize: 11 },
        '&:hover': { background: theme.palette.swatches.grey.grey200 },
        '&[aria-current="page"]': { background: theme.palette.accent.secondary, color: 'white' },
    },
    count: { fontVariantNumeric: 'tabular-nums' },
    workspace: {
        flex: 1, display: 'flex', minHeight: 0, padding: '12px 16px 16px', gap: 16,
        [theme.breakpoints.down('lg')]: { padding: '8px 10px 10px', gap: 8 },
    },
    mobile: {
        'flexDirection': 'column',
        '@media (max-height: 500px)': { overflowY: 'auto' },
    },
    side: { width: downloadColumn, height: '100%', flexShrink: 0 },
}))

const Content = (props) => {
    const { isMobile } = props
    const c = useStyles()
    const navigate = useNavigate()
    const [params] = useSearchParams()
    const isHistory = params.get('view') === 'history'
    const title = isHistory ? 'Download history' : 'Cart'
    const store = useStore()
    const cartCount = useSelector((state) => state.get('cart').size)
    const [history, setHistory] = useState(() => readHistory())
    const [union, setUnion] = useState(false)
    const [methodIndex, setMethodIndex] = useState(null)
    const [productKeys, setProductKeys] = useState(null)
    const [filters, setFilters] = useState([])
    const hiddenChecked = useSelector((state) => {
        if (!filters.length || !state.get('cart').some((entry) => filters.includes(entry.get('type')))) { return 0 }
        return state.get('cart').count((entry) => entry.get('checked') && !filters.includes(entry.get('type')))
    })
    const headingRef = useRef(null)
    const focusCartHeading = useRef(false)
    useEffect(() => {
        if (!isHistory && focusCartHeading.current) {
            focusCartHeading.current = false
            headingRef.current?.focus()
        }
    }, [isHistory])
    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - ${title} | PDS-IMG`
    }, [title])
    useEffect(() => {
        const handleStorage = (event) => {
            if (!event.key || event.key === historyStorageKey) {setHistory(readHistory())}
        }
        window.addEventListener('storage', handleStorage)
        const unsubscribe = subscribeHistory(setHistory)
        return () => { unsubscribe(); window.removeEventListener('storage', handleStorage) }
    }, [])
    const badgeDates = new Map()
    history.filter((entry) => entry.method === 'zip' && entry.status === 'Completed').forEach((entry) => {
        entry.items.forEach((item) => {
            const identity = cartEntryIdentity(item)
            const previous = badgeDates.get(identity)
            if (!previous || entry.date > previous) {badgeDates.set(identity, entry.date)}
        })
    })
    const restore = (entry) => {
        if (!entry.items.length) {return null}
        const previousCart = store.getState().get('cart')
        try {
            store.dispatch(restoreCart(entry.items, false, true))
        } catch {
            store.dispatch(setSnackBarText('Could not restore the cart. Check your browser storage and try again.', 'error'))
            return null
        }
        const nextCart = store.getState().get('cart')
        const added = nextCart.size - previousCart.size
        const index = downloadMethods.indexOf(entry.method)
        setMethodIndex(index < 0 ? null : index)
        setProductKeys(entry.productKeys)
        setUnion(Boolean(entry.union))
        setFilters([])
        return added
    }
    const segment = (label, count, to, active) => (
        <Link className={c.segment} to={to} aria-current={active ? 'page' : undefined}
            onClick={active ? (event) => event.preventDefault() : undefined}>
            {label} <span className={c.count}>{count}</span>
        </Link>
    )

    const review = { union, setUnion, methodIndex, setMethodIndex, productKeys, setProductKeys, hiddenChecked }
    return (
        <div className={c.Content}>
            <header className={c.header}>
                <div className={c.headingGroup}>
                    <Tooltip title="Back" arrow>
                        <IconButton aria-label="return" className={c.back} onClick={() => {
                            if (window.history.state?.idx > 0) { navigate(-1) }
                            else { navigate(isHistory ? cartPath : HASH_PATHS.search, { replace: true }) }
                        }}>
                            <ChevronLeftIcon />
                        </IconButton>
                    </Tooltip>
                    <h2 className={c.heading} ref={headingRef} tabIndex={-1}>{title}</h2>
                </div>
                <nav className={c.navigation} aria-label="Cart and download history">
                    {segment('Cart', cartCount, cartPath, !isHistory)}
                    {segment('History', history.length, historyPath, isHistory)}
                </nav>
            </header>
            {!isHistory && <div className={[c.workspace, isMobile && c.mobile].filter(Boolean).join(' ')}>
                <CartView badgeDates={badgeDates} filters={filters} setFilters={setFilters} />
                {cartCount > 0 && (isMobile ? <MobileDownloadBar {...review} /> :
                    <div className={c.side}><Panel {...review} /></div>)}
            </div>}
            {isHistory && (
                <div className={c.workspace}>
                    <History entries={history} onRestore={restore} onViewCart={() => { focusCartHeading.current = true }} />
                </div>
            )}
            <RemoveFromCartModal />
        </div>
    )
}

Content.propTypes = { isMobile: PropTypes.bool }

export default Content
