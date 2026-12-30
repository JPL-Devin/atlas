import React, { useState, useEffect } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'

import Url from 'url-parse'
import clsx from 'clsx'

import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Snackbar from '@mui/material/Snackbar'
import MuiAlert from '@mui/material/Alert'

import LinkIcon from '@mui/icons-material/Link'
import RefreshIcon from '@mui/icons-material/Refresh'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'

import { makeStyles } from '@mui/styles'

import { setFilexPreview, removeFilexColumn } from '../../../core/redux/actions/actions.js'
import { copyToClipboard, splitUri } from '../../../core/utils'
import { HASH_PATHS, ES_PATHS } from '../../../core/constants'
import { getAppConfig } from '../../../core/appConfig'

const useStyles = makeStyles((theme) => ({
    Heading: {
        'display': 'flex',
        'justifyContent': 'space-between',
        'alignItems': 'center',
        'width': '100%',
        'background': theme.palette.swatches.grey.grey100,
        'height': theme.headHeights[2],
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey200}`,
        '& > div': {
            display: 'flex',
            alignItems: 'center',
        },
        '& > div:first-child': {
            flex: 1,
            minWidth: 0,
        },
    },
    hide: {
        height: '0px',
        overflow: 'hidden',
    },
    // Shrinks to whatever the trailing icon buttons leave, however many there
    // are.
    path: {
        margin: 0,
        padding: `0px ${theme.spacing(1)} 0px ${theme.spacing(3)}`,
        boxSizing: 'border-box',
        flex: 1,
        minWidth: 0,
    },
    pathTitle: {
        'fontSize': 14,
        'fontWeight': 'bold',
        'lineHeight': `${theme.headHeights[2]}px`,
        'fontFamily': 'monospace',
        'textOverflow': 'ellipsis',
        'whiteSpace': 'nowrap',
        'overflow': 'hidden',
        '& > span:first-child': {
            color: theme.palette.swatches.grey.grey500,
        },
    },
    copyLink: {
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
    },
    selectionGroup: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        paddingRight: '8px',
        marginRight: '4px',
        borderRight: `1px solid ${theme.palette.swatches.grey.grey200}`,
        flexShrink: 0,
    },
    clearSelectionButton: {
        'fontSize': '10.5px',
        'lineHeight': '14px',
        'minWidth': 0,
        'minHeight': 0,
        'padding': '4px 8px',
        'textTransform': 'none',
        'color': theme.palette.swatches.grey.grey700,
        '&:hover': {
            background: theme.palette.swatches.grey.grey150,
        },
    },
    addSelectedButton: {
        'color': theme.palette.text.secondary,
        'fontSize': '10.5px',
        'lineHeight': '14px',
        'margin': '0 2px',
        'minHeight': 0,
        'padding': '3px 8px',
        'whiteSpace': 'nowrap',
        'background': theme.palette.accent.main,
        '& .MuiButton-endIcon': {
            marginLeft: '4px',
        },
        '& .MuiButton-endIcon .MuiSvgIcon-root': {
            fontSize: '16px',
        },
        '&:hover': {
            background: theme.palette.accent.secondary,
        },
        '&.Mui-disabled': {
            background: theme.palette.swatches.grey.grey150,
            color: theme.palette.swatches.grey.grey500,
        },
    },
    menuItems: {
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
    },
    copyButton: {
        'padding': 10,
        'borderRadius': 0,
        'opacity': 0.5,
        'transition': 'opacity 0.2s ease-out',
        '&:hover': {
            opacity: 1,
        },
    },
    copyIcon: {
        fontSize: 20,
    },
    snackbar: {
        fontSize: 14,
        fontWeight: 'bold',
    },
}))

const Heading = (props) => {
    const {
        menuItems,
        hide,
        selectedCount = 0,
        isAddingSelected = false,
        onAddSelectedToCart,
        onClearSelection,
    } = props

    const c = useStyles()

    const dispatch = useDispatch()
    const navigate = useNavigate()
    const location = useLocation()

    const preview = useSelector((state) => {
        const filexPreview = state.get('filexPreview')
        return typeof filexPreview.toJS === 'function' ? {} : filexPreview
    })

    //========= Update page URL to match state ==========
    const columns = useSelector((state) => {
        const cols = state.get('columns')
        return typeof cols.toJS === 'function' ? [] : cols
    })

    const getParams = []

    columns.forEach((c) => {
        if (c.type === 'filter') {
            let v = c.value.split('.')
            v = v[v.length - 1]
            if (c.active) getParams.push({ key: v, value: c.active.key })
        } else if (c.type === 'volume') {
            if (c.active) {
                getParams.push({ key: 'bundle', value: c.active.key })
                // Add pds_standard parameter to distinguish bundles from volumes
                const pdsStandard = (c.active.type === 'volume') ? '3' : '4'
                getParams.push({ key: 'pds', value: pdsStandard })
            }
        }
    })

    let path = preview.uri ? preview.uri : null
    if (preview.fs_type === 'file') path += '-'
    if (path) getParams.push({ key: 'uri', value: path })

    let fullPath = ''
    let url = ''
    getParams.forEach((p, idx) => {
        
        url += `${idx === 0 ? '?' : '&'}${p.key}=${encodeURI(p.value)}`

        const skipKeys = ['pds'];
        if (skipKeys.includes(p.key.toLowerCase())) {
            return;
        }

        let v = p.value
        if (p.key === 'uri') v = splitUri(v).relativeUrl || ''
        fullPath += `${v[0] === '/' ? '' : '/'}${v}`
        
    })
    if (fullPath[fullPath.length - 1] == '-') fullPath = fullPath.slice(0, -1)

    useEffect(() => {
        if (url !== '') {
            const newPath = HASH_PATHS.fileExplorer + url
            if (location.pathname + location.search !== newPath) {
                navigate(newPath, { replace: true, state: location.state })
            }
        }
    }, [location.pathname, location.search, location.state, navigate, url])

    const [openSnackbar, setOpenSnackbar] = useState(false)

    const handleOpenSnackbar = () => {
        setOpenSnackbar(true)
    }

    const handleCloseSnackbar = (e, reason) => {
        if (reason === 'clickaway') return
        setOpenSnackbar(false)
    }

    const cartEnabled = getAppConfig().enableCart

    return (
        <div className={clsx(c.Heading, { [c.hide]: hide })}>
            <div>
                <div className={c.path}>
                    <Typography className={c.pathTitle} variant="h4">
                        <span>{fullPath.split('/').splice(0, 3).join('/')}</span>
                        <span>/{fullPath.split('/').splice(3).join('/')}</span>
                    </Typography>
                </div>
                {(cartEnabled || selectedCount > 0) && (
                    <div className={c.selectionGroup}>
                        {selectedCount > 0 && (
                            <Button
                                className={c.clearSelectionButton}
                                size="small"
                                aria-label="clear selection"
                                onClick={() => onClearSelection && onClearSelection()}
                            >
                                Clear ({selectedCount})
                            </Button>
                        )}
                        {cartEnabled && (
                            <Tooltip
                                title={
                                    selectedCount > 0
                                        ? 'Add Selected Items to Cart'
                                        : 'Select items with checkboxes or Shift+click to add to cart'
                                }
                                arrow
                            >
                                <span>
                                    <Button
                                        className={c.addSelectedButton}
                                        variant="contained"
                                        size="small"
                                        aria-label="add selected items to cart"
                                        disabled={selectedCount === 0 || isAddingSelected}
                                        onClick={() =>
                                            onAddSelectedToCart && onAddSelectedToCart()
                                        }
                                        endIcon={<AddShoppingCartIcon fontSize="small" />}
                                    >
                                        {selectedCount > 0
                                            ? `Add Selected (${selectedCount})`
                                            : 'Add Selected to Cart'}
                                    </Button>
                                </span>
                            </Tooltip>
                        )}
                    </div>
                )}
                <div className={c.copyLink}>
                    <Tooltip title="Reset Path" arrow>
                        <IconButton
                            className={c.copyButton}
                            aria-label="Reset path"
                            onClick={() => {
                                const newPath = HASH_PATHS.fileExplorer
                                const currentURL = new Url(window.location, true)

                                if (onClearSelection) {
                                    onClearSelection()
                                }
                                dispatch(setFilexPreview({}))
                                if (Object.keys(currentURL.query).length > 0)
                                    navigate(newPath, { replace: true, state: location.state })
                                dispatch(removeFilexColumn(0))
                            }}
                            size="large"
                        >
                            <RefreshIcon
                                className={c.copyIcon}
                                style={{ transform: 'rotateY(180deg)' }}
                            />
                        </IconButton>
                    </Tooltip>
                    <Tooltip title="Copy Link" arrow>
                        <IconButton
                            className={c.copyButton}
                            aria-label="copy link to file explorer"
                            onClick={() => {
                                copyToClipboard(window.location.href)
                                handleOpenSnackbar()
                            }}
                            size="large">
                            <LinkIcon className={c.copyIcon} />
                        </IconButton>
                    </Tooltip>
                </div>
            </div>
            <div className={c.menuItems}>{menuItems && menuItems.map((m) => m)}</div>
            <Snackbar
                anchorOrigin={{
                    vertical: 'top',
                    horizontal: 'center',
                }}
                open={openSnackbar}
                autoHideDuration={4000}
                onClose={handleCloseSnackbar}
            >
                <MuiAlert
                    className={c.snackbar}
                    elevation={6}
                    variant="filled"
                    onClose={handleCloseSnackbar}
                    severity="success"
                >
                    Copied Link to Clipboard!
                </MuiAlert>
            </Snackbar>
        </div>
    );
}

Heading.propTypes = {}

export default Heading
