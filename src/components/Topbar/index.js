import React, { useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { useNavigate, useLocation } from 'react-router-dom'

import useMediaQuery from '@mui/material/useMediaQuery'
import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'

import { clsx } from 'clsx'

import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'

import Badge from '@mui/material/Badge'
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined'
import ImageSearchIcon from '@mui/icons-material/ImageSearch'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import CodeIcon from '@mui/icons-material/Code'
import MenuIcon from '@mui/icons-material/Menu'
import MenuOpenIcon from '@mui/icons-material/MenuOpen'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'

import NavigationDrawer from '../NavigationDrawer/NavigationDrawer'
import TopbarCopyLinks from '../CopyLinks/TopbarCopyLinks'
import { isModifiedClick } from '../ContextMenu/ContextMenu'

import {
    setModal,
    getArchiveExplorerPath,
    openInArchiveExplorer,
} from '../../core/redux/actions/actions.js'
import { ES_PATHS, HASH_PATHS, publicUrl } from '../../core/constants'
import { getPublicUrl } from '../../core/runtimeConfig'
import { getAppConfig } from '../../core/appConfig'
import { useReleaseNotes } from '../../core/releaseNotes'

import NASALogoPath from '../../media/images/nasa-logo.svg'

// Construct runtime-aware logo URL
const getNASALogoUrl = () => {
    const publicUrl = getPublicUrl()
    const relativePath =
        NASALogoPath.match(/\/(static\/.+)$/)?.[1] || NASALogoPath.replace(/^\//, '')
    return `${publicUrl}/${relativePath}`
}

const useStyles = makeStyles((theme) => ({
    Topbar: {
        height: theme.headHeights[1],
        width: '100%',
        display: 'flex',
        justifyContent: 'space-between',
        minWidth: 0,
        overflow: 'hidden',
        background: theme.palette.swatches.grey.grey100,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    atlasMobileTopbar: {
        height: 'auto',
        flexShrink: 0,
        flexDirection: 'column',
    },
    left: {
        display: 'flex',
        alignItems: 'center',
        minWidth: 0,
        overflow: 'hidden',
    },
    navButton: {
        'flexShrink': 0,
        'width': theme.headHeights[1],
        'height': theme.headHeights[1],
        'borderRadius': 0,
        'fontSize': 24,
        'color': theme.palette.swatches.grey.grey700,
        'transition': 'color 0.2s ease-out',
        '&:hover': {
            color: theme.palette.text.primary,
        },
    },
    right: {
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
    },
    atlasMobileRight: {
        justifyContent: 'flex-end',
        borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
        '& > .MuiIconButton-root': {
            width: 44,
            height: 44,
            padding: 0,
        },
        '& > .MuiIconButton-root > svg:not(.MuiSvgIcon-root)': { width: 20 },
    },
    logoDiv: {
        flexShrink: 0,
        width: theme.headHeights[1],
        height: theme.headHeights[1],
        padding: 4,
        boxSizing: 'border-box',
    },
    logo: {
        width: 32,
        height: 32,
    },
    nodeTitle: {
        color: 'black',
    },
    appTitle: {
        'display': 'flex',
        'flexFlow': 'column',
        'minWidth': 0,
        'overflow': 'hidden',
        'whiteSpace': 'nowrap',
        '& > div:last-child': {
            display: 'flex',
            flexWrap: 'nowrap',
            marginTop: '-5px',
        },
    },
    node: {
        'color': `${theme.palette.swatches.grey.grey500} !important`,
        'fontWeight': 400,
        'fontSize': 11,
        'margin': 0,
        'padding': `0px ${theme.spacing(1)}`,
        'lineHeight': '22px',
        'textTransform': 'uppercase',
        'textDecoration': 'none !important',
        '& > div': {
            display: 'flex',
        },
        '& > div > a:first-child': {
            textDecoration: 'none !important',
            fontWeight: 'bold',
            marginRight: '3px',
            color: `${theme.palette.swatches.yellow.yellow800} !important`,
        },
        '& > div > a:last-child': {
            textDecoration: 'none !important',
            color: `${theme.palette.swatches.grey.grey500} !important`,
        },
        '& > div > a:hover': {
            textDecoration: 'underline !important',
        },
    },
    appNameDiv: {
        display: 'flex',
    },
    appName: {
        color: theme.palette.text.primary,
        fontWeight: 700,
        fontSize: 14,
        margin: 0,
        padding: `0px ${theme.spacing(0.5)}`,
        lineHeight: '22px',
    },
    titleDivider: {
        color: theme.palette.swatches.grey.grey500,
        fontWeight: 500,
        fontSize: 14,
        margin: 0,
        padding: `0px 3px 0px 2px`,
        lineHeight: '22px',
    },
    appPage: {
        color: theme.palette.swatches.yellow.yellow800,
        fontSize: 14,
        letterSpacing: '1px',
        margin: 0,
        padding: `0px ${theme.spacing(0.5)}`,
        lineHeight: '22px',
        textTransform: 'uppercase',
    },
    dividerV1: {
        background: theme.palette.swatches.grey.grey600,
        margin: `${theme.spacing(0.5)} ${theme.spacing(2)}`,
    },
    dividerV2: {
        background: theme.palette.swatches.grey.grey600,
        margin: theme.spacing(0.5),
    },
    dividerH: {
        background: theme.palette.swatches.grey.grey600,
    },
    button: {
        'width': theme.headHeights[1],
        'height': theme.headHeights[1],
        'borderRadius': 0,
        'fontSize': 20,
        'color': theme.palette.text.muted,
        'transition': 'color 0.2s ease-out',
        'borderTop': `2px solid transparent`,
        'borderBottom': `2px solid transparent`,
        '&:hover': {
            color: theme.palette.text.primary,
        },
    },
    buttonActive: {
        color: theme.palette.swatches.blue.blue500,
        background: 'rgba(0,0,0,0.05)',
        borderBottom: `2px solid ${theme.palette.swatches.blue.blue500}`,
    },
    cartBadge: {
        '& .MuiBadge-badge': {
            background: theme.palette.swatches.red.red600,
            color: 'white',
            right: 4,
            top: 1,
            border: `1px solid ${theme.palette.swatches.grey.grey100}`,
            padding: '0px 3px 0px 3px',
            height: '16px',
            minWidth: '16px;',
        },
    },
    infoBadge: {
        '& .MuiBadge-badge': {
            background: theme.palette.accent.main,
            border: `1px solid ${theme.palette.swatches.grey.grey100}`,
            width: 10,
            height: 10,
            borderRadius: 5,
        },
    },
}))

const Topbar = () => {
    const c = useStyles()

    const location = useLocation()
    const navigate = useNavigate()
    const dispatch = useDispatch()

    const [drawerOpen, setDrawerOpen] = useState(false)

    const theme = useTheme()
    const isMobileXs = useMediaQuery(theme.breakpoints.down('sm'))
    const archiveEnabled = getAppConfig().enableArchiveExplorer
    const isAtlasMobile = archiveEnabled && isMobileXs
    const onRegexSearch = archiveEnabled && location.pathname === HASH_PATHS.regex

    const cart = useSelector((state) => {
        return state.get('cart').toJS() || []
    })
    const cartLength = cart.length

    const { hasUpdate } = useReleaseNotes()

    const recordUri = useSelector((state) => state.getIn(['recordData', ...ES_PATHS.uri]))
    const baseUrl = getPublicUrl()
    const recordArchivePath =
        location.pathname === HASH_PATHS.record &&
        new URLSearchParams(location.search).get('uri') === recordUri
            ? getArchiveExplorerPath(recordUri)
            : null
    const archiveHref = `${baseUrl}${recordArchivePath || HASH_PATHS.fileExplorer}`

    let pageName = null
    switch (location.pathname) {
        case HASH_PATHS.cart:
            pageName = 'Cart'
            break
        case HASH_PATHS.fileExplorer:
            pageName = 'Archive Explorer'
            break
        case HASH_PATHS.regex:
            pageName = onRegexSearch ? 'Regex Search' : null
            break
        case HASH_PATHS.record:
        case HASH_PATHS.search:
            pageName = 'Image Search'
            break
        default:
    }

    return (
        <div className={clsx(c.Topbar, { [c.atlasMobileTopbar]: isAtlasMobile })} data-testid="topbar">
            <NavigationDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
            <div className={c.left}>
                <Tooltip title="Navigation" arrow placement="bottom">
                    <IconButton
                        className={c.navButton}
                        aria-label="navigation"
                        onClick={() => setDrawerOpen(!drawerOpen)}
                    >
                        {drawerOpen ? (
                            <MenuOpenIcon fontSize="inherit" />
                        ) : (
                            <MenuIcon fontSize="inherit" />
                        )}
                    </IconButton>
                </Tooltip>
                <div className={c.logoDiv}>
                    <img className={c.logo} src={getNASALogoUrl()} alt="NASA logo" />
                </div>
                <div className={c.appTitle}>
                    <div className={c.nodeDiv}>
                        <h3 className={c.node}>
                            {isMobileXs ? (
                                'PDSIMG'
                            ) : (
                                <div>
                                    <a href="http://pds.nasa.gov/">PDS</a>
                                    <a href="https://pds-imaging.jpl.nasa.gov/">
                                        Cartography and Imaging Sciences
                                    </a>
                                </div>
                            )}
                        </h3>
                    </div>
                    <div>
                        <div className={c.appNameDiv}>
                            <h1 className={c.appName}>{getAppConfig().appTitle.toUpperCase()}</h1>
                        </div>
                        {pageName && (
                            <>
                                <div className={c.titleDivider}>/</div>
                                <div className={c.appPageDiv}>
                                    {pageName === 'Cart' ? <div className={c.appPage}>{pageName}</div> : <h2 className={c.appPage}>{pageName}</h2>}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>
            <div className={clsx(c.right, { [c.atlasMobileRight]: isAtlasMobile })}>
                {!isMobileXs && location.pathname !== HASH_PATHS.root && <TopbarCopyLinks />}
                <Tooltip title="API Documentation" arrow placement="bottom">
                    <IconButton
                        className={clsx(c.button)}
                        aria-label="go to api documentation"
                        href={`${publicUrl}${HASH_PATHS.apiDocumentation}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        size="large"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            style={{ transform: 'scale(1.5)', fill: 'currentColor' }}
                        >
                            <path d="M7 7H5A2 2 0 0 0 3 9V17H5V13H7V17H9V9A2 2 0 0 0 7 7M7 11H5V9H7M14 7H10V17H12V13H14A2 2 0 0 0 16 11V9A2 2 0 0 0 14 7M14 11H12V9H14M20 9V15H21V17H17V15H18V9H17V7H21V9Z" />
                        </svg>
                    </IconButton>
                </Tooltip>
                <Tooltip title="Image Search" arrow placement="bottom">
                    <IconButton
                        className={clsx(c.button, {
                            [c.buttonActive]: pageName === 'Image Search',
                        })}
                        aria-label="go to image search"
                        href={`${baseUrl}${HASH_PATHS.search}`}
                        onClick={(e) => {
                            if (isModifiedClick(e)) {return}
                            e.preventDefault()
                            navigate(HASH_PATHS.search)
                        }}
                        size="large"
                    >
                        <ImageSearchIcon fontSize="inherit" />
                    </IconButton>
                </Tooltip>

                {archiveEnabled && (
                    <Tooltip title="Archive Explorer" arrow placement="bottom">
                        <IconButton
                            className={clsx(c.button, {
                                [c.buttonActive]: pageName === 'Archive Explorer',
                            })}
                            aria-label="go to archive explorer"
                            href={archiveHref}
                            onClick={(e) => {
                                if (isModifiedClick(e)) {return}
                                e.preventDefault()
                                if (recordArchivePath) {
                                    dispatch(openInArchiveExplorer(recordUri, navigate))
                                } else {
                                    navigate(HASH_PATHS.fileExplorer)
                                }
                            }}
                            size="large"
                        >
                            <AccountTreeIcon fontSize="inherit" />
                        </IconButton>
                    </Tooltip>
                )}

                {archiveEnabled && (
                    <Tooltip title="Regex Search" arrow placement="bottom">
                        <IconButton
                            className={clsx(c.button, { [c.buttonActive]: onRegexSearch })}
                            aria-label="go to regex search"
                            aria-current={onRegexSearch ? 'page' : undefined}
                            href={`${baseUrl}${HASH_PATHS.regex}`}
                            onClick={(e) => {
                                if (isModifiedClick(e)) {return}
                                e.preventDefault()
                                if (!onRegexSearch) {navigate(HASH_PATHS.regex)}
                            }}
                            size="large"
                        >
                            <CodeIcon fontSize="inherit" />
                        </IconButton>
                    </Tooltip>
                )}

                {getAppConfig().enableCart && (
                    <Tooltip title="Cart" arrow placement="bottom">
                        <IconButton
                            className={clsx(c.button, { [c.buttonActive]: pageName === 'Cart' })}
                            aria-label="go to cart"
                            href={`${baseUrl}${HASH_PATHS.cart}`}
                            onClick={(e) => {
                                if (isModifiedClick(e)) {return}
                                e.preventDefault()
                                navigate(HASH_PATHS.cart)
                            }}
                            size="large"
                        >
                            <Badge className={c.cartBadge} badgeContent={cartLength}>
                                <ShoppingCartOutlinedIcon fontSize="inherit" />
                            </Badge>
                        </IconButton>
                    </Tooltip>
                )}

                <Tooltip
                    title={
                        hasUpdate
                            ? `About ${getAppConfig().appTitle} — new release notes`
                            : `About ${getAppConfig().appTitle}`
                    }
                    arrow
                    placement="bottom"
                >
                    <IconButton
                        className={clsx(c.button)}
                        aria-label="info button"
                        onClick={() => dispatch(setModal('information'))}
                        size="large"
                    >
                        <Badge
                            className={c.infoBadge}
                            variant="dot"
                            overlap="circular"
                            invisible={!hasUpdate}
                            data-testid="info-release-notes-badge"
                        >
                            <InfoOutlinedIcon fontSize="inherit" />
                        </Badge>
                    </IconButton>
                </Tooltip>
            </div>
        </div>
    )
}

export default Topbar
