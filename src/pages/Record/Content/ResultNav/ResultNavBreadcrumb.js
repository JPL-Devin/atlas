import React from 'react'

import { makeStyles } from '@mui/styles'

import ButtonBase from '@mui/material/ButtonBase'
import CircularProgress from '@mui/material/CircularProgress'
import Tooltip from '@mui/material/Tooltip'

import { useRecordResultNav } from './ResultNavContext'

const useStyles = makeStyles((theme) => ({
    spinner: {
        color: theme.palette.swatches.grey.grey700,
    },
    ResultNavBreadcrumb: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2px',
        padding: '6px 8px 0 8px',
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey400,
    },
    link: {
        'padding': '2px 6px',
        'borderRadius': '2px',
        'fontSize': '12px',
        'color': theme.palette.swatches.grey.grey700,
        'whiteSpace': 'nowrap',
        '&:hover': {
            color: theme.palette.swatches.grey.grey900,
            background: theme.palette.swatches.grey.grey150,
            textDecoration: 'underline',
        },
        '&.Mui-disabled': {
            color: theme.palette.swatches.grey.grey300,
        },
    },
    back: {
        fontWeight: 'bold',
    },
    counter: {
        marginLeft: '4px',
        fontWeight: 400,
        color: theme.palette.swatches.grey.grey500,
        fontVariantNumeric: 'tabular-nums',
    },
    separator: {
        userSelect: 'none',
    },
}))

const ResultNavBreadcrumb = () => {
    const nav = useRecordResultNav()
    const c = useStyles()

    if (!nav) {
        return null
    }

    const prevTooltip = nav.prev
        ? nav.prev.title
        : nav.needsPrevPage && !nav.loadingPrev
        ? 'Loads the previous page'
        : ''

    const nextTooltip = nav.next
        ? nav.next.title
        : nav.needsNextPage && !nav.loadingNext
        ? 'Loads the next page'
        : ''

    const positionText =
        nav.backLink?.target === 'search' && nav.globalIndex >= 0 && nav.total > 0
            ? `${(nav.globalIndex + 1).toLocaleString()} / ${nav.total.toLocaleString()}`
            : ''

    const backTooltip = positionText
        ? `Result ${(nav.globalIndex + 1).toLocaleString()} of ${nav.total.toLocaleString()}`
        : ''

    return (
        <nav className={c.ResultNavBreadcrumb} aria-label="result navigation">
            <Tooltip title={prevTooltip} arrow>
                <span>
                    <ButtonBase
                        className={c.link}
                        aria-label="previous result"
                        aria-busy={nav.loadingPrev}
                        disabled={!nav.canPrev}
                        onClick={nav.goPrev}
                    >
                        {nav.loadingPrev ? (
                            <>
                                <CircularProgress className={c.spinner} size={10} />
                                &nbsp;Loading
                            </>
                        ) : (
                            '‹ Prev result'
                        )}
                    </ButtonBase>
                </span>
            </Tooltip>
            <span className={c.separator}>|</span>
            {nav.backLink && (
                <>
                    <Tooltip title={backTooltip} arrow>
                        <ButtonBase
                            className={`${c.link} ${c.back}`}
                            aria-label={nav.backLink.ariaLabel}
                            onClick={nav.goBack}
                        >
                            {nav.backLink.label}
                            {positionText && (
                                <span className={c.counter} data-testid="result-nav-counter">
                                    · {positionText}
                                </span>
                            )}
                        </ButtonBase>
                    </Tooltip>
                    <span className={c.separator}>|</span>
                </>
            )}
            <Tooltip title={nextTooltip} arrow>
                <span>
                    <ButtonBase
                        className={c.link}
                        aria-label="next result"
                        aria-busy={nav.loadingNext}
                        disabled={!nav.canNext}
                        onClick={nav.goNext}
                    >
                        {nav.loadingNext ? (
                            <>
                                Loading&nbsp;
                                <CircularProgress className={c.spinner} size={10} />
                            </>
                        ) : (
                            'Next result ›'
                        )}
                    </ButtonBase>
                </span>
            </Tooltip>
        </nav>
    )
}

export default ResultNavBreadcrumb
