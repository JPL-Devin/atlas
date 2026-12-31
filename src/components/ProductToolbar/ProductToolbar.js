import React from 'react'
import { useSelector, useDispatch } from 'react-redux'
import clsx from 'clsx'

import { makeStyles, withStyles } from '@mui/styles'

import IconButton from '@mui/material/IconButton'
import Checkbox from '@mui/material/Checkbox'
import Tooltip from '@mui/material/Tooltip'

import GetAppIcon from '@mui/icons-material/GetApp'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'
import RemoveShoppingCartIcon from '@mui/icons-material/RemoveShoppingCart'
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart'

import {
    checkItemInResults,
    addToCart,
    removeFromCart,
    setSnackBarText,
} from '../../core/redux/actions/actions.js'
import { getIn, getPDSUrl, getFilename } from '../../core/utils.js'
import { ES_PATHS } from '../../core/constants.js'

import { streamDownloadFile } from '../../core/downloaders/ZipStream.js'
import { getAppConfig } from '../../core/appConfig'

const CenterTooltip = withStyles((theme) => ({
    tooltip: {
        textAlign: 'center',
    },
}))(Tooltip)

const toolbarHeight = 32

const useStyles = makeStyles((theme) => ({
    ProductToolbar: {
        height: `${toolbarHeight}px`,
        width: '100%',
        boxSizing: 'border-box',
        position: 'absolute',
        top: 0,
        left: 0,
        opacity: 0,
        zIndex: 2,
        transition: 'opacity 0.2s ease-out',
        '&:has(:focus-visible)': {
            opacity: 1,
        },
        [theme.breakpoints.down('lg')]: {
            'opacity': '1 !important',
            '& .ProductToolbarInner': {
                opacity: '1 !important',
                background: `${theme.palette.swatches.grey.grey800} !important`,
            },
        },
    },
    noHover: {
        opacity: '1',
    },
    toolbarActive: {
        opacity: '1 !important',
    },
    toolbarCarted: {
        'opacity': '1 !important',
        'background': 'transparent',
        // Not display: none, which would keep Tab from reaching the controls
        '& .ProductToolbarInner': {
            opacity: 0,
        },
        '& .ProductToolbarInCart': {
            opacity: '1',
        },
        '&:has(:focus-visible)': {
            '& .ProductToolbarInner': {
                opacity: 1,
            },
            '& .ProductToolbarInCart': {
                opacity: 0,
            },
        },
    },
    inner: {
        display: 'flex',
        justifyContent: 'space-between',
        background: theme.palette.accent.main,
        width: '100%',
        // The shared accent ring would vanish on the accent background.
        '& .MuiButtonBase-root.Mui-focusVisible': {
            outlineColor: theme.palette.swatches.grey.grey50,
        },
    },
    noHoverInner: {
        'background': 'unset',
        '& .MuiButtonBase-root.Mui-focusVisible': {
            outlineColor: theme.palette.accent.main,
        },
    },
    inCart: {
        pointerEvents: 'none',
        color: theme.palette.swatches.red.red500,
        position: 'absolute',
        top: 0,
        right: 0,
        height: 21,
        width: 21,
        padding: '5px',
        opacity: 0,
    },
    checkbox: {
        'padding': '5px',
        'color': theme.palette.swatches.grey.grey50,
        'transition': 'background 0.2s ease-out, color 0.2s ease-out',
        '&:hover': {
            background: 'rgba(0,0,0,0.2)',
            color: 'white',
        },
        'borderRadius': '0px',
        '& .MuiTouchRipple-child': {
            borderRadius: 'inherit',
        },
    },
    noHoverCheckbox: {
        'color': theme.palette.swatches.grey.grey300,
        '&:hover': {
            background: 'rgba(0,0,0,0.05)',
            color: theme.palette.swatches.grey.grey800,
        },
    },
    checkboxChecked: {
        'background': theme.palette.swatches.red.red500,
        'color': `${theme.palette.text.secondary} !important`,
        '&:hover': {
            background: `${theme.palette.swatches.red.red500} !important`,
        },
    },
    button1: {
        'height': `${toolbarHeight}px`,
        'width': `${toolbarHeight}px`,
        'color': theme.palette.swatches.grey.grey50,
        'transition': 'background 0.2s ease-out, color 0.2s ease-out',
        '&:hover': {
            background: 'rgba(0,0,0,0.2)',
            color: 'white',
        },
    },
    noHoverButton: {
        'color': theme.palette.swatches.grey.grey300,
        '&:hover': {
            background: 'rgba(0,0,0,0.05)',
            color: theme.palette.swatches.grey.grey800,
        },
    },
    isInCartButton: {
        color: theme.palette.swatches.red.red500,
    },
    noHoverButtonCart: {
        'color': theme.palette.swatches.red.red500,
        '&:hover': {
            background: theme.palette.swatches.red.red500,
            color: theme.palette.swatches.grey.grey0,
        },
    },
}))

