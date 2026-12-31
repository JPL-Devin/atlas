import React, { useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import CloseIcon from '@mui/icons-material/Close'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'

import { setModal, removeFromCart } from '../../../../core/redux/actions/actions'
import { cartEntryDisplay } from '../../Content/cartEntryDisplay'
import { dialogButton, dialogIconButton } from '../../cartDialogControls'

const neutralStates = {
    '&:hover, &.Mui-focusVisible': { color: 'accent.secondary', bgcolor: '#e6efff' },
    '&:active': { color: 'accent.secondary', bgcolor: '#d7e6fd' },
    '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'accent.main', outlineOffset: '-3px' },
}

export default function RemoveFromCartModal() {
    const dispatch = useDispatch()
    const cancel = useRef(null)
    const modal = useSelector((state) => state.getIn(['modals', 'removeFromCart']))
    const cart = useSelector((state) => state.get('cart'))
    const type = modal?.get?.('type')
    const index = modal?.get?.('index')
    const entry = type === 'single' ? cart.get(index)?.toJS() : null
    const count = type === 'selected' ? cart.count((item) => item.get('checked') === true) : cart.size
    const title = type === 'all' ? 'Empty cart?' : type === 'selected' ? 'Remove selected items?' : 'Remove item from cart?'
    const summary = entry ? cartEntryDisplay(entry.type, entry.item).title : `${count} ${count === 1 ? 'item' : 'items'}`
    const close = () => dispatch(setModal(false))
    const removed = useRef(null)
    const [announcement, setAnnouncement] = useState('')

    // The control that opened the dialog is gone or disabled once its items are
    // removed, so focus the row that took their place, or the empty cart heading.
    const restoreFocus = () => {
        if (removed.current == null) {
            return
        }
        const { position, message } = removed.current
        removed.current = null
        // Announced once the dialog no longer hides the page from screen readers.
        setAnnouncement(message)
        // Runs after the dialog has handed focus back.
        setTimeout(() => {
            const focused = document.activeElement
            if (focused && focused !== document.body && !focused.disabled) {
                return
            }
            const rows = [...document.querySelectorAll('#CartViewContent [cart-index]')]
            const row = rows[Math.min(position, rows.length - 1)]
            const target = row?.querySelector('input[type="checkbox"]') || document.getElementById('cart-empty-heading')
            target?.focus()
        }, 0)
    }

    return (
        <>
        <Box role="status" sx={{ position: 'absolute', width: '1px', height: '1px', m: '-1px', p: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}>
            {announcement}
        </Box>
        <Dialog open={Boolean(type)} onClose={close} aria-labelledby="remove-from-cart-title" aria-describedby="remove-from-cart-message"
            TransitionProps={{ onEnter: () => setAnnouncement(''), onEntered: () => cancel.current?.focus(), onExited: restoreFocus }}
            fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 2, m: { xs: 2, sm: 4 }, width: { xs: 'calc(100% - 32px)', sm: '100%' } } }}>
            <DialogTitle id="remove-from-cart-title" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2.5, py: 2, fontWeight: 700 }}>
                <Box sx={{ display: 'grid', placeItems: 'center', width: 40, height: 40, flexShrink: 0, borderRadius: 2,
                    color: 'error.dark', bgcolor: (theme) => theme.palette.error.light + '22' }}>
                    <DeleteOutlineIcon />
                </Box>
                <Box component="span" sx={{ flex: 1, lineHeight: 1.25 }}>{title}</Box>
                <IconButton aria-label="close modal" onClick={close} sx={{ ...dialogIconButton,
                    color: 'swatches.grey.grey600', ...neutralStates }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>
            <DialogContent sx={{ px: 2.5 }}>
                <Typography sx={{ bgcolor: 'swatches.grey.grey100', borderRadius: 1, p: 1.5, fontWeight: 700, overflowWrap: 'anywhere' }}>
                    {summary}
                </Typography>
                <Typography id="remove-from-cart-message" variant="body2" sx={{ mt: 1.5, color: 'swatches.grey.grey600' }}>
                    This only removes {type === 'single' || count === 1 ? 'this item' : 'these items'} from your cart. Downloaded files and download history aren’t changed.
                </Typography>
            </DialogContent>
            <DialogActions disableSpacing sx={{ gap: 1, justifyContent: 'flex-end', bgcolor: 'background.paper', px: 2.5, pb: 2, pt: 0.5 }}>
                <Button ref={cancel} variant="outlined" aria-label="no button" onClick={close}
                    sx={{ ...dialogButton, color: 'text.primary', borderColor: 'divider', ...neutralStates,
                        '&:hover, &.Mui-focusVisible': { ...neutralStates['&:hover, &.Mui-focusVisible'], borderColor: 'accent.secondary' } }}>Cancel</Button>
                <Button variant="contained" color="error" disableElevation aria-label="yes button"
                    sx={{ ...dialogButton, bgcolor: 'error.dark', color: 'error.contrastText',
                        '&:hover, &.Mui-focusVisible': { bgcolor: '#a51d1d', color: 'error.contrastText' },
                        '&:active': { bgcolor: '#891717', color: 'error.contrastText' },
                        '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'error.dark', outlineOffset: '2px' } }} onClick={() => {
                    const rows = [...document.querySelectorAll('#CartViewContent [cart-index]')]
                    removed.current = {
                        position: type === 'single' ? Math.max(0, rows.findIndex((el) => Number(el.getAttribute('cart-index')) === index)) : 0,
                        message: `Removed ${summary} from cart`,
                    }
                    dispatch(removeFromCart(index))
                    close()
                }}>
                    {type === 'all' ? 'Empty cart' : 'Remove'}
                </Button>
            </DialogActions>
        </Dialog>
        </>
    )
}
