import React, { useEffect, useMemo, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { makeStyles } from '@mui/styles'
import Tooltip from '@mui/material/Tooltip'
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined'
import { getDisplayName } from '../../core/constants'
import { getInstrumentsForRecord } from '../../core/blurbs'
import { buildPdsContextLink, usePdsContext } from '../../core/pdsContext'

const useStyles = makeStyles((theme) => ({
    tooltipBody: {
        padding: '2px 2px',
        color: theme.palette.text.primary,
        fontFamily: theme.typography.fontFamily,
    },
    collisionHeader: {
        fontSize: '11px',
        fontWeight: 600,
        color: theme.palette.swatches.grey.grey500,
        marginBottom: '6px',
    },
    entry: {
        '& + &': {
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
        },
    },
    headerRow: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        marginBottom: '2px',
    },
    name: {
        fontSize: '13px',
        fontWeight: 600,
        color: theme.palette.text.primary,
        lineHeight: 1.3,
    },
    typePill: {
        flexShrink: 0,
        fontSize: '10px',
        fontWeight: 600,
        lineHeight: 1.2,
        padding: '2px 6px',
        borderRadius: '3px',
        background: theme.palette.swatches.blue.blue50,
        color: theme.palette.swatches.blue.blue700,
    },
    subtitle: {
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey500,
        lineHeight: 1.35,
        marginBottom: '4px',
    },
    blurb: {
        fontSize: '12px',
        lineHeight: 1.45,
        color: theme.palette.swatches.grey.grey600,
        margin: 0,
    },
    sourceFooter: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        marginTop: '6px',
        paddingTop: '5px',
        borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey500,
    },
    sourceLink: {
        color: theme.palette.swatches.blue.blue700,
        textDecoration: 'none',
        fontWeight: 500,
        '&:hover': {
            textDecoration: 'underline',
        },
    },
    hotkeyHint: {
        fontSize: '10px',
        fontFamily: 'monospace',
        padding: '1px 5px',
        borderRadius: '3px',
        background: theme.palette.swatches.grey.grey100,
        border: `1px solid ${theme.palette.swatches.grey.grey300}`,
        color: theme.palette.swatches.grey.grey600,
    },
    cardSection: {
        marginTop: '14px',
    },
    cardList: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
    },
    card: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: '10px',
        padding: '10px 12px',
        borderRadius: '4px',
        background: theme.palette.swatches.grey.grey100,
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    cardIcon: {
        flexShrink: 0,
        width: '26px',
        height: '26px',
        borderRadius: '4px',
        background: theme.palette.swatches.blue.blue50,
        color: theme.palette.swatches.blue.blue700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: '1px',
    },
    cardContent: {
        flex: 1,
        minWidth: 0,
    },
}))

const tooltipSlotProps = {
    tooltip: {
        sx: (theme) => ({
            backgroundColor: theme.palette.swatches.grey.grey0,
            color: theme.palette.text.primary,
            border: `1px solid ${theme.palette.swatches.grey.grey200}`,
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)',
            borderRadius: '4px',
            padding: '10px 12px',
            maxWidth: '300px',
        }),
    },
    arrow: {
        sx: (theme) => ({
            color: theme.palette.swatches.grey.grey0,
            '&::before': {
                border: `1px solid ${theme.palette.swatches.grey.grey200}`,
            },
        }),
    },
}