const ProductToolbar = (props) => {
    const { result, noHover } = props
    const c = useStyles()

    const dispatch = useDispatch()

    const cart = useSelector((state) => {
        return state.get('cart').toJS() || []
    })

    const s = getIn(result, '_source', {})

    const release_id = getIn(s, ES_PATHS.release_id)
    const uri = getIn(s, ES_PATHS.source)
    const cartIdx = cart.reduce((last, c, idx) => uri === getIn(c, 'item.uri', 'unset') ? idx : last, -1)
    const isInCart = cartIdx !== -1

    const keysChecked = useSelector((state) => state.getIn(['resultKeysChecked'])).toJS()
    const isChecked = keysChecked.includes(result.result_key)

    return (
        <div
            className={clsx(c.ProductToolbar, {
                ProductToolbar: !isChecked,
                [c.noHover]: noHover,
                [c.toolbarActive]: isChecked,
                [c.toolbarCarted]: !isChecked && isInCart && !noHover,
            })}
            onClick={(e) => {
                e.stopPropagation()
            }}
            onAuxClick={(e) => {
                e.stopPropagation()
            }}
            onContextMenu={(e) => {
                e.stopPropagation()
            }}
        >
            <div
                className={clsx(c.inner, 'ProductToolbarInner', {
                    [c.noHoverInner]: noHover,
                })}
            >
                {getAppConfig().enableCart && (
                <Checkbox
                    className={clsx(c.checkbox, {
                        [c.noHoverCheckbox]: noHover,
                        [c.checkboxChecked]: isChecked,
                    })}
                    checked={isChecked || false}
                    inputProps={{
                        'aria-label': `select ${uri != null ? getFilename(uri) : 'result'}`,
                    }}
                    onClick={() => dispatch(checkItemInResults(result.result_key))}
                />
                )}
                {uri != null && result.type !== 'query' && result.type !== 'directory' ? (
                    <CenterTooltip
                        title={`Download ${getFilename(uri)}`}
                        placement="top"
                        enterDelay={400}
                        arrow
                    >
                        <IconButton
                            className={clsx(c.button1, {
                                [c.noHoverButton]: noHover,
                            })}
                            aria-label="download product"
                            size="small"
                            onClick={() => {
                                if (uri != null) {
                                    streamDownloadFile(getPDSUrl(uri, release_id), getFilename(uri))
                                }
                            }}
                        >
                            <GetAppIcon />
                        </IconButton>
                    </CenterTooltip>
                ) : null}
                {getAppConfig().enableCart && (
                <Tooltip
                    title={isInCart ? 'Remove from Cart' : 'Add to Cart'}
                    placement="top-end"
                    enterDelay={400}
                    arrow
                >
                    <IconButton
                        className={clsx(c.button1, {
                            [c.noHoverButton]: noHover,
                            [c.isInCartButton]: isInCart,
                            [c.noHoverButtonCart]: noHover && isInCart,
                        })}
                        aria-label={isInCart ? 'remove from cart' : 'add to cart'}
                        size="small"
                        onClick={() => {
                            if (!isInCart) {
                                const related = getIn(s, ES_PATHS.related)
                                related.src = related.src || {}
                                related.src.size = getIn(s, ES_PATHS.archive.size)
                                related.src.uri = getIn(s, ES_PATHS.uri)

                                dispatch(
                                    addToCart('image', {
                                        uri: getIn(s, ES_PATHS.source),
                                        related: related,
                                        release_id: getIn(s, ES_PATHS.release_id),
                                    })
                                )
                                dispatch(setSnackBarText('Added to Cart!', 'success'))
                            } else {
                                dispatch(removeFromCart(cartIdx))
                                dispatch(setSnackBarText('Removed to Cart!', 'success'))
                            }
                        }}
                    >
                        {isInCart ? <RemoveShoppingCartIcon /> : <AddShoppingCartIcon />}
                    </IconButton>
                </Tooltip>
                )}
            </div>
            {getAppConfig().enableCart && <ShoppingCartIcon className={clsx(c.inCart, 'ProductToolbarInCart')} />}
        </div>
    )
}

export default ProductToolbar
