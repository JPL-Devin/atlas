import React, { useState } from 'react'
import PropTypes from 'prop-types'

import clsx from 'clsx'

import {
    getIn,
    getExtension,
    prettify,
    humanFileSize,
    getPDSUrl,
    getFilename,
    copyToClipboard,
} from '../../core/utils'

import {
    ES_PATHS,
    IMAGE_EXTENSIONS,
    VIDEO_PREVIEW_EXTENSIONS,
    AUDIO_PREVIEW_EXTENSIONS,
} from '../../core/constants'
import { getSharedMissionKey } from '../../config/recordDetail'
import { getAppInstanceKey } from '../../core/appConfig'
import { setInitialVolume } from '../../core/media'
import ContextMenu, { isNewTabClick, useContextMenu } from '../ContextMenu/ContextMenu'

import { InstrumentCard } from '../InstrumentBlurb/InstrumentBlurb'
import ProductIcons from '../ProductIcons/ProductIcons'
import SisResources from '../SisResources/SisResources'

import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Button from '@mui/material/Button'

import PageviewIcon from '@mui/icons-material/Pageview'
import GetAppIcon from '@mui/icons-material/GetApp'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'
import LaunchIcon from '@mui/icons-material/Launch'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CloseIcon from '@mui/icons-material/Close'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import WarningIcon from '@mui/icons-material/Warning'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'

import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import FormControl from '@mui/material/FormControl'

import Image from 'mui-image'

import { makeStyles } from '@mui/styles'

import './ArchivePreview.css'

const TAIL_CHARS = 8
const BROWSE_SIZES = [
    ['Full', undefined],
    ['Large', 'lg'],
    ['Medium', 'md'],
    ['Small', 'sm'],
    ['Tiny', 'xs'],
]

