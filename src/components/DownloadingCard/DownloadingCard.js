import React, { useState, useEffect } from 'react'
import PropTypes from 'prop-types'
import { makeStyles } from '@mui/styles'

import moment from 'moment'

import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import Paper from '@mui/material/Paper'
import { useTheme } from '@mui/material/styles'
import PauseIcon from '@mui/icons-material/Pause'
import PlayIcon from '@mui/icons-material/PlayArrow'
import StopIcon from '@mui/icons-material/Stop'

import { abbreviateNumber } from '../../core/utils.js'

const modes = {
    running: 'running',
    paused: 'paused',
    stopped: 'stopped',
    done: 'done',
}

const useStyles = makeStyles((theme) => ({
    status: {
        background: '#fff',
        border: '1px solid #e2e2e4',
        borderRadius: 10,
        boxShadow: '0 1px 2px rgba(0,0,0,.04)',
        boxSizing: 'border-box',
        fontFamily: '"Inter", "Helvetica", "Arial", sans-serif',
        padding: '12px 14px',
    },
    header: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        minWidth: 0,
    },
    title: {
        fontSize: 14,
        fontWeight: 700,
    },
    pill: {
        borderRadius: 10,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.02em',
        padding: '2px 8px',
    },
    pillRunning: {
        background: '#e4edfc',
        color: '#0B3D91',
    },
    pillPaused: {
        background: '#fff1c7',
        color: '#6b4d05',
    },
    pillStopped: {
        background: '#fde6e4',
        color: '#B60109',
    },
    pillDone: {
        background: '#dcf7e8',
        color: '#146c3a',
    },
    percent: {
        fontSize: 14,
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
        marginLeft: 'auto',
    },
    footer: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        color: '#4a4a4f',
        fontSize: 12,
        fontVariantNumeric: 'tabular-nums',
        minHeight: 28,
    },
    footerText: {
        minWidth: 0,
    },
    actions: {
        display: 'flex',
        gap: 6,
        marginLeft: 'auto',
    },
    actionButton: {
        height: 28,
        minHeight: 28,
        padding: '0 10px',
        fontSize: 12,
        textTransform: 'none',
    },
    pauseButton: {
        borderColor: theme.palette.accent.main,
        color: theme.palette.accent.main,
    },
    stopButton: {
        borderColor: '#efb7b3',
        color: '#B60109',
    },
    srOnly: {
        position: 'absolute',
        width: 1,
        height: 1,
        margin: -1,
        padding: 0,
        overflow: 'hidden',
        clip: 'rect(0 0 0 0)',
        whiteSpace: 'nowrap',
        border: 0,
    },
}))

