import React from 'react'
import PropTypes from 'prop-types'
import { makeStyles } from '@mui/styles'
import { clsx } from 'clsx'

const useStyles = makeStyles((theme) => ({
    footer: {
        'position': 'sticky',
        'bottom': 0,
        'zIndex': 1,
        'display': 'flex',
        'alignItems': 'center',
        'justifyContent': 'space-between',
        'gap': theme.spacing(2),
        'padding': `6px ${theme.spacing(2)}`,
        'marginTop': theme.spacing(1),
        'marginBottom': `-${theme.spacing(2)}`,
        'borderTop': '1px solid rgba(0, 0, 0, 0.08)',
        'background': '#F8F8F8',
        'cursor': 'pointer',
        'userSelect': 'none',
        'transition': 'background 0.15s ease',
        '&:hover': {
            background: '#F2F2F2',
        },
    },
    footerZero: {
        '& $labelName': {
            color: theme.palette.swatches.grey.grey500,
        },
        '& $switchWrapper': {
            opacity: 0.55,
        },
    },
    labelGroup: {
        display: 'flex',
        alignItems: 'center',
        minWidth: 0,
        fontSize: '12px',
        lineHeight: '16px',
        fontWeight: 400,
    },
    labelName: {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        color: theme.palette.swatches.grey.grey700,
    },
    labelCount: {
        flexShrink: 0,
        paddingLeft: '4px',
        color: theme.palette.swatches.grey.grey500,
    },
    switchWrapper: {
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        flexShrink: 0,
        width: '28px',
        height: '16px',
    },
    input: {
        'position': 'absolute',
        'top': 0,
        'left': 0,
        'width': '100%',
        'height': '100%',
        'margin': 0,
        'padding': 0,
        'opacity': 0,
        'cursor': 'pointer',
        'zIndex': 1,
        '&:focus-visible + $track': {
            outline: '2px solid rgba(49, 124, 255, 0.45)',
            outlineOffset: '1px',
        },
    },
    track: {
        boxSizing: 'border-box',
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        width: '28px',
        height: '16px',
        padding: '1px',
        borderRadius: '9999px',
        border: '1px solid rgba(0, 0, 0, 0.08)',
        backgroundColor: 'rgba(0, 0, 0, 0.06)',
        transition: 'background-color 0.15s ease, border-color 0.15s ease',
    },
    trackChecked: {
        backgroundColor: '#317CFF',
        borderColor: 'transparent',
    },
    thumb: {
        boxSizing: 'border-box',
        display: 'block',
        width: '12px',
        height: '12px',
        borderRadius: '9999px',
        backgroundColor: '#FFFFFF',
        border: '1px solid rgba(0, 0, 0, 0.1)',
        boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        transition: 'transform 0.15s ease',
    },
    thumbChecked: {
        transform: 'translateX(12px)',
    },
}))

const MissingToggle = ({ checked, count, onToggle, label = 'Only null', className }) => {
    const c = useStyles()
    const hasCount = typeof count === 'number'
    const formattedCount = hasCount ? count.toLocaleString() : null

    return (
        <label
            className={clsx(
                c.footer,
                { [c.footerZero]: hasCount && count === 0 && !checked },
                className
            )}
        >
            <span className={c.labelGroup}>
                <span className={c.labelName}>{label}</span>
                {hasCount && <span className={c.labelCount}>({formattedCount})</span>}
            </span>
            <span className={c.switchWrapper}>
                <input
                    type="checkbox"
                    className={c.input}
                    checked={checked}
                    onChange={(e) => onToggle(e.target.checked)}
                    aria-label={label}
                />
                <span
                    aria-hidden="true"
                    className={clsx(c.track, { [c.trackChecked]: checked })}
                >
                    <span className={clsx(c.thumb, { [c.thumbChecked]: checked })} />
                </span>
            </span>
        </label>
    )
}

MissingToggle.propTypes = {
    checked: PropTypes.bool.isRequired,
    count: PropTypes.number,
    onToggle: PropTypes.func.isRequired,
    label: PropTypes.string,
    className: PropTypes.string,
}

export default MissingToggle
