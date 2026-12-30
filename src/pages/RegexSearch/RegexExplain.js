import React, { useEffect, useId, useRef, useState } from 'react'
import Popper from '@mui/material/Popper'

const modifiers = [
    { name: 'offset', options: { offset: [0, 0] } },
    { name: 'preventOverflow', options: { padding: 12, rootBoundary: 'viewport' } },
]

const surface = theme => ({
    backgroundColor: theme.palette.swatches.grey.grey0,
    color: theme.palette.text.primary,
    border: `1px solid ${theme.palette.swatches.grey.grey200}`,
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)',
    fontFamily: theme.typography.fontFamily,
})

// Explanation popup shared by the URI cells and the regex tokens. `source` is
// 'hover' (closes when the pointer leaves) or 'tap' (closes on an outside tap).
export default function useRegexExplain(onHelp) {
    const [active, setActive] = useState(null)
    const id = useId()
    const popup = useRef(null)
    const closeTimer = useRef()
    const dismissed = useRef(null)

    const cancelClose = () => window.clearTimeout(closeTimer.current)
    const close = () => {
        cancelClose()
        setActive(null)
    }
    // `element` identifies the explained part; `anchor` may be a virtual element limited to its visible portion.
    const show = (part, element, source, anchor = element) => {
        cancelClose()
        if (source === 'tap' && dismissed.current === element) {return}
        setActive(current => current?.element === element && current.part.text === part.text
            ? current : { part, element, anchor, source })
    }
    const leave = () => {
        cancelClose()
        closeTimer.current = window.setTimeout(() => {
            setActive(current => current?.source === 'hover' ? null : current)
        }, 180)
    }

    useEffect(() => () => window.clearTimeout(closeTimer.current), [])

    useEffect(() => {
        if (!active) {return}
        const onEscape = event => {
            if (event.key === 'Escape') {setActive(null)}
        }
        const onPointerDown = event => {
            if (popup.current?.contains(event.target)) {return}
            // Lets a second tap on the same token dismiss instead of reopening.
            dismissed.current = active.source === 'tap' ? active.element : null
            document.addEventListener('pointerup', () => {
                window.setTimeout(() => { dismissed.current = null })
            }, { once: true })
            setActive(null)
        }
        document.addEventListener('keydown', onEscape)
        document.addEventListener('pointerdown', onPointerDown)
        return () => {
            document.removeEventListener('keydown', onEscape)
            document.removeEventListener('pointerdown', onPointerDown)
        }
    }, [active])

    const popper = active && active.element.isConnected && <Popper open anchorEl={active.anchor} placement="bottom"
        modifiers={modifiers} id={id} role="dialog" aria-label={active.part.label} className="regex-explain-popup"
        onPointerEnter={cancelClose} onPointerLeave={leave} sx={surface}>
        <div ref={popup}>
            <div className="regex-explain-heading"><code>{active.part.text}</code> <span>{active.part.label}</span></div>
            <p>{active.part.description}</p>
            {active.part.example && active.part.example !== active.part.text && <p>Example: <code>{active.part.example}</code></p>}
            <footer><a href="#regex-help-title" onClick={event => {
                event.preventDefault()
                close()
                onHelp()
            }}>See in Regex help →</a></footer>
        </div>
    </Popper>

    return { show, leave, close, element: popper }
}
