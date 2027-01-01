import React, { useState, useEffect, useRef } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import PropTypes from 'prop-types'
import { makeStyles, withStyles } from '@mui/styles'

import FileDownloadIcon from '@mui/icons-material/FileDownloadOutlined'
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined'
import Tooltip from '@mui/material/Tooltip'

import DownloadingCard from '../../../../../../components/DownloadingCard/DownloadingCard'
import PanelDownloadButton from '../../PanelDownloadButton'
import { setSnackBarText } from '../../../../../../core/redux/actions/actions.js'
import { CURLCart } from '../../../../../../core/downloaders/CURL'
import { downloadTimestamp } from '../../../../../../core/downloaders/archiveLayout'

import Box from '@mui/material/Box'

const useStyles = makeStyles((theme) => ({
    downloadingButton: {
        background: theme.palette.swatches.grey.grey300,
        color: theme.palette.text.primary,
        pointerEvents: 'none',
    },
    downloading: {
        bottom: '0px',
        position: 'sticky',
        width: '100%',
        padding: '12px 0',
        boxSizing: 'border-box',
    },
    error: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 14,
        fontSize: '16px',
        lineHeight: 1.4,
        fontWeight: 'bold',
        padding: '16px 20px',
        borderRadius: 4,
        marginBottom: 12,
        background: theme.palette.swatches.red.red500,
        color: theme.palette.text.primary,
        boxShadow: theme.shadows[2],
    },
    errorIcon: {
        alignSelf: 'flex-start',
        flexShrink: 0,
        marginTop: 1,
    },
    errorText: {
        flex: 1,
        minWidth: 0,
        overflowWrap: 'anywhere',
    },
}))

function CURLTab(props) {
    const { value, index, selectorRef, selectionCount, union, onScriptTimestamp, ...other } = props

    const c = useStyles()
    const dispatch = useDispatch()

    const [isDownloading, setIsDownloading] = useState(false)
    const [onStop, setOnStop] = useState(false)
    const [downloadId, setDownloadId] = useState(0)
    const [status, setStatus] = useState(null)
    const [error, setError] = useState(null)


    const prevIsDownloadingRef = useRef(isDownloading)

    useEffect(() => {
        // Detect transition from downloading to not downloading
        if (prevIsDownloadingRef.current === true && isDownloading === false && status != null) {
            const nextStatus = {
                ...status,
                overall: {
                    ...status.overall,
                    percent: 100,
                    current: status.overall.total,
                },
            }
            setStatus(nextStatus)
        }
        prevIsDownloadingRef.current = isDownloading
    }, [isDownloading, status])

    return (
        <div
            hidden={value !== index}
            id={`scrollable-auto-CURLTabpanel-${index}`}
            {...other}
        >
            {value === index && (
                <>
                    <Box>
                        <Tooltip
                            title={selectionCount === 0 ? 'Select products above to download.' : ''}
                            arrow
                        >
                            <span>
                                <PanelDownloadButton
                                    className={isDownloading ? c.downloadingButton : undefined}
                                    variant="contained"
                                    startIcon={<FileDownloadIcon />}
                                    disabled={selectionCount === 0 || isDownloading}
                                    onClick={() => {
                                        if (selectorRef && selectorRef.current) {
                                            const sel = selectorRef.current.getSelected() || {}
                                            if (sel.length == 0) {
                                                dispatch(
                                                    setSnackBarText(
                                                        'Please select products to download',
                                                        'warning'
                                                    )
                                                )
                                            } else {
                                                setIsDownloading(true)
                                                setDownloadId(downloadId + 1)
                                                setError(null)
                                                const datestamp = downloadTimestamp()
                                                dispatch(
                                                    CURLCart(
                                                        setStatus,
                                                        (downloading, filename) => {
                                                            setIsDownloading(downloading)
                                                            if (filename) { onScriptTimestamp(datestamp) }
                                                        },
                                                        setOnStop,
                                                        sel,
                                                        datestamp,
                                                        union,
                                                        setError
                                                    )
                                                )
                                            }
                                        }
                                    }}
                                >
                                    {isDownloading
                                        ? 'Download in Progress'
                                        : 'Download CURL Script'}
                                </PanelDownloadButton>
                            </span>
                        </Tooltip>
                        <div className={c.downloading}>
                            <div role="alert">
                                {error != null && (
                                    <div className={c.error}>
                                        <ErrorOutlineOutlinedIcon className={c.errorIcon} />
                                        <div className={c.errorText}>{error}</div>
                                    </div>
                                )}
                            </div>
                            <DownloadingCard
                                title="cURL script"
                                downloadId={'curl' + downloadId}
                                status={status}
                                hidePause={true}
                                onStop={onStop}
                            />
                        </div>
                    </Box>
                </>
            )}
        </div>
    )
}

CURLTab.propTypes = { onScriptTimestamp: PropTypes.func.isRequired, union: PropTypes.bool, }

export default CURLTab
