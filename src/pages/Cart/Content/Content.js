import React, { useState, useEffect } from 'react'
import PropTypes from 'prop-types'
import { useSelector, useDispatch } from 'react-redux'

import { makeStyles } from '@mui/styles'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import HistoryIcon from '@mui/icons-material/History'
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined'

import CartView from './CartView/CartView'
import History from './History/History'
import Panel from './Panel/Panel'
import MobileDownloadBar from './MobileDownloadBar/MobileDownloadBar'
import RemoveFromCartModal from '../Modals/RemoveFromCartModal/RemoveFromCartModal'
import { cartEntryIdentity, historyStorageKey, readHistory, subscribeHistory } from '../../../core/downloaders/downloadHistory'
import { restoreCart, setSnackBarText } from '../../../core/redux/actions/actions'

const downloadColumn = 'min(42%, 520px)'

const useStyles = makeStyles((theme) => ({
    Content: {
        width: '100%',
        height: `calc(100% - ${theme.headHeights[1]}px)`,
        display: 'flex',
        flexDirection: 'column',
    },
    tabColumns: {
        display: 'grid',
        gridTemplateColumns: `minmax(0, 1fr) ${downloadColumn}`,
        gap: 16,
        marginInline: 16,
        [theme.breakpoints.down('lg')]: { gridTemplateColumns: 'minmax(0, 1fr)', marginInline: 10 },
    },
    tabs: {
        background: 'white',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRadius: 8,
        '& .MuiTab-root': {
            minHeight: 48, minWidth: 0, paddingInline: 12, gap: 6, opacity: 1,
            textTransform: 'none', fontWeight: 700, fontSize: 15, color: theme.palette.text.primary,
            '& .MuiTab-iconWrapper': { fontSize: 19, margin: 0 },
        },
        '& .MuiTab-root.Mui-selected': { color: theme.palette.accent.secondary, background: theme.palette.swatches.blue.blue50, fontWeight: 'bold' },
        '& .MuiTabs-indicator': { height: 3, backgroundColor: theme.palette.accent.main },
        [theme.breakpoints.down('sm')]: {
            '& .MuiTab-root': { paddingInline: 8, gap: 5, fontSize: 14 },
        },
    },
    tabCount: {
        display: 'inline-block', minWidth: 20, padding: '1px 5px', borderRadius: 10,
        background: theme.palette.swatches.grey.grey100, fontSize: 12, textAlign: 'center',
    },
    historyLabel: {
        [theme.breakpoints.down('sm')]: { display: 'none' },
    },
    shortHistoryLabel: {
        display: 'none',
        [theme.breakpoints.down('sm')]: { display: 'inline' },
    },
    workspace: {
        flex: 1, display: 'flex', minHeight: 0, padding: '12px 16px 16px', gap: 16,
        [theme.breakpoints.down('lg')]: { padding: '8px 10px 10px', gap: 8 },
        '&[hidden]': { display: 'none' },
    },
    mobile: { flexDirection: 'column' },
    side: { width: downloadColumn, height: '100%', flexShrink: 0 },
}))

const Content = (props) => {
    const { isMobile, tab, setTab } = props
    const c = useStyles()
    const dispatch = useDispatch()
    const cartCount = useSelector((state) => state.get('cart').size)
    const [history, setHistory] = useState(() => readHistory())
    const [union, setUnion] = useState(false)
    const [restored, setRestored] = useState(null)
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
    const restore = (entry, replace, again = false) => {
        dispatch(restoreCart(entry.items, replace, again))
        setRestored((previous) => ({ ...entry, restoreId: (previous?.restoreId || 0) + 1 }))
        setUnion(Boolean(entry.union))
        setTab('cart')
        dispatch(setSnackBarText(
            again ? 'Review the restored settings to download again.' : 'Download restored to your cart.',
            again ? 'info' : 'success'
        ))
        document.getElementById('cart-tab')?.focus()
    }

    return (
        <div className={c.Content}>
            <div className={c.tabColumns}>
                <Tabs className={c.tabs} aria-label="Cart and download history" value={tab} onChange={(_, value) => setTab(value)}>
                    <Tab id="cart-tab" aria-controls="cart-tab-panel" value="cart" icon={<ShoppingCartOutlinedIcon />} iconPosition="start"
                        label={<>Cart <span className={c.tabCount}>{cartCount}</span></>} />
                    <Tab id="history-tab" aria-controls="history-tab-panel" value="history" icon={<HistoryIcon />} iconPosition="start"
                        aria-label={`Previously downloaded ${history.length}`}
                        label={<><span className={c.historyLabel}>Previously downloaded</span><span className={c.shortHistoryLabel}>History</span><span className={c.tabCount}>{history.length}</span></>} />
                </Tabs>
            </div>
            <div className={[c.workspace, isMobile && c.mobile].filter(Boolean).join(' ')} id="cart-tab-panel" role="tabpanel" aria-labelledby="cart-tab" hidden={tab !== 'cart'}>
                <CartView badgeDates={badgeDates} />
                {isMobile ? <MobileDownloadBar key={restored?.restoreId} union={union} setUnion={setUnion} restored={restored} /> :
                    <div className={c.side}><Panel key={restored?.restoreId} union={union} setUnion={setUnion} restored={restored} /></div>}
            </div>
            <div className={c.workspace} id="history-tab-panel" role="tabpanel" aria-labelledby="history-tab" hidden={tab !== 'history'}>
                <History entries={history} onRestore={restore} onViewCart={() => setTab('cart')} />
            </div>
            <RemoveFromCartModal />
        </div>
    )
}

Content.propTypes = { isMobile: PropTypes.bool, tab: PropTypes.string.isRequired, setTab: PropTypes.func.isRequired, }

export default Content
