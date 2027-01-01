import React, { useState, useRef } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'

import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Box from '@mui/material/Box'
import Dialog from '@mui/material/Dialog'
import CloseIcon from '@mui/icons-material/Close'
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined'
import GetAppIcon from '@mui/icons-material/GetApp'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'

import { ZipStreamCart } from '../../../../core/downloaders/ZipStream'
import { setSnackBarText } from '../../../../core/redux/actions/actions.js'

import ProductDownloadSelector, { formatDownloadSize } from '../../../../components/ProductDownloadSelector/ProductDownloadSelector'
import DownloadingCard from '../../../../components/DownloadingCard/DownloadingCard'
import Panel from '../Panel/Panel'

const useStyles = makeStyles((theme) => ({
    MobileDownloadBar: {
        width: '100%',
        position: 'relative',
        flexShrink: 0,
        display: 'flex',
        flexFlow: 'column',
        background: 'white',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRadius: 8,
        boxSizing: 'border-box',
        boxShadow: theme.shadows[1],
        padding: '8px 10px calc(8px + env(safe-area-inset-bottom, 0px))',
        zIndex: 1,
    },
    introMessage: {
        color: theme.palette.text.primary, padding: '5px 2px', fontSize: 13,
    },
    quickSummary: {
        'display': 'flex', 'alignItems': 'center', 'justifyContent': 'space-between', 'gap': 8, 'minHeight': 36,
        '& strong': { display: 'block', color: theme.palette.text.primary, fontSize: 14, fontWeight: 700, lineHeight: 1.25 },
    },
    layoutToggle: {
        'margin': 0, 'flexShrink': 0, 'minHeight': 44,
        '& .MuiFormControlLabel-label': { maxWidth: 104, fontSize: 12, lineHeight: 1.2 },
    },
    note: { fontSize: 12, lineHeight: 1.35, color: theme.palette.swatches.grey.grey600 },
    downloadActions: {
        'display': 'grid', 'gridTemplateColumns': 'minmax(0,1fr) minmax(0,1.2fr)', 'gap': 8, 'marginTop': 8,
        '& .MuiButton-root': { minHeight: 44, minWidth: 0, padding: '4px 6px', textTransform: 'none', fontSize: 13, fontWeight: 700, lineHeight: 1.2 },
        '@media (max-height: 500px)': { gridTemplateColumns: 'minmax(0,1fr)' },
    },
    downloading: { width: '100%' },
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
    error: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 14,
        fontSize: '16px',
        lineHeight: 1.4,
        padding: '16px 20px',
        borderRadius: 4,
        marginBottom: 12,
        background: theme.palette.swatches.red.red500,
        color: theme.palette.text.primary,
        fontWeight: 'bold',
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
    errorClose: {
        color: theme.palette.text.primary,
        alignSelf: 'flex-start',
        flexShrink: 0,
        height: 28,
        width: 28,
        padding: 2,
        marginTop: -2,
        marginLeft: 'auto',
    },
}))

