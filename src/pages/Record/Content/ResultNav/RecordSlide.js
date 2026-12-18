import React from 'react'
import PropTypes from 'prop-types'
import { makeStyles } from '@mui/styles'

import { useRecordResultNav } from './ResultNavContext'

const useStyles = makeStyles((theme) => ({
    '@keyframes slideInFromRight': {
        from: {
            transform: 'translateX(100%)',
            opacity: 0.35,
        },
        to: {
            transform: 'translateX(0)',
            opacity: 1,
        },
    },
    '@keyframes slideInFromLeft': {
        from: {
            transform: 'translateX(-100%)',
            opacity: 0.35,
        },
        to: {
            transform: 'translateX(0)',
            opacity: 1,
        },
    },
    'clip': {
        overflow: 'hidden',
        minWidth: 0,
    },
    'clipFill': {
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        [theme.breakpoints.down('lg')]: {
            flex: 'unset',
        },
    },
    'trackFill': {
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        [theme.breakpoints.down('lg')]: {
            flex: 'unset',
        },
    },
    'slideNext': {
        animation: '$slideInFromRight 420ms cubic-bezier(0.25, 0.8, 0.25, 1) both',
        '@media (prefers-reduced-motion: reduce)': {
            animation: 'none',
        },
    },
    'slidePrev': {
        animation: '$slideInFromLeft 420ms cubic-bezier(0.25, 0.8, 0.25, 1) both',
        '@media (prefers-reduced-motion: reduce)': {
            animation: 'none',
        },
    },
}))

const RecordSlide = ({ fill = false, children }) => {
    const c = useStyles()
    const nav = useRecordResultNav()

    const navSeq = nav?.navSeq || 0
    const direction = nav?.lastDirection || null
    const slideClass =
        navSeq > 0 && direction === 'next'
            ? c.slideNext
            : navSeq > 0 && direction === 'prev'
              ? c.slidePrev
              : ''

    return (
        <div className={fill ? c.clipFill : c.clip}>
            <div
                key={navSeq}
                className={`${fill ? c.trackFill : ''} ${slideClass}`.trim()}
                data-nav-slide={navSeq > 0 && direction ? direction : undefined}
            >
                {children}
            </div>
        </div>
    )
}

RecordSlide.propTypes = {
    fill: PropTypes.bool,
    children: PropTypes.node,
}

export default RecordSlide