export function InstrumentTooltipContent({
    infos,
    showMission = false,
    showHotkeyHint = false,
}) {
    const c = useStyles()
    const list = Array.isArray(infos) ? infos.filter(Boolean) : infos ? [infos] : []
    if (!list.length) {
        return null
    }

    const isCollision = list.length > 1 && list.every((item) => item.mission)
    const rawKey = list[0]?.matchedKey
    const firstContextIndex = list.findIndex((item) =>
        Boolean(item?.contextUrl || buildPdsContextLink(item?.pdsLid))
    )

    return (
        <div className={c.tooltipBody}>
            {isCollision && rawKey && (
                <div className={c.collisionHeader}>
                    {rawKey} is used by {list.length} missions
                </div>
            )}
            {list.map((info, index) => {
                const subParts = []
                if (isCollision || showMission || (info.missions && info.missions.length > 0)) {
                    const missionKeys =
                        info.missions && info.missions.length > 0
                            ? info.missions
                            : info.mission
                              ? [info.mission]
                              : []
                    const missionLabels = missionKeys
                        .map((m) => getDisplayName(m) || m)
                        .filter(Boolean)
                    if (missionLabels.length > 0) {
                        subParts.push(missionLabels.join(', '))
                    }
                }
                if (info.fullName && info.fullName !== info.name) {
                    subParts.push(info.fullName)
                }
                if (info.variantNote) {
                    subParts.push(info.variantNote)
                }
                const contextUrl = info.contextUrl || buildPdsContextLink(info.pdsLid)
                return (
                    <div key={`${info.mission || 'unknown'}:${info.id}`} className={c.entry}>
                        <div className={c.headerRow}>
                            <span className={c.name}>{info.name}</span>
                            {info.type && <span className={c.typePill}>{info.type}</span>}
                        </div>
                        {subParts.length > 0 && (
                            <div className={c.subtitle}>{subParts.join(' · ')}</div>
                        )}
                        {info.blurb && <p className={c.blurb}>{info.blurb}</p>}
                        {contextUrl && (
                            <div className={c.sourceFooter}>
                                <a
                                    className={c.sourceLink}
                                    href={contextUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    PDS Context
                                </a>
                                {showHotkeyHint && index === firstContextIndex && (
                                    <span className={c.hotkeyHint}>Shift+O</span>
                                )}
                            </div>
                        )}
                    </div>
                )
            })}
        </div>
    )
}

const instrumentShape = PropTypes.shape({
    id: PropTypes.string,
    mission: PropTypes.string,
    missions: PropTypes.arrayOf(PropTypes.string),
    name: PropTypes.string,
    fullName: PropTypes.string,
    type: PropTypes.string,
    blurb: PropTypes.string,
    matchedKey: PropTypes.string,
    variantNote: PropTypes.string,
    pdsLid: PropTypes.string,
    contextUrl: PropTypes.string,
    preferCuratedBlurb: PropTypes.bool,
})

InstrumentTooltipContent.propTypes = {
    infos: PropTypes.oneOfType([instrumentShape, PropTypes.arrayOf(instrumentShape)]),
    showMission: PropTypes.bool,
    showHotkeyHint: PropTypes.bool,
}

const NON_TEXT_INPUT_TYPES = new Set([
    'checkbox',
    'radio',
    'button',
    'submit',
    'reset',
    'range',
    'color',
    'file',
])

const activeTooltipEntries = []

const handleGlobalTooltipKeyDown = (event) => {
    if (!activeTooltipEntries.length) {
        return
    }
    const target = event.target
    const tag = target?.tagName?.toUpperCase()
    const isTextInput =
        tag === 'INPUT' && !NON_TEXT_INPUT_TYPES.has((target.type || 'text').toLowerCase())
    if (
        isTextInput ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
    ) {
        return
    }

    if (
        event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'o'
    ) {
        let winner = null
        if (target && typeof target === 'object') {
            for (let i = activeTooltipEntries.length - 1; i >= 0; i -= 1) {
                const candidate = activeTooltipEntries[i]
                if (candidate.triggerEl && candidate.triggerEl.contains(target)) {
                    winner = candidate
                    break
                }
            }
        }
        if (!winner) {
            winner = activeTooltipEntries[activeTooltipEntries.length - 1]
        }
        if (!winner?.url) {
            return
        }
        event.preventDefault()
        event.stopPropagation()
        window.open(winner.url, '_blank', 'noopener,noreferrer')
    }
}

export function InstrumentTooltip({
    infos,
    showMission = false,
    placement = 'top',
    enterDelay = 150,
    onOpen,
    onClose,
    children,
    ...rest
}) {
    const [open, setOpen] = useState(false)
    const triggerElRef = useRef(null)
    const list = useMemo(
        () => (Array.isArray(infos) ? infos.filter(Boolean) : infos ? [infos] : []),
        [infos]
    )
    const enrichedList = usePdsContext(list, open)
    const primaryContextUrl =
        enrichedList
            .map((item) => item?.contextUrl || buildPdsContextLink(item?.pdsLid))
            .find(Boolean) || null

    useEffect(() => {
        if (!open || !primaryContextUrl) {
            return undefined
        }

        const entry = {
            url: primaryContextUrl,
            triggerEl: triggerElRef.current,
        }
        if (activeTooltipEntries.length === 0) {
            window.addEventListener('keydown', handleGlobalTooltipKeyDown, true)
        }
        activeTooltipEntries.push(entry)

        return () => {
            const idx = activeTooltipEntries.indexOf(entry)
            if (idx !== -1) {
                activeTooltipEntries.splice(idx, 1)
            }
            if (activeTooltipEntries.length === 0) {
                window.removeEventListener('keydown', handleGlobalTooltipKeyDown, true)
            }
        }
    }, [open, primaryContextUrl])

    if (!list.length) {
        return children
    }

    return (
        <Tooltip
            title={
                <InstrumentTooltipContent
                    infos={enrichedList}
                    showMission={showMission}
                    showHotkeyHint
                />
            }
            placement={placement}
            arrow
            enterDelay={enterDelay}
            componentsProps={tooltipSlotProps}
            onOpen={(event) => {
                triggerElRef.current = event?.currentTarget || null
                setOpen(true)
                if (onOpen) {
                    onOpen(event)
                }
            }}
            onClose={(event) => {
                setOpen(false)
                if (onClose) {
                    onClose(event)
                }
            }}
            {...rest}
        >
            {children}
        </Tooltip>
    )
}

InstrumentTooltip.propTypes = {
    infos: PropTypes.oneOfType([instrumentShape, PropTypes.arrayOf(instrumentShape)]),
    showMission: PropTypes.bool,
    placement: PropTypes.string,
    enterDelay: PropTypes.number,
    onOpen: PropTypes.func,
    onClose: PropTypes.func,
    children: PropTypes.node.isRequired,
}

export function InstrumentCard({
    mission,
    instruments,
    heading = 'Instrument',
    headingClassName,
    className,
}) {
    const c = useStyles()
    const entries = useMemo(
        () => getInstrumentsForRecord(mission, instruments),
        [mission, instruments]
    )
    const enrichedEntries = usePdsContext(entries, entries.length > 0)
    if (!enrichedEntries.length) {
        return null
    }

    const label = enrichedEntries.length > 1 && heading === 'Instrument' ? 'Instruments' : heading

    return (
        <div className={className || c.cardSection}>
            {label && <div className={headingClassName}>{label}</div>}
            <div className={c.cardList}>
                {enrichedEntries.map((info) => {
                    const subParts = []
                    if (info.fullName && info.fullName !== info.name) {
                        subParts.push(info.fullName)
                    }
                    if (info.variantNote) {
                        subParts.push(info.variantNote)
                    }
                    const contextUrl = info.contextUrl || buildPdsContextLink(info.pdsLid)
                    return (
                        <div
                            key={`${info.mission}:${info.id}`}
                            className={`${c.card} InstrumentBlurbCard`}
                        >
                            <div className={c.cardIcon}>
                                <PhotoCameraOutlinedIcon style={{ fontSize: 16 }} />
                            </div>
                            <div className={c.cardContent}>
                                <div className={c.headerRow}>
                                    <span className={c.name}>{info.name}</span>
                                    {info.type && <span className={c.typePill}>{info.type}</span>}
                                </div>
                                {subParts.length > 0 && (
                                    <div className={c.subtitle}>{subParts.join(' · ')}</div>
                                )}
                                {info.blurb && <p className={c.blurb}>{info.blurb}</p>}
                                {contextUrl && (
                                    <div className={c.sourceFooter}>
                                        <a
                                            className={c.sourceLink}
                                            href={contextUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            PDS Context
                                        </a>
                                    </div>
                                )}
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

InstrumentCard.propTypes = {
    mission: PropTypes.string,
    instruments: PropTypes.oneOfType([PropTypes.string, PropTypes.arrayOf(PropTypes.string)]),
    heading: PropTypes.string,
    headingClassName: PropTypes.string,
    className: PropTypes.string,
}
