import React from 'react'
import PropTypes from 'prop-types'
import { makeStyles } from '@mui/styles'
import { clsx } from 'clsx'

import Checkbox from '@mui/material/Checkbox'

const useStyles = makeStyles((theme) => ({
    row: {
        'display': 'flex',
        'alignItems': 'center',
        'height': '28px',
        'padding': `0px ${theme.spacing(2)}`,
        'marginTop': theme.spacing(1),
        'cursor': 'pointer',
        'userSelect': 'none',
        'transition': 'background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.grey.grey150,
        },
    },
    rowZero: {
        opacity: 0.5,
    },
    checkbox: {
        borderRadius: 0,
        padding: '2px',
    },
    label: {
        display: 'flex',
        flex: 1,
        minWidth: 0,
        alignItems: 'center',
        marginLeft: '6px',
        fontSize: '13px',
    },
    name: {
        flex: 1,
        fontStyle: 'italic',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
    },
    count: {
        flexShrink: 0,
        paddingLeft: '4px',
        fontSize: 12,
        color: theme.palette.swatches.grey.grey400,
    },
}))

const MissingToggle = ({ checked, count, onToggle, className }) => {
    const c = useStyles()
    const hasCount = typeof count === 'number'

    return (
        <label
            className={clsx(c.row, { [c.rowZero]: hasCount && count === 0 && !checked }, className)}
        >
            <Checkbox
                className={c.checkbox}
                color="default"
                checked={checked}
                onChange={(e) => onToggle(e.target.checked)}
                size="small"
                inputProps={{ 'aria-label': 'Missing / null' }}
            />
            <span className={c.label}>
                <span className={c.name}>Missing / null</span>
                {hasCount && <span className={c.count}>({count})</span>}
            </span>
        </label>
    )
}

MissingToggle.propTypes = {
    checked: PropTypes.bool.isRequired,
    count: PropTypes.number,
    onToggle: PropTypes.func.isRequired,
    className: PropTypes.string,
}

export default MissingToggle
