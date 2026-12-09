import React, { useState, useRef } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'

import { clsx } from 'clsx'

import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Box from '@mui/material/Box'
import Dialog from '@mui/material/Dialog'
import CloseIcon from '@mui/icons-material/Close'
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
        border: `1px solid ${theme.palette.swatches.grey.grey300}`,
        borderRadius: 8,
        boxSizing: 'border-box',
        padding: '4px 6px',
        zIndex: 1,
    },
    introMessage: {
        lineHeight: '20px',
        color: theme.palette.text.main,
        background: theme.palette.swatches.yellow.yellow800,
        padding: '10px',
        fontWeight: 'bold',
        textAlign: 'center',
    },
    button1: {
        minHeight: 44,
        margin: '7px auto',
        fontSize: '14px',
        background: theme.palette.accent.main,
    },
    p: {
        padding: `${theme.spacing(1.5)} 0px`,
    },
    downloadButton: {
        display: 'flex',
        justifyContent: 'center',
        flexWrap: 'wrap',
    },
    downloadingButton: {
        background: theme.palette.swatches.grey.grey300,
        color: theme.palette.text.primary,
        pointerEvents: 'none',
    },
    downloading: {
        bottom: '0px',
        position: 'absolute',
        width: '100%',
        padding: '12px',
        boxSizing: 'border-box',
    },
    error: {
        display: 'none',
        fontSize: '16px',
        padding: '10px',
        background: theme.palette.swatches.red.red500,
        color: theme.palette.text.secondary,
        borderTop: `1px solid ${theme.palette.swatches.red.red600}`,
        fontWeight: 'bold',
    },
    errorOn: {
        display: 'flex',
    },
    errorClose: {
        color: theme.palette.text.secondary,
        position: 'absolute',
        right: '0px',
        top: '0px',
    },
}))

const MobileDownloadBar = (props) => {
    const { union, setUnion, methodIndex, setMethodIndex, productKeys, setProductKeys, hiddenChecked } = props
    const c = useStyles()

    const [isDownloading, setIsDownloading] = useState(false)
    const [downloadId, setDownloadId] = useState(0)
    const [status, setStatus] = useState(null)
    const [zipController, setZipController] = useState(null)
    const [error, setError] = useState(null)
    const [summary, setSummary] = useState({ size: 0 })
    const [reviewOpen, setReviewOpen] = useState(false)

    const dispatch = useDispatch()
    const selectorRef = useRef()

    const cart = useSelector((state) => {
        return state.get('cart').toJS() || []
    })
    const checkedCart = cart.filter((v) => v.checked === true)

    return (
        <div className={c.MobileDownloadBar}>
            <ProductDownloadSelector
                ref={selectorRef}
                hidden={true}
                forceAllSelected={productKeys == null}
                productKeys={productKeys}
                onSummaryReady={setSummary}
            />
            <div className={clsx(c.error, { [c.errorOn]: error != null })}>
                <div>{error}</div>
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
            {checkedCart.length === 0 ? (
                <div className={c.introMessage}>
                    <span></span>
                    <div>Select items to download.</div>
                </div>
            ) : !isDownloading ? (
                <div className={c.downloadButton}>
                    <Typography component="p" sx={{ width: '100%', textAlign: 'center', fontSize: 12 }}>
                        {productKeys == null ? 'Quick ZIP uses the default product types.' : 'Quick ZIP uses the product types selected in review.'}
                        {hiddenChecked > 0 && ` Includes ${hiddenChecked} selected ${hiddenChecked === 1 ? 'item' : 'items'} hidden by filters.`}
                    </Typography>
                    <FormControlLabel label="Union all by archive path" control={<Switch inputProps={{ role: 'switch' }} size="small" checked={union} onChange={(event) => setUnion(event.target.checked)} />} />
                    <Button
                        className={clsx(c.button1)}
                        variant="contained"
                        sx={{ textTransform: 'none' }}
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
                        {`Download ZIP (${formatDownloadSize(summary)}${union && summary.total ? ' before dedupe' : ''})`}
                    </Button>
                    <Button size="small" variant="text" sx={{ color: 'accent.secondary', minHeight: 44, '@media (max-height: 500px)': { display: 'none' } }} onClick={() => setReviewOpen(true)}>
                        Review download options
                    </Button>
                </div>
            ) : (
                <div className={c.downloading}>
                    <DownloadingCard
                        downloadId={downloadId}
                        status={status}
                        controller={zipController}
                        controllerType="zip"
                        onStop={() => {
                            setIsDownloading(false)
                        }}
                    />
                </div>
            )}
            <Button size="small" variant="outlined" sx={{
                display: 'none', color: 'accent.secondary', bgcolor: 'common.white', minHeight: 44,
                '@media (max-height: 500px)': { display: checkedCart.length ? 'inline-flex' : 'none', position: 'fixed', right: 12, bottom: 12, zIndex: 1 },
            }} onClick={() => setReviewOpen(true)}>Review download options</Button>
            <Dialog fullScreen keepMounted open={reviewOpen} onClose={() => setReviewOpen(false)} aria-labelledby="cart-download-review-title">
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

MobileDownloadBar.propTypes = { union: PropTypes.bool, setUnion: PropTypes.func, hiddenChecked: PropTypes.number, methodIndex: PropTypes.number, setMethodIndex: PropTypes.func, productKeys: PropTypes.arrayOf(PropTypes.string), setProductKeys: PropTypes.func, }

export default MobileDownloadBar
