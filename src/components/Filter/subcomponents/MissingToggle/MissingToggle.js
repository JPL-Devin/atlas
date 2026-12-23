import React from 'react'
import PropTypes from 'prop-types'
import { makeStyles } from '@mui/styles'
import { clsx } from 'clsx'

import Switch from '@mui/material/Switch'

const useStyles = makeStyles((theme) => ({
    footer: {
        'position': 'sticky',
        'bottom': 0,
        'zIndex': 1,
        'display': 'flex',
        'alignItems': 'center',
        'justifyContent': 'space-between',
        'gap': theme.spacing(1),
        'minHeight': '34px',
        'padding': `2px ${theme.spacing(2)}`,
        'marginTop': theme.spacing(1),
        'marginBottom': `-${theme.spacing(2)}`,
        'borderTop': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'background': theme.palette.swatches.grey.grey100,
        'cursor': 'pointer',
        'userSelect': 'none',
        'transition': 'background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.grey.grey150,
        },
    },
    footerZero: {
        opacity: 0.55,
    },
    labelGroup: {
        display: 'flex',
        alignItems: 'center',
        minWidth: 0,
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey700,
    },
    name: {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
    },
    count: {
        flexShrink: 0,
        paddingLeft: '4px',
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey500,
    },
    switchControl: {
        marginRight: '-6px',
    },
}))

const MissingToggle = ({ checked, count, onToggle, label = 'Only null', className }) => {
    const c = useStyles()
    const hasCount = typeof count === 'number'

    return (
        <label
            className={clsx(
                c.footer,
                { [c.footerZero]: hasCount && count === 0 && !checked },
                className
            )}
        >
            <span className={c.labelGroup}>
                <span className={c.name}>{label}</span>
                {hasCount && <span className={c.count}>({count})</span>}
            </span>
            <Switch
                className={c.switchControl}
                size="small"
                color="primary"
                checked={checked}
                onChange={(e) => onToggle(e.target.checked)}
                inputProps={{ 'aria-label': label }}
            />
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