function DownloadingCard(props) {
    const {
        title = 'Download',
        downloadId,
        status,
        controller,
        controllerType,
        onStop,
        hideActions,
        hidePause,
    } = props
    const c = useStyles()
    const theme = useTheme()

    const [mode, setMode] = useState(modes.running)

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMode(modes.running)
    }, [downloadId])

    useEffect(() => {
        if (mode === modes.running && status?.overall.percent >= 100) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setMode(modes.done)
        }
    }, [status, mode])

    const pause = () => {
        if (controller) {
            switch (controllerType) {
                case 'zip':
                    controller.pause()
                    break
                default:
                    break
            }
            setMode(modes.paused)
        }
    }
    const resume = () => {
        if (controller) {
            switch (controllerType) {
                case 'zip':
                    controller.resume()
                    break
                default:
                    break
            }
            setMode(modes.running)
        }
    }
    const stop = () => {
        if (controller) {
            switch (controllerType) {
                case 'zip':
                    controller.closeWithMetadata()
                    break
                default:
                    break
            }
        }
        setMode(modes.stopped)
        if (typeof onStop === 'function') {
            onStop()
        }
    }

    if (status == null) {
        return null
    }

    const percent = status.overall.percent
    const labels = {
        running: 'Downloading',
        paused: 'Paused',
        stopped: 'Stopped',
        done: 'Done',
    }
    const statusAnnouncement =
        mode === modes.running ? '' : `Download ${labels[mode].toLowerCase()}`
    const elapsed = moment
        .utc(moment.duration(status.overall.elapsedTime).as('milliseconds'))
        .format('HH:mm:ss')
    let remaining = moment
        .utc(moment.duration(status.overall.estimatedTimeRemaining).as('milliseconds'))
        .format('HH:mm:ss')
    if (isNaN(status.overall.estimatedTimeRemaining)) {
        remaining = 'Calculating'
    } else if (status.overall.estimatedTimeRemaining < 0) {
        remaining = '00:00:00'
    }

    const current = abbreviateNumber(status.overall.current)
    const total = abbreviateNumber(status.overall.total)
    const files = `${current} of ${total} files`
    const footerText =
        mode === modes.running
            ? `${files} · ${elapsed} elapsed · ${
                  remaining == 'Invalid date' ? 'Calculating' : remaining
              } left`
            : mode === modes.paused
              ? `${files} · paused`
              : mode === modes.stopped
                ? `Stopped after ${files}`
                : `${total} of ${total} files`
    const modeClass = {
        running: c.pillRunning,
        paused: c.pillPaused,
        stopped: c.pillStopped,
        done: c.pillDone,
    }[mode]
    const showActions = mode === modes.running || mode === modes.paused

    return (
        <Paper data-download-card className={c.status} elevation={0}>
            <div className={c.header}>
                <div className={c.title}>{title}</div>
                <div className={`${c.pill} ${modeClass}`}>{labels[mode]}</div>
                <div className={c.percent}>{`${Math.floor(percent)}%`}</div>
            </div>
            <LinearProgress
                aria-label="Download progress"
                variant="determinate"
                value={percent}
                sx={{
                    'height': 6,
                    'borderRadius': 3,
                    'backgroundColor': '#e6e8ee',
                    'margin': '10px 0 8px',
                    '& .MuiLinearProgress-bar': {
                        borderRadius: 3,
                        background:
                            mode === modes.running
                                ? 'linear-gradient(90deg, #288BFF, #1C67E3)'
                                : mode === modes.paused
                                  ? '#B9B9BD'
                                  : mode === modes.stopped
                                    ? '#F64137'
                                    : theme.palette.swatches.green.green500,
                    },
                }}
            />
            <div className={c.srOnly} role="status">
                {statusAnnouncement}
            </div>
            <div className={c.footer}>
                <div className={c.footerText}>{footerText}</div>
                {showActions && !hideActions && (
                    <div className={c.actions}>
                        {!hidePause && (
                            <Button
                                className={`${c.actionButton} ${c.pauseButton}`}
                                variant="outlined"
                                startIcon={mode === modes.paused ? <PlayIcon /> : <PauseIcon />}
                                onClick={mode === modes.paused ? resume : pause}
                            >
                                {mode === modes.paused ? 'Resume' : 'Pause'}
                            </Button>
                        )}
                        <Button
                            className={`${c.actionButton} ${c.stopButton}`}
                            variant="outlined"
                            startIcon={<StopIcon />}
                            onClick={stop}
                        >
                            Stop
                        </Button>
                    </div>
                )}
            </div>
        </Paper>
    )
}

DownloadingCard.propTypes = {
    title: PropTypes.string,
    downloadId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    status: PropTypes.shape({
        overall: PropTypes.shape({
            percent: PropTypes.number.isRequired,
            elapsedTime: PropTypes.number,
            estimatedTimeRemaining: PropTypes.number,
            current: PropTypes.number,
            total: PropTypes.number,
        }).isRequired,
    }),
    controller: PropTypes.object,
    controllerType: PropTypes.string,
    onStop: PropTypes.func,
    hideActions: PropTypes.bool,
    hidePause: PropTypes.bool,
}

export default DownloadingCard
