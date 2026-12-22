import React from 'react'
import PropTypes from 'prop-types'
import { makeStyles } from '@mui/styles'
import Tooltip from '@mui/material/Tooltip'
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined'
import { getDisplayName } from '../../core/constants'
import { getInstrumentsForRecord } from '../../core/blurbs'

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

export function InstrumentTooltipContent({ infos, showMission = false }) {
    const c = useStyles()
    const list = Array.isArray(infos) ? infos.filter(Boolean) : infos ? [infos] : []
    if (!list.length) {
        return null
    }

    const isCollision = list.length > 1 && list.every((item) => item.mission)
    const rawKey = list[0]?.matchedKey

    return (
        <div className={c.tooltipBody}>
            {isCollision && rawKey && (
                <div className={c.collisionHeader}>
                    {rawKey} is used by {list.length} missions
                </div>
            )}
            {list.map((info) => {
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
})

InstrumentTooltipContent.propTypes = {
    infos: PropTypes.oneOfType([instrumentShape, PropTypes.arrayOf(instrumentShape)]),
    showMission: PropTypes.bool,
}

export function InstrumentTooltip({
    infos,
    showMission = false,
    placement = 'top',
    enterDelay = 150,
    children,
    ...rest
}) {
    const list = Array.isArray(infos) ? infos.filter(Boolean) : infos ? [infos] : []
    if (!list.length) {
        return children
    }

    return (
        <Tooltip
            title={<InstrumentTooltipContent infos={list} showMission={showMission} />}
            placement={placement}
            arrow
            enterDelay={enterDelay}
            componentsProps={tooltipSlotProps}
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
    const entries = getInstrumentsForRecord(mission, instruments)
    if (!entries.length) {
        return null
    }

    const label = entries.length > 1 && heading === 'Instrument' ? 'Instruments' : heading

    return (
        <div className={className || c.cardSection}>
            {label && <div className={headingClassName}>{label}</div>}
            <div className={c.cardList}>
                {entries.map((info) => {
                    const subParts = []
                    if (info.fullName && info.fullName !== info.name) {
                        subParts.push(info.fullName)
                    }
                    if (info.variantNote) {
                        subParts.push(info.variantNote)
                    }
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