const MobileDownloadBar = (props) => {
    const { union, setUnion, methodIndex, setMethodIndex, productKeys, setProductKeys, hiddenChecked, hidden } = props
    const c = useStyles()

    const [isDownloading, setIsDownloading] = useState(false)
    const [downloadId, setDownloadId] = useState(0)
    const [status, setStatus] = useState(null)
    const [zipController, setZipController] = useState(null)
    const [error, setError] = useState(null)
    const [stopAnnouncement, setStopAnnouncement] = useState('')
    const [summary, setSummary] = useState({ size: 0 })
    const [reviewOpen, setReviewOpen] = useState(false)

    const dispatch = useDispatch()
    const selectorRef = useRef()

    const cart = useSelector((state) => {
        return state.get('cart').toJS() || []
    })
    const checkedCart = cart.filter((v) => v.checked === true)
    const layoutNote = union ? 'Original archive paths; duplicates saved once.'
        : checkedCart.some(({ type }) => type === 'directory') ? 'Numbered folders; selected folders keep their subfolders.'
            : 'Flat numbered folder per cart item.'
    const fileEstimate = summary.total > 0
        ? `${summary.unknownFolders ? 'At least ' : ''}${summary.total.toLocaleString()} ${summary.total === 1 ? 'file' : 'files'}`
        : summary.unknownFolders ? 'File count unknown' : '0 files'

    return (
        <div className={c.MobileDownloadBar}>
            <ProductDownloadSelector
                ref={selectorRef}
                hidden={true}
                forceAllSelected={productKeys == null}
                productKeys={productKeys}
                onSummaryReady={setSummary}
            />
            <div className={c.srOnly} role="status">
                {stopAnnouncement}
            </div>
            <div role="alert">
                {error != null && (
                    <div className={c.error}>
                        <ErrorOutlineOutlinedIcon className={c.errorIcon} />
                        <div className={c.errorText}>{error}</div>
                        <IconButton
                            className={c.errorClose}
                            aria-label="close error"
                            onClick={() => {
                                setError(null)
                            }}
                            size="large">
                            <CloseIcon />
                        </IconButton>
                    </div>
                )}
            </div>
            {checkedCart.length === 0 ? (
                <div className={c.introMessage}>
                    <strong>No items selected.</strong> Select items in your cart to download.
                </div>
            ) : !isDownloading ? (
                <>
                    <div className={c.quickSummary}>
                        <div id="cart-quick-zip-estimate" aria-live="polite">
                            <div className={c.note}>Quick ZIP · {fileEstimate}</div>
                            <strong>{formatDownloadSize(summary)}{union && summary.total > 1 ? ' before dedupe' : ''}</strong>
                        </div>
                        {checkedCart.length > 1 && (
                            <FormControlLabel className={c.layoutToggle} label="Flat folder per cart item"
                                control={<Switch inputProps={{ role: 'switch', 'aria-describedby': 'cart-quick-zip-layout' }}
                                    size="small" checked={!union} onChange={(event) => setUnion(!event.target.checked)} />} />
                        )}
                    </div>
                    <div className={c.note} id="cart-quick-zip-scope">
                        {productKeys == null ? 'Default product types.' : 'Product types from review.'}
                        {hiddenChecked > 0 && ` Includes ${hiddenChecked} selected ${hiddenChecked === 1 ? 'item' : 'items'} hidden by filters.`}
                        {checkedCart.length > 1 && (
                            <> <span id="cart-quick-zip-layout">{layoutNote}</span></>
                        )}
                    </div>
                    <div className={c.downloadActions}>
                        <Button
                            variant="contained"
                            disableElevation
                            startIcon={<GetAppIcon />}
                            aria-describedby="cart-quick-zip-estimate cart-quick-zip-scope"
                            sx={{ bgcolor: 'accent.main' }}
                            disabled={!summary.productKeys?.length}
                            onClick={() => {
                                if (selectorRef && selectorRef.current) {
                                    const sel = selectorRef.current.getSelected() || []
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
                                        setStatus(null)
                                        setError(null)
                                        setStopAnnouncement('')
                                        dispatch(
                                            ZipStreamCart(
                                                setStatus,
                                                setIsDownloading,
                                                setZipController,
                                                sel,
                                                (err) => {
                                                    setError(err)
                                                    setIsDownloading(false)
                                                },
                                                union
                                            )
                                        )
                                    }
                                }
                            }}
                        >
                            Download ZIP
                        </Button>
                        <Button size="small" variant="outlined" sx={{ color: 'accent.secondary', borderColor: 'grey.300', '@media (max-height: 500px)': { display: 'none' } }} onClick={() => setReviewOpen(true)}>
                            Review download options
                        </Button>
                    </div>
                </>
            ) : (
                <div className={c.downloading}>
                    <DownloadingCard
                        title="ZIP download"
                        downloadId={downloadId}
                        status={status}
                        controller={zipController}
                        controllerType="zip"
                        onStop={() => {
                            setStopAnnouncement('Download stopped')
                            setIsDownloading(false)
                        }}
                    />
                </div>
            )}
            <Button size="small" variant="outlined" sx={{
                display: 'none', color: 'accent.secondary', bgcolor: 'common.white', minHeight: 44,
                '@media (max-height: 500px)': { display: checkedCart.length ? 'inline-flex' : 'none', position: 'fixed', right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', zIndex: 1 },
            }} onClick={() => setReviewOpen(true)}>Review download options</Button>
            <Dialog fullScreen keepMounted open={reviewOpen && !hidden} onClose={() => setReviewOpen(false)} aria-labelledby="cart-download-review-title">
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, pl: 4, pr: 2 }}>
                    <Typography component="h3" id="cart-download-review-title" sx={{ fontWeight: 700 }}>Download review</Typography>
                    <IconButton aria-label="Close download review" onClick={() => setReviewOpen(false)}>
                        <CloseIcon />
                    </IconButton>
                </Box>
                <Box sx={{ flex: 1, minHeight: 0 }}>
                    <Panel {...{ union, setUnion, methodIndex, setMethodIndex, productKeys, setProductKeys, hiddenChecked }} embedded />
                </Box>
            </Dialog>
        </div>
    );
}

MobileDownloadBar.propTypes = { union: PropTypes.bool, setUnion: PropTypes.func, hiddenChecked: PropTypes.number, methodIndex: PropTypes.number, setMethodIndex: PropTypes.func, productKeys: PropTypes.arrayOf(PropTypes.string), setProductKeys: PropTypes.func, hidden: PropTypes.bool }

export default MobileDownloadBar
