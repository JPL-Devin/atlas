import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import Popper from '@mui/material/Popper'
import { explainRegex } from '../../core/regexExplain'

const modifiers = [
    { name: 'offset', options: { offset: [0, 8] } },
    { name: 'preventOverflow', options: { padding: 12, rootBoundary: 'viewport' } },
    { name: 'arrow', options: { padding: 8 } },
]

const surface = theme => ({
    backgroundColor: theme.palette.swatches.grey.grey0,
    color: theme.palette.text.primary,
    border: `1px solid ${theme.palette.swatches.grey.grey200}`,
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)',
    fontFamily: theme.typography.fontFamily,
})

export default function RegexComposed({ segments, remainder, onHelp }) {
    const sections = useMemo(() => explainRegex({ segments, remainder }), [segments, remainder])
    const [active, setActive] = useState(null)
    const current = sections.includes(active?.part) ? active : null
    const id = useId()
    const composed = useRef(null)
    const popup = useRef(null)
    const helpLink = useRef(null)
    const closeTimer = useRef()
    const restoreFocus = useRef(false)

    function cancelClose() {
        window.clearTimeout(closeTimer.current)
    }

    function close() {
        cancelClose()
        setActive(null)
    }

    function open(part, anchor, source, focusHelp = false) {
        cancelClose()
        setActive({ part, anchor, source, focusHelp })
    }

    function leave() {
        cancelClose()
        if (!current || current.source === 'click') {return}
        closeTimer.current = window.setTimeout(() => {
            if (!popup.current?.contains(document.activeElement) && !current.anchor.matches(':focus-visible')) {
                setActive(null)
            }
        }, 180)
    }

    useEffect(() => () => window.clearTimeout(closeTimer.current), [])

    useEffect(() => {
        if (!current) {return}
        if (current.focusHelp) {helpLink.current?.focus()}
        const onEscape = event => {
            if (event.key !== 'Escape') {return}
            if (popup.current?.contains(document.activeElement)) {
                restoreFocus.current = true
                current.anchor.focus()
                restoreFocus.current = false
            }
            window.clearTimeout(closeTimer.current)
            setActive(null)
        }
        const onOutsidePointerDown = event => {
            const token = event.target.closest('.regex-explain-token')
            if (composed.current?.contains(token) || popup.current?.contains(event.target)) {return}
            window.clearTimeout(closeTimer.current)
            setActive(null)
        }
        document.addEventListener('keydown', onEscape)
        document.addEventListener('pointerdown', onOutsidePointerDown)
        return () => {
            document.removeEventListener('keydown', onEscape)
            document.removeEventListener('pointerdown', onOutsidePointerDown)
        }
    }, [current])

    return <div ref={composed} className="regex-composed">
        <strong>Composed regex</strong>
        <code>{sections.map((part, index) => {
            const key = `${index}:${part.text}`
            if (!part.label) {return <React.Fragment key={key}>{part.text}</React.Fragment>}
            const expanded = current?.part === part
            return <button key={key} type="button"
                className={`regex-explain-token regex-explain-${part.kind}`}
                aria-label={`${part.label}: ${part.text}`} aria-expanded={expanded} aria-haspopup="dialog"
                aria-controls={expanded ? id : undefined} aria-keyshortcuts="ArrowDown"
                onPointerEnter={event => {
                    if (event.pointerType !== 'mouse' || current?.source === 'click') {return}
                    if (expanded) {cancelClose()}
                    else {open(part, event.currentTarget, 'hover')}
                }}
                onPointerLeave={event => {
                    if (expanded && event.pointerType === 'mouse') {leave()}
                }}
                onFocus={event => {
                    if (!restoreFocus.current && event.currentTarget.matches(':focus-visible')) {
                        open(part, event.currentTarget, 'focus')
                    }
                }}
                onBlur={event => {
                    if (expanded && !popup.current?.contains(event.relatedTarget) && current.source !== 'click') {
                        leave()
                    }
                }}
                onClick={event => {
                    if (event.detail === 0) {open(part, event.currentTarget, 'focus', true)}
                    else if (expanded && current.source === 'click') {close()}
                    else {open(part, event.currentTarget, 'click')}
                }}
                onKeyDown={event => {
                    if (event.key === 'ArrowDown') {
                        event.preventDefault()
                        open(part, event.currentTarget, 'focus', true)
                    }
                }}>{part.text}</button>
        })}</code>
        {current && <Popper open anchorEl={current.anchor} placement="bottom" modifiers={modifiers}
            id={id} role="dialog" aria-label={current.part.label} className="regex-explain-popup"
            onPointerEnter={cancelClose} onPointerLeave={leave} sx={surface}>
            <div ref={popup} onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== current.anchor
                    && current.source !== 'click') {leave()}
            }}>
                <span data-popper-arrow className="regex-explain-arrow" aria-hidden="true" />
                <div className="regex-explain-heading"><code>{current.part.text}</code> <span>{current.part.label}</span></div>
                <p>{current.part.description}</p>
                {current.part.example && <p>Example: <code>{current.part.example}</code></p>}
                <footer><a ref={helpLink} href="#regex-help-title" onClick={event => {
                    event.preventDefault()
                    close()
                    onHelp()
                }}>See in Regex help →</a></footer>
            </div>
        </Popper>}
    </div>
}

RegexComposed.propTypes = {
    segments: PropTypes.arrayOf(PropTypes.object),
    remainder: PropTypes.string.isRequired,
    onHelp: PropTypes.func.isRequired,
}
