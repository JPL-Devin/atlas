import React from 'react'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import { withStyles } from '@mui/styles'

export const StyledTabs = withStyles((theme) => ({
    indicator: {
        'display': 'flex',
        'justifyContent': 'center',
        'backgroundColor': 'transparent',
        'height': '5px',
        // Spans the whole tab, however long its label is.
        '& > span': {
            width: '100%',
            backgroundColor: theme.palette.accent.main,
        },
    },
}))((props) => <Tabs {...props} TabIndicatorProps={{ children: <span /> }} />)

// Bold labels and a lit surface on the active tab, so the row reads as the
// panel's primary navigation.
export const StyledTab = withStyles((theme) => ({
    root: {
        'color': theme.palette.swatches.grey.grey600,
        'fontSize': theme.typography.pxToRem(14),
        'fontWeight': 'bold',
        'letterSpacing': '0.08em',
        'minWidth': 96,
        'minHeight': 0,
        'height': '100%',
        'justifyContent': 'center',
        'padding': `0 ${theme.spacing(2)}`,
        'whiteSpace': 'nowrap',
        '&:hover': {
            color: theme.palette.text.primary,
            background: theme.palette.swatches.grey.grey150,
        },
        '&.Mui-selected': {
            color: theme.palette.text.primary,
        },
        '&:focus': {
            opacity: 1,
        },
    },
}))((props) => <Tab disableRipple {...props} />)