const useStyles = makeStyles((theme) => ({
    Preview: {
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        boxSizing: 'border-box',
        display: 'flex',
        flexFlow: 'column',
        background: theme.palette.swatches.grey.grey100,
        borderLeft: `1px solid ${theme.palette.swatches.grey.grey200}`,
        color: theme.palette.text.primary,
        zIndex: 2,
    },
    PreviewMobile: {
        zIndex: 999,
        display: 'flex',
        flexFlow: 'column',
        borderLeft: 'none',
        background: theme.palette.swatches.grey.grey100,
        color: theme.palette.text.primary,
    },
    header: {
        width: '100%',
        boxSizing: 'border-box',
        background: theme.palette.swatches.grey.grey0,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    headerMobile: {
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        boxSizing: 'border-box',
        background: theme.palette.swatches.grey.grey0,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    headerTitle: {},
    // Same faint-amber notice the record's Product Label uses.
    headerBanner: {
        'fontSize': '13px',
        'lineHeight': 1.4,
        'padding': '8px 12px',
        'background': 'rgba(240, 173, 78, 0.16)',
        'borderTop': '1px solid rgba(240, 173, 78, 0.5)',
        'color': theme.palette.text.primary,
        'display': 'flex',
        'alignItems': 'center',
        'justifyContent': 'space-between',
        'cursor': 'pointer',
        '& > div': {
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
        },
        '& svg': {
            color: theme.palette.swatches.orange.orange500,
            flexShrink: 0,
        },
    },
    icon: {
        fontSize: '24px',
    },
    iconMobile: {
        fontSize: '30px',
        padding: '5px',
    },
    title: {
        fontSize: '14px',
        fontWeight: 'bold',
        margin: '10px 12px 0px 12px',
        fontFamily: 'inherit',
        wordBreak: 'break-all',
    },
    titleMobile: {
        fontSize: '16px',
        margin: '0px',
        fontFamily: 'inherit',
        lineHeight: `${theme.headHeights[2]}px`,
    },
    headerRight: {
        flex: 1,
        display: 'flex',
        justifyContent: 'space-between',
    },
    buttonIcon: {},
    // Labelled, filled controls matching the record page's action row.
    actions: {
        'display': 'flex',
        'alignItems': 'stretch',
        'justifyContent': 'center',
        'flexWrap': 'wrap',
        'gap': '4px',
        'boxSizing': 'border-box',
        'padding': '6px 8px',
        '& .MuiButton-root': {
            fontSize: '12px',
            lineHeight: '16px',
            minWidth: 0,
            padding: '4px 8px',
            borderRadius: '2px',
            textTransform: 'none',
            whiteSpace: 'nowrap',
        },
        '& .MuiButton-startIcon': {
            marginRight: '4px',
        },
        '& .MuiSvgIcon-root': {
            fontSize: '16px',
        },
    },
    action: {
        flexShrink: 0,
    },
    // A slim scrollbar keeps the gutter from cutting into the heading rules.
    body: {
        'flex': 1,
        'overflowY': 'auto',
        'overflowX': 'hidden',
        'scrollbarWidth': 'thin',
        'scrollbarColor': `${theme.palette.swatches.grey.grey300} transparent`,
        '&::-webkit-scrollbar': {
            width: '8px',
        },
        '&::-webkit-scrollbar-thumb': {
            background: theme.palette.swatches.grey.grey300,
            borderRadius: '4px',
        },
    },
    bodyInner: {
        padding: '16px 20px 20px 20px',
    },
    bodyMobile: {},
    properties: {},
    // The record panel's section heading: gold, uppercase, with a rule pulled
    // out to the panel edges.
    heading: {
        fontSize: '12px',
        fontWeight: 'bold',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: theme.palette.swatches.yellow.yellow800,
        borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
        margin: '0 -20px 10px -20px',
        padding: '12px 20px 0 20px',
    },
    sectionBody: {
        marginBottom: '20px',
    },
    // The record Overview's Files cards, reused for the product's own assets.
    fileCards: {
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: '8px',
        marginBottom: '20px',
    },
    fileCard: {
        'boxSizing': 'border-box',
        'display': 'grid',
        'gridTemplateColumns': 'auto minmax(0, 1fr) auto',
        'alignItems': 'center',
        'columnGap': '10px',
        'padding': '10px',
        'borderRadius': '3px',
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'background': theme.palette.swatches.grey.grey0,
        'transition': 'border-color 0.15s ease-out, box-shadow 0.15s ease-out',
        '&:hover': {
            borderColor: theme.palette.swatches.grey.grey300,
            boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.08)',
        },
    },
    // Cards whose actions don't fit beside the name put them on a second row.
    fileCardStacked: {
        'gridTemplateColumns': 'auto minmax(0, 1fr)',
        'rowGap': '8px',
        '& > $fileActions': {
            gridColumn: '1 / -1',
        },
    },
    fileBadge: {
        'display': 'flex',
        'alignItems': 'center',
        'justifyContent': 'center',
        'width': '34px',
        'height': '34px',
        'borderRadius': '3px',
        'background': theme.palette.swatches.grey.grey150,
        'color': theme.palette.swatches.grey.grey600,
        '& > svg': {
            fontSize: '20px',
        },
    },
    fileText: {
        minWidth: 0,
    },
    fileNameRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        minWidth: 0,
    },
    fileName: {
        fontSize: '14px',
        fontWeight: 'bold',
        color: theme.palette.text.primary,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
    },
    fileExt: {
        flexShrink: 0,
        fontSize: '12px',
        fontWeight: 'bold',
        letterSpacing: '0.04em',
        lineHeight: '17px',
        padding: '0 5px',
        borderRadius: '2px',
        background: theme.palette.swatches.grey.grey150,
        color: theme.palette.swatches.grey.grey600,
    },
    fileMeta: {
        display: 'flex',
        fontSize: '12px',
        fontFamily: 'monospace',
        color: theme.palette.swatches.grey.grey500,
        whiteSpace: 'nowrap',
        minWidth: 0,
    },
    fileMetaHead: {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    fileMetaTail: {
        flexShrink: 0,
    },
    fileActions: {
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        gap: '4px',
    },
    fileOpen: {
        '&.MuiIconButton-root': {
            color: theme.palette.swatches.blue.blue600,
        },
    },
    relatedButton: {
        'background': theme.palette.swatches.grey.grey0,
        'color': theme.palette.swatches.blue.blue700,
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'borderRadius': '3px',
        'fontSize': '11px',
        'fontWeight': 'bold',
        'letterSpacing': '0.04em',
        '&:hover': {
            background: theme.palette.swatches.grey.grey0,
            border: `1px solid ${theme.palette.swatches.grey.grey300}`,
        },
        '& .MuiButton-label': {
            lineHeight: '20px',
        },
        '& .MuiButton-endIcon': {
            marginLeft: '6px',
        },
        '& .MuiButton-endIcon > svg': {
            fontSize: '14px',
        },
    },
    // Fields sit on their own white surface, as they do on the record page.
    card: {
        boxSizing: 'border-box',
        padding: '2px 12px',
        borderRadius: '3px',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        background: theme.palette.swatches.grey.grey0,
    },
    propertiesList: {
        'listStyleType': 'none',
        'margin': `0px`,
        'padding': '0px',
        '& > li': {
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 11em) minmax(0, 1fr)',
            columnGap: '16px',
            fontSize: '13px',
            lineHeight: '19px',
            padding: '4px 0',
            wordBreak: 'break-all',
        },
        '& > li + li': {
            borderTop: `1px solid ${theme.palette.swatches.grey.grey150}`,
        },
    },
    key: {
        color: theme.palette.swatches.grey.grey500,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    value: {
        minWidth: 0,
        padding: 0,
        border: 0,
        background: 'none',
        color: 'inherit',
        font: 'inherit',
        textAlign: 'right',
        overflowWrap: 'anywhere',
        cursor: 'pointer',
    },
    image: {
        width: '100%',
        height: '400px',
        position: 'relative',
        overflow: 'hidden',
        background: theme.palette.swatches.grey.grey0,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    previewImage: {
        overflow: 'hidden',
        position: 'static !important',
        objectFit: 'cover !important',
    },
    imageCover: {
        position: 'absolute',
        pointerEvents: 'none',
        top: 0,
        width: '100%',
        height: '100%',
        boxShadow: 'inset 0px 1px 4px 0px rgba(0,0,0,0.10)',
    },
    imageless: {
        'width': '100%',
        'height': '100%',
        'poisition': 'relative',
        '& > div': {
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translateX(-50%) translateY(-50%)',
        },
    },
    // The record viewer's media body, sized to the preview panel.
    media: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexFlow: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        cursor: 'default',
        background: theme.palette.swatches.grey.grey850,
    },
    video: {
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        outline: 'none',
    },
    audio: {
        width: 'calc(100% - 32px)',
    },
    description: {},
    navHeader: {
        'height': `${theme.headHeights[2]}px`,
        'minHeight': `${theme.headHeights[2]}px`,
        'background': theme.palette.swatches.grey.grey0,
        'boxSizing': 'border-box',
        'display': 'flex',
        'justifyContent': 'space-between',
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey200}`,
        '& > div': {
            display: 'flex',
            justifyContent: 'space-between',
        },
        '& > div:last-child': {
            flex: 1,
        },
    },
    backButton: {
        lineHeight: '28px',
        borderRadius: 0,
        color: theme.palette.swatches.grey.grey700,
    },
    emptyPreview: {
        textAlign: 'center',
        margin: `${theme.spacing(10)} 0px`,
        color: theme.palette.swatches.grey.grey500,
        fontSize: '16px',
    },
    formControl: {
        minWidth: 125,
        margin: '0px',
    },
    select: {
        'fontSize': '13px',
        'color': theme.palette.text.primary,
        'background': theme.palette.swatches.grey.grey50,
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'borderRadius': '3px',
        'paddingLeft': '4px',
        '&:before, &:after': {
            display: 'none',
        },
        '& > div:first-child': {
            padding: '2px 20px 2px 6px',
            textAlign: 'left',
        },
        '& > svg': {
            color: theme.palette.swatches.grey.grey500,
            right: '2px',
        },
    },
    // Keeps the version control on the value column's right edge.
    versionSelect: {
        display: 'flex',
        justifyContent: 'flex-end',
        minWidth: 0,
    },
    versionSelectItem: {},
}))

const archiveItemType = PropTypes.shape({
    fs_type: PropTypes.string,
    uri: PropTypes.string,
    key: PropTypes.string,
    instrument: PropTypes.oneOfType([PropTypes.string, PropTypes.arrayOf(PropTypes.string)]),
})

const actionTypes = {
    preview: archiveItemType.isRequired,
    viewProps: PropTypes.object,
    onDownload: PropTypes.func,
    onAdd: PropTypes.func,
    showUnavailableActions: PropTypes.bool,
}

function formatProperty(key, value) {
    if (key === 'size') {return humanFileSize(value, true)}
    if (value != null && typeof value === 'object' &&
        (!Array.isArray(value) || value.some((entry) => entry != null && typeof entry === 'object'))) {
        return JSON.stringify(value)
    }
    return value
}

const ButtonBar = ({ preview, viewProps, onDownload, onAdd, showUnavailableActions }) => {
    const c = useStyles()
    const canOpen = preview.fs_type === 'file' && Boolean(preview.uri)
    return (
        <div className={c.actions} aria-label="product actions">
            {(viewProps || showUnavailableActions) && <Tooltip title="View this product's record page" arrow>
                <span>
                    <Button
                        className={c.action}
                        variant="contained"
                        color="primary"
                        size="small"
                        aria-label="view"
                        startIcon={<PageviewIcon fontSize="small" />}
                        disabled={!viewProps}
                        {...viewProps}
                    >
                        View
                    </Button>
                </span>
            </Tooltip>}
            {(canOpen || showUnavailableActions) && <Tooltip title="Open at the PDS archive" arrow>
                <span>
                    <Button
                        className={c.action}
                        variant="contained"
                        color="primary"
                        size="small"
                        aria-label="open"
                        startIcon={<LaunchIcon fontSize="small" />}
                        disabled={!canOpen}
                        href={canOpen ? getPDSUrl(preview.uri, getIn(preview, ES_PATHS.release_id)) : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Open
                    </Button>
                </span>
            </Tooltip>}
            {(onDownload || showUnavailableActions) && <Tooltip title="Download this file" arrow>
                <span>
                    <Button
                        className={c.action}
                        variant="contained"
                        color="primary"
                        size="small"
                        aria-label="quick download"
                        startIcon={<GetAppIcon fontSize="small" />}
                        disabled={!onDownload}
                        onClick={onDownload}
                    >
                        Download
                    </Button>
                </span>
            </Tooltip>}
            {(onAdd || showUnavailableActions) && <Tooltip title="Add to Cart" arrow>
                <span>
                    <Button
                        className={c.action}
                        variant="contained"
                        color="primary"
                        size="small"
                        aria-label="add to cart"
                        startIcon={<AddShoppingCartIcon fontSize="small" />}
                        disabled={!onAdd}
                        onClick={onAdd}
                    >
                        Add to cart
                    </Button>
                </span>
            </Tooltip>}
        </div>
    )
}

const ArchivePreview = ({
    preview,
    related,
    otherRelated,
    mission,
    hybridStandards = [],
    hybridCopies = {},
    hybridCopyCounts = { loading: false, counts: {} },
    isHybridVolume = false,
    versions = [],
    activeVersion = null,
    onVersionChange,
    onOpenVersionInNewTab,
    isMobile,
    onClose,
    closeLabel = 'back',
    viewProps,
    onDownload,
    onAdd,
    showUnavailableActions,
    menuItems,
}) => {
    const c = useStyles()
    const [failedBrowse, setFailedBrowse] = useState(null)
    const [failedMedia, setFailedMedia] = useState(null)
    const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu()
    const actionProps = { preview, viewProps, onDownload, onAdd, showUnavailableActions }
    const [selectedLabelStandard, setSelectedLabelStandard] = useState('pds4')

    const browseUri = getIn(related, 'gather.pds_archive.related.browse.uri')
    const labelUri = getIn(related, 'gather.pds_archive.related.label.uri')
    const otherLabelUri = getIn(otherRelated, 'gather.pds_archive.related.label.uri')
    const activeStandard = hybridStandards.find(
        (standard) => hybridCopies[standard]?.uri === preview.uri
    )
    const otherStandard = hybridStandards.find((standard) => standard !== activeStandard)
    const labelUris = {}
    labelUris[activeStandard || hybridStandards[0] || 'pds4'] = labelUri
    if (otherStandard) {
        labelUris[otherStandard] = otherLabelUri
    }
    const selectedLabelUri =
        labelUris[selectedLabelStandard] ||
        labelUris.pds4 ||
        labelUris.pds3
    const productUri = related?.uri
    const release_id = getIn(related, ES_PATHS.release_id) ?? getIn(preview, ES_PATHS.release_id)
    const imageUrl = browseUri && IMAGE_EXTENSIONS.includes(getExtension(browseUri, true))
        ? getPDSUrl(browseUri, release_id, 'md') : null
    const hasBrowse = Boolean(browseUri) && (!imageUrl || failedBrowse !== imageUrl)

    // As on the record page, media plays the file itself, never its browse image.
    const mediaType = preview.fs_type === 'file' ? getExtension(preview.uri, true) : ''
    const isVideo = VIDEO_PREVIEW_EXTENSIONS.includes(mediaType)
    const isAudio = AUDIO_PREVIEW_EXTENSIONS.includes(mediaType)
    const mediaUrl =
        isVideo || isAudio ? getPDSUrl(preview.uri, getIn(preview, ES_PATHS.release_id)) : null
    // Keyed by selection, so reselecting a file retries after a load error
    const showMedia = mediaUrl != null && failedMedia !== preview
    const mediaProps = {
        key: mediaUrl,
        src: mediaUrl,
        controls: true,
        preload: 'metadata',
        ref: setInitialVolume,
        onError: () => setFailedMedia(preview),
    }
    // Files get their type icon; directories and volumes keep theirs.
    const placeholderIcon =
        preview.fs_type === 'file' ? (
            <ProductIcons filename={preview.uri} color="dark" />
        ) : (
            <ProductIcons type={preview.fs_type} color="dark" />
        )

    if (Object.keys(preview).length == 0) {
        return (
            <div className={c.Preview}>
                <div className={c.emptyPreview}>No File Object Selected</div>
            </div>
        )
    }

    const openVersionInNewTab = (event, uri) => {
        if (!onOpenVersionInNewTab || !isNewTabClick(event)) {return false}
        event.preventDefault()
        event.stopPropagation()
        onOpenVersionInNewTab(uri)
        return true
    }
    const latestVersionHandlers = {
        onClick: (event) => {
            if (!openVersionInNewTab(event, versions[0].uri)) {onVersionChange(versions[0].uri)}
        },
        onAuxClick: (event) => {
            if (event.button === 1) {openVersionInNewTab(event, versions[0].uri)}
        },
    }

    // Matches the record Overview's Files card: badge, name + extension, path, actions.
    const renderRelatedCard = (label, Icon, uri, actions, stacked) => {
        const filename = getFilename(uri) || ''
        const extension = getExtension(uri)
        return (
            <div className={`${c.fileCard} ${stacked ? c.fileCardStacked : ''}`} key={label}>
                <div className={c.fileBadge}>
                    <Icon />
                </div>
                <div className={c.fileText}>
                    <div className={c.fileNameRow}>
                        <span className={c.fileName}>{label}</span>
                        {extension && <span className={c.fileExt}>{extension.toUpperCase()}</span>}
                    </div>
                    <div className={c.fileMeta} title={filename}>
                        <span className={c.fileMetaHead}>{filename.slice(0, -TAIL_CHARS)}</span>
                        <span className={c.fileMetaTail}>{filename.slice(-TAIL_CHARS)}</span>
                    </div>
                </div>
                <div className={c.fileActions}>{actions}</div>
            </div>
        )
    }

    const openAction = (uri, size) => {
        const filename = getFilename(uri)
        return (
            <Tooltip title={`Open ${filename}`} arrow>
                <IconButton
                    className={c.fileOpen}
                    aria-label={`open ${filename}`}
                    size="small"
                    href={getPDSUrl(uri, release_id, size)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <OpenInNewIcon />
                </IconButton>
            </Tooltip>
        )
    }

    return (
        <div className={clsx(c.Preview, { [c.PreviewMobile]: isMobile, ['fade-in']: isMobile })}>
            {isMobile && (
                <>
                    <div className={clsx(c.navHeader)}>
                        <div>
                            <IconButton
                                className={c.backButton}
                                aria-label={closeLabel}
                                onClick={onClose}
                                size="large"
                            >
                                {closeLabel === 'back' ? <ArrowBackIcon fontSize="small" /> : <CloseIcon fontSize="small" />}
                            </IconButton>
                        </div>
                        <div>
                            <Typography
                                noWrap
                                className={c.titleMobile}
                                title={preview.key}
                                variant="h5"
                            >
                                {preview.key}
                                {' '}
                                {hybridStandards.length > 0 && (
                                    <span
                                        style={{
                                            background: '#e4edf9',
                                            borderRadius: 4,
                                            color: '#1c4fa8',
                                            display: 'inline-block',
                                            fontSize: 10,
                                            fontWeight: 700,
                                            letterSpacing: '.4px',
                                            marginLeft: 4,
                                            padding: '2px 6px',
                                            verticalAlign: 'middle',
                                        }}
                                    >
                                        {hybridStandards.length === 2
                                            ? 'PDS3 + PDS4'
                                            : hybridStandards[0].toUpperCase()}
                                    </span>
                                )}
                            </Typography>
                        </div>
                    </div>

                    {activeVersion != 0 && activeVersion != null && versions.length > 0 ? (
                        <div
                            className={c.headerBanner}
                            aria-label="go to latest version"
                            {...latestVersionHandlers}
                        >
                            <div>
                                <WarningIcon fontSize="small" />
                                <div>A newer version of this data product is available.</div>
                            </div>
                            <ArrowForwardIcon fontSize="small" />
                        </div>
                    ) : null}
                </>
            )}
            {!isMobile && (
                <div className={c.header}>
                    <div className={c.headerTitle}>
                        <div>
                            <Typography className={c.title} title={preview.key} variant="h5">
                                {preview.key}
                                {' '}
                                {hybridStandards.length > 0 && (
                                    <span
                                        style={{
                                            background: '#e4edf9',
                                            borderRadius: 4,
                                            color: '#1c4fa8',
                                            display: 'inline-block',
                                            fontSize: 10,
                                            fontWeight: 700,
                                            letterSpacing: '.4px',
                                            marginLeft: 4,
                                            padding: '2px 6px',
                                            verticalAlign: 'middle',
                                        }}
                                    >
                                        {hybridStandards.length === 2
                                            ? 'PDS3 + PDS4'
                                            : hybridStandards[0].toUpperCase()}
                                    </span>
                                )}
                            </Typography>
                        </div>
                    </div>
                    <div className={c.headerRight}>
                        <ButtonBar {...actionProps} />
                        {onClose && (
                            <IconButton aria-label={closeLabel} onClick={onClose} size="small">
                                <CloseIcon fontSize="small" />
                            </IconButton>
                        )}
                    </div>
                    {activeVersion != 0 && activeVersion != null && versions.length > 0 ? (
                        <div
                            className={c.headerBanner}
                            aria-label="go to latest version"
                            {...latestVersionHandlers}
                        >
                            <div>
                                <WarningIcon fontSize="small" />
                                <div>A newer version of this data product is available.</div>
                            </div>
                            <ArrowForwardIcon fontSize="small" />
                        </div>
                    ) : null}
                </div>
            )}
            <div className={clsx(c.body, { [c.bodyMobile]: isMobile })}>
                <div
                    className={c.image}
                    style={
                        showMedia && isAudio
                            ? { height: '160px' }
                            : !imageUrl && !showMedia
                              ? { height: '100px' }
                              : {}
                    }
                    onContextMenu={menuItems?.length ? openContextMenu : undefined}
                >
                    {menuItems?.length > 0 && (
                        <ContextMenu
                            contextMenu={contextMenu}
                            onClose={closeContextMenu}
                            title={getFilename(preview.uri)}
                            items={menuItems}
                        />
                    )}
                    {showMedia ? (
                        <div className={c.media}>
                            {isVideo ? (
                                // eslint-disable-next-line jsx-a11y/media-has-caption -- archive products ship no caption tracks
                                <video className={c.video} {...mediaProps} />
                            ) : (
                                <>
                                    <ProductIcons filename={preview.uri} />
                                    {/* eslint-disable-next-line jsx-a11y/media-has-caption -- archive products ship no caption tracks */}
                                    <audio className={c.audio} {...mediaProps} />
                                </>
                            )}
                        </div>
                    ) : imageUrl && hasBrowse ? (
                        <Image
                            key={imageUrl}
                            className={c.previewImage}
                            wrapperStyle={{
                                height: '100%',
                                paddingTop: 'unset',
                                position: 'initial',
                            }}
                            duration={250}
                            showLoading
                            src={imageUrl}
                            alt={imageUrl}
                            errorIcon={placeholderIcon}
                            onError={() => setFailedBrowse(imageUrl)}
                        />
                    ) : (
                        <div className={c.imageless}>{placeholderIcon}</div>
                    )}
                    <div className={c.imageCover}></div>
                </div>
                {isMobile && (
                    <div className={c.headerMobile}>
                        <div className={c.headerTop}>
                            <ButtonBar {...actionProps} />
                        </div>
                    </div>
                )}
                <div className={c.bodyInner}>
                    {/*
                        <div className={c.description}>
                            <div className={c.heading}>
                                <Typography noWrap className={c.title2} variant="subtitle2">
                                    Description
                                </Typography>
                                <Divider />
                            </div>
                            <div className={c.sectionBody}>
                                <Typography>
                                    Lorem ipsum dolor sit amet, consectetur adipiscing elit. Fusce
                                    volutpat mi tincidunt nisi gravida tincidunt. Pellentesque a mattis
                                    purus. Sed rutrum, lectus at aliquet dapibus, ligula risus aliquet
                                    mi, id efficitur ex nulla quis augue. Fusce ultrices lectus in dui
                                    scelerisque maximus. Quisque id tristique arcu.
                                </Typography>
                            </div>
                        </div>
                    */}

                    {(productUri || labelUri || otherLabelUri || hasBrowse) && (
                        <>
                            <div className={c.heading}>Files</div>
                            <div className={c.fileCards}>
                                {productUri &&
                                    renderRelatedCard(
                                        'Product',
                                        InsertDriveFileOutlinedIcon,
                                        productUri,
                                        openAction(productUri)
                                    )}
                                {selectedLabelUri &&
                                    renderRelatedCard(
                                        'Label',
                                        DescriptionOutlinedIcon,
                                        selectedLabelUri,
                                        <>
                                            {hybridStandards.length === 2 &&
                                                ['pds4', 'pds3'].map((standard) => {
                                                    const uri = labelUris[standard]
                                                    if (!uri) {
                                                        return null
                                                    }
                                                    return (
                                                        <Button
                                                            key={standard}
                                                            className={c.relatedButton}
                                                            size="small"
                                                            variant={
                                                                selectedLabelUri === uri
                                                                    ? 'contained'
                                                                    : 'outlined'
                                                            }
                                                            aria-pressed={selectedLabelUri === uri}
                                                            onClick={() =>
                                                                setSelectedLabelStandard(standard)
                                                            }
                                                        >
                                                            {getExtension(uri).toUpperCase() ||
                                                                (standard === 'pds3'
                                                                    ? 'LBL'
                                                                    : 'XML')}
                                                        </Button>
                                                    )
                                                })}
                                            {openAction(selectedLabelUri)}
                                        </>
                                    )}
                                {hasBrowse &&
                                    renderRelatedCard(
                                        'Browse',
                                        ImageOutlinedIcon,
                                        browseUri,
                                        BROWSE_SIZES.map(([label, size]) => (
                                            <Button
                                                key={label}
                                                className={c.relatedButton}
                                                size="small"
                                                variant="outlined"
                                                endIcon={<LaunchIcon className={c.buttonIcon} />}
                                                href={getPDSUrl(browseUri, release_id, size)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                {label}
                                            </Button>
                                        )),
                                        true
                                    )}
                            </div>
                        </>
                    )}

                    {hybridStandards.length === 2 &&
                    hybridStandards.some((standard) => hybridCopies[standard]) ? (
                        hybridStandards.map((standard) => {
                            const copy = hybridCopies[standard] || {}
                            const properties = {
                                ...(copy.archive || copy),
                                ...(copy.pds4_label || {}),
                            }
                            return (
                                <div className={c.properties} key={`properties-${standard}`}>
                                    <div className={c.heading}>
                                        {standard.toUpperCase()} Properties
                                    </div>
                                    <div className={clsx(c.sectionBody, c.card)}>
                                        <ul className={c.propertiesList}>
                                            {Object.keys(properties)
                                                .filter(
                                                    (key) =>
                                                        ![
                                                            'file_extension',
                                                            'hybridCopies',
                                                            'hybridUris',
                                                            'uniqueKey',
                                                        ].includes(key)
                                                )
                                                .sort((a, b) => a.localeCompare(b))
                                                .map((key, idx) => {
                                                    const value = formatProperty(
                                                        key,
                                                        properties[key]
                                                    )
                                                    return (
                                                        <li key={idx}>
                                                            <div className={c.key}>
                                                                {prettify(key)}
                                                            </div>
                                                            <button
                                                                type="button"
                                                                className={c.value}
                                                                title={`Click to copy: ${value}`}
                                                                onClick={() =>
                                                                    copyToClipboard(value)
                                                                }
                                                            >
                                                                {value}
                                                            </button>
                                                        </li>
                                                    )
                                                })}
                                        </ul>
                                    </div>
                                </div>
                            )
                        })
                    ) : (
                        <div className={c.properties}>
                            <div className={c.heading}>Properties</div>
                            <div className={clsx(c.sectionBody, c.card)}>
                                <ul className={c.propertiesList}>
                                    {Object.keys(preview)
                                        .filter(
                                            (key) =>
                                                (key !== 'file_extension' ||
                                                    preview.fs_type !== 'directory') &&
                                                !['hybridCopies', 'hybridUris'].includes(key)
                                        )
                                        .sort((a, b) => a.localeCompare(b))
                                        .map((key, idx) => {
                                        const value = formatProperty(key, preview[key])
                                        let versionSelector = null
                                        if (
                                            key.toLowerCase().endsWith('version_id') &&
                                            versions.length > 0
                                        ) {
                                            versionSelector = (
                                                <div className={c.versionSelect}>
                                                    <FormControl
                                                        className={c.formControl}
                                                        size="small"
                                                    >
                                                        <Select
                                                            className={c.select}
                                                            onChange={(e) => onVersionChange(versions[e.target.value].uri)}
                                                            value={
                                                                activeVersion == null
                                                                    ? ''
                                                                    : activeVersion
                                                            }
                                                        >
                                                            {versions.map((v, idx) => {
                                                                return (
                                                                    <MenuItem
                                                                        className={
                                                                            c.versionSelectItem
                                                                        }
                                                                        key={idx}
                                                                        value={idx}
                                                                        onClickCapture={(event) => openVersionInNewTab(event, v.uri)}
                                                                        onAuxClick={(event) => {
                                                                            if (event.button === 1) {openVersionInNewTab(event, v.uri)}
                                                                        }}
                                                                    >
                                                                        <div>{v.version}</div>
                                                                    </MenuItem>
                                                                )
                                                            })}
                                                        </Select>
                                                    </FormControl>
                                                </div>
                                            )
                                        }
                                        return (
                                            <li key={idx}>
                                                <div className={c.key}>{prettify(key)}</div>
                                                {versionSelector || (
                                                    <button
                                                        type="button"
                                                        className={c.value}
                                                        title={`Click to copy: ${value}`}
                                                        onClick={() => {
                                                            copyToClipboard(value)
                                                        }}
                                                    >
                                                        {value}
                                                    </button>
                                                )}
                                            </li>
                                        )
                                        })}
                                </ul>
                            </div>
                        </div>
                    )}

                    {isHybridVolume && (
                        <div className={c.properties}>
                            <div className={c.heading}>Copies</div>
                            <div className={clsx(c.sectionBody, c.card)}>
                                <ul className={c.propertiesList}>
                                    {hybridStandards.map((standard) => {
                                        const count = hybridCopyCounts.counts?.[standard]
                                        const detail = hybridCopyCounts.loading
                                            ? 'counting…'
                                            : count
                                              ? `${new Intl.NumberFormat().format(
                                                    count.files
                                                )} files · ${humanFileSize(count.bytes, true)}`
                                              : null
                                        return (
                                            <li key={standard}>
                                                <div className={c.key}>
                                                    {standard.toUpperCase()}
                                                </div>
                                                <span className={c.value}>
                                                    {detail || '—'}
                                                </span>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </div>
                        </div>
                    )}

                    <InstrumentCard
                        mission={getSharedMissionKey(mission, getAppInstanceKey())}
                        instruments={getIn(related, 'gather.common.instrument') || preview.instrument}
                        headingClassName={c.heading}
                    />
                    <SisResources
                        mission={mission}
                        instruments={preview.instrument}
                        headingClassName={c.heading}
                    />
                </div>
            </div>
        </div>
    )
}

ButtonBar.propTypes = actionTypes

ArchivePreview.propTypes = {
    ...actionTypes,
    related: PropTypes.shape({ uri: PropTypes.string }),
    otherRelated: PropTypes.shape({ uri: PropTypes.string }),
    hybridStandards: PropTypes.arrayOf(PropTypes.string),
    hybridCopies: PropTypes.object,
    hybridCopyCounts: PropTypes.shape({ loading: PropTypes.bool, counts: PropTypes.object }),
    isHybridVolume: PropTypes.bool,
    mission: PropTypes.string,
    versions: PropTypes.arrayOf(PropTypes.shape({ uri: PropTypes.string, version: PropTypes.string })),
    activeVersion: PropTypes.number,
    onVersionChange: PropTypes.func,
    onOpenVersionInNewTab: PropTypes.func,
    isMobile: PropTypes.bool,
    onClose: PropTypes.func,
    closeLabel: PropTypes.string,
    menuItems: PropTypes.arrayOf(PropTypes.object),
}

export default ArchivePreview
