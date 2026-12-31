import React, { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'

import Chip from '@mui/material/Chip'
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import Input from '@mui/material/Input'
import InputAdornment from '@mui/material/InputAdornment'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import Skeleton from '@mui/material/Skeleton'
import FormControl from '@mui/material/FormControl'
import Tooltip from '@mui/material/Tooltip'

import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import CloseIcon from '@mui/icons-material/Close'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import SearchIcon from '@mui/icons-material/Search'
import DownloadIcon from '@mui/icons-material/Download'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import CodeOutlinedIcon from '@mui/icons-material/CodeOutlined'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import MemoryOutlinedIcon from '@mui/icons-material/MemoryOutlined'
import GridOnOutlinedIcon from '@mui/icons-material/GridOnOutlined'

import {
    isNewTabClick,
    openRecordInNewTab,
} from '../../../../../components/ContextMenu/ContextMenu'

import {
    copyToClipboard,
    getIn,
    getPDSUrl,
    getFilename,
    prettify,
} from '../../../../../core/utils.js'
import {
    getDownloadProducts,
    getSupplementalProducts,
} from '../../../../../core/recordDownloads.js'
import { streamDownloadFile } from '../../../../../core/downloaders/ZipStream.js'
import { HASH_PATHS, ES_PATHS } from '../../../../../core/constants.js'
import { getAppConfig, getAppInstanceKey } from '../../../../../core/appConfig.js'
import { getSharedMissionKey } from '../../../../../config/recordDetail'
import {
    getInstrumentInfo,
    getInstrumentsForRecord,
    getMissionBlurb,
    getSpacecraftBlurb,
    getProductTypeBlurbs,
    getKindBlurb,
    getObjectTypeBlurb,
    getTargetBlurbs,
} from '../../../../../core/blurbs.js'
import { InstrumentTooltip } from '../../../../../components/InstrumentBlurb/InstrumentBlurb.js'
import {
    parseRecordFilename,
    readProductType,
    resolvePresentation,
} from '../../../../../core/recordPresentation'
import { LIGHT_COLORS } from '../../../filenameColors'
import { setRecordViewTab, setSnackBarText } from '../../../../../core/redux/actions/actions.js'

import tileIcons from './tileIcons.js'
import PanelHeader from '../../PanelHeader/PanelHeader'
import LabelActions from '../../PanelHeader/LabelActions'
import { RelatedResources } from './RelatedResources.js'

// File cards read by type: rasters, text/label formats, tilesets, then binary.
const FILE_ICONS = {
    image: ImageOutlinedIcon,
    markup: CodeOutlinedIcon,
    text: DescriptionOutlinedIcon,
    tiles: GridOnOutlinedIcon,
    binary: MemoryOutlinedIcon,
}
const FILE_KINDS = {
    png: 'image',
    jpg: 'image',
    jpeg: 'image',
    gif: 'image',
    tif: 'image',
    tiff: 'image',
    webp: 'image',
    xml: 'markup',
    json: 'markup',
    lbl: 'text',
    txt: 'text',
    cat: 'text',
    fmt: 'text',
    csv: 'text',
    dzi: 'tiles',
    img: 'binary',
    dat: 'binary',
    bin: 'binary',
    cub: 'binary',
    qub: 'binary',
    raw: 'binary',
}

// Trailing characters kept when a card filename truncates in the middle.
const TAIL_CHARS = 12

const fileIconFor = (file) => {
    const kind = FILE_KINDS[(file.extension || '').toLowerCase()]
    return FILE_ICONS[kind] || InsertDriveFileOutlinedIcon
}

const useStyles = makeStyles((theme) => ({
    // The caption leads the panel body rather than floating over the image.
    captionCard: {
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '6px',
        padding: '10px 12px 8px 12px',
        marginBottom: '20px',
        borderRadius: '3px',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        background: theme.palette.swatches.grey.grey0,
    },
    // The copy control sits in the card's top-right corner, clear of the text.
    cardBody: {
        flex: 1,
        minWidth: 0,
    },
    captionChips: {
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '6px',
        marginTop: '8px',
    },
    // Classifications sit opposite the descriptive chips.
    mlChips: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        marginLeft: 'auto',
    },
    mlChip: {
        'height': '20px',
        'background': theme.palette.swatches.orange.orange600,
        'color': theme.palette.swatches.grey.grey800,
        'fontWeight': 'bold',
        'fontSize': '11px',
        '& .MuiChip-label': {
            padding: '0px 8px',
        },
    },
    chip: {
        fontSize: '11px',
        lineHeight: '18px',
        padding: '0 8px',
        borderRadius: '9px',
        background: theme.palette.swatches.grey.grey150,
        color: theme.palette.swatches.grey.grey800,
        whiteSpace: 'nowrap',
    },
    // A code the filename grammar can explain: it takes that segment's colour
    // and carries its meaning on hover.
    explained: {
        cursor: 'help',
        textDecoration: 'underline dotted currentColor',
        textUnderlineOffset: '3px',
    },
    chipExplained: {
        fontWeight: 'bold',
        cursor: 'help',
        textDecoration: 'underline dotted currentColor',
        textUnderlineOffset: '2px',
    },
    captionTitle: {
        fontSize: '14px',
        fontWeight: 'bold',
        lineHeight: '20px',
        color: theme.palette.text.primary,
    },
    captionDescription: {
        fontSize: '13px',
        lineHeight: '19px',
        color: theme.palette.swatches.grey.grey600,
        marginTop: '4px',
    },
    // Set off from the description's prose as a terse, ruled-off line.
    captionText: {
        fontSize: '12px',
        lineHeight: '18px',
        fontStyle: 'italic',
        color: theme.palette.swatches.grey.grey500,
        borderLeft: `2px solid ${theme.palette.swatches.grey.grey300}`,
        paddingLeft: '8px',
        marginTop: '6px',
    },
    captionFoot: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginTop: '6px',
    },
    captionCopy: {
        'padding': '2px',
        'color': theme.palette.swatches.grey.grey500,
        'transition': 'color 0.15s ease-out, background 0.15s ease-out',
        '&:hover': {
            color: theme.palette.swatches.grey.grey900,
            background: theme.palette.swatches.grey.grey150,
        },
        '& .MuiSvgIcon-root': {
            fontSize: '15px',
        },
        // 24px hit area without resizing the icon button.
        '&::after': {
            content: '""',
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: '24px',
            height: '24px',
            transform: 'translate(-50%, -50%)',
        },
    },
    captionAuthor: {
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey500,
        whiteSpace: 'nowrap',
    },
    // A strip of the product's timestamps: a node per time, with the elapsed
    // span named on the connector between them.
    timeline: {
        display: 'flex',
        alignItems: 'flex-start',
        margin: '4px 0 20px 0',
    },
    timelineNode: {
        display: 'flex',
        flexFlow: 'column',
        alignItems: 'center',
        flexShrink: 0,
        gap: '3px',
        animation: '$stepIn 260ms ease-out both',
    },
    '@keyframes stepIn': {
        from: { opacity: 0, transform: 'translateY(3px)' },
        to: { opacity: 1, transform: 'none' },
    },
    // The connectors draw left to right, so the strip reads as elapsed time.
    '@keyframes ruleIn': {
        from: { transform: 'scaleX(0)' },
        to: { transform: 'scaleX(1)' },
    },
    timelineDot: {
        width: '8px',
        height: '8px',
        borderRadius: '50%',
        background: theme.palette.swatches.grey.grey400,
    },
    // Swatches a timeline entry can name, so each timestamp reads as its own step.
    timelineDotBlue: {
        background: theme.palette.swatches.blue.blue700,
    },
    timelineDotGreen: {
        background: theme.palette.swatches.green.green500,
    },
    timelineDotLightblue: {
        background: theme.palette.swatches.blue.blue300,
    },
    timelineDotPurple: {
        background: theme.palette.swatches.purple.purple500,
    },
    timelineLabel: {
        fontSize: '11px',
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        color: theme.palette.swatches.grey.grey500,
        whiteSpace: 'nowrap',
    },
    // A dotted underline marks the labels that explain themselves on hover.
    timelineLabelExplained: {
        cursor: 'help',
        borderBottom: `1px dotted ${theme.palette.swatches.grey.grey400}`,
    },
    timelineValue: {
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey700,
        whiteSpace: 'nowrap',
    },
    // The connector carries the gap label, centred on the rule between nodes.
    timelineSpan: {
        flex: 1,
        minWidth: '24px',
        display: 'flex',
        flexFlow: 'column',
        alignItems: 'center',
        gap: '3px',
    },
    // Reaches under each neighbouring node so it meets the dots, and darkens
    // left to right to read as the direction of time.
    timelineRule: {
        width: 'calc(100% + 68px)',
        margin: '4px -34px 0 -34px',
        transformOrigin: 'left center',
        animation: '$ruleIn 260ms ease-out both',
        height: '1px',
        background: `linear-gradient(to right, ${theme.palette.swatches.grey.grey300}, ${theme.palette.swatches.grey.grey600})`,
    },
    timelineGap: {
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey600,
        whiteSpace: 'nowrap',
    },
    skeleton: {
        backgroundColor: theme.palette.swatches.grey.grey150,
    },
    metadata: {
        width: 'var(--record-panel-width, 770px)',
        height: '100%',
        color: theme.palette.text.primary,
        boxSizing: 'border-box',
        display: 'flex',
        flexFlow: 'column',
        background: theme.palette.swatches.grey.grey100,
        borderRight: `1px solid ${theme.palette.swatches.grey.grey200}`,
        // Stacked, the panel's rows join the page column directly so the header
        // can sit above the image while the body follows it.
        [theme.breakpoints.down('lg')]: {
            display: 'contents',
        },
    },
    // A slim scrollbar keeps the gutter from cutting into the heading rules.
    metadataScroll: {
        'flex': 1,
        'minHeight': 0,
        'overflowY': 'auto',
        'padding': '16px 20px 20px 20px',
        'scrollbarWidth': 'thin',
        'scrollbarColor': `${theme.palette.swatches.grey.grey300} transparent`,
        '&::-webkit-scrollbar': {
            width: '8px',
        },
        '&::-webkit-scrollbar-thumb': {
            background: theme.palette.swatches.grey.grey300,
            borderRadius: '4px',
        },
        [theme.breakpoints.down('lg')]: {
            flex: 'unset',
            overflowY: 'unset',
        },
    },
    heading: {
        fontSize: '12px',
        fontWeight: 'bold',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        // The site titlebar's goldenrod, which reads on the light panel.
        color: theme.palette.swatches.yellow.yellow800,
        borderTop: `1px solid ${theme.palette.swatches.grey.grey200}`,
        // Negative margins pull the rule out to the panel edges.
        margin: '0 -20px 10px -20px',
        padding: '12px 20px 0 20px',
    },
    tiles: {
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        gap: '8px',
        marginBottom: '20px',
        [theme.breakpoints.down('md')]: {
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        },
        [theme.breakpoints.down('sm')]: {
            gridTemplateColumns: 'minmax(0, 1fr)',
        },
    },
    tile: {
        background: theme.palette.swatches.grey.grey0,
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRadius: '2px',
        padding: '8px 10px',
        minWidth: 0,
    },
    tileLabel: {
        'display': 'flex',
        'alignItems': 'center',
        'gap': '4px',
        'fontSize': '11px',
        'textTransform': 'uppercase',
        'letterSpacing': '0.04em',
        'color': theme.palette.swatches.grey.grey500,
        'whiteSpace': 'nowrap',
        'overflow': 'hidden',
        '& > svg': {
            fontSize: '15px',
            flexShrink: 0,
        },
    },
    tileLabelText: {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    // Values never wrap, so a card is always exactly two lines; the full text
    // stays available as a tooltip and in the sections below.
    tileValue: {
        fontSize: '14px',
        lineHeight: '20px',
        minWidth: 0,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    // A paired tile splits into two equal halves, so both fields read at full
    // size with only a rule between them.
    tileHalves: {
        display: 'flex',
        alignItems: 'stretch',
        minWidth: 0,
    },
    tileHalf: {
        flex: 1,
        minWidth: 0,
    },
    tileHalfPaired: {
        paddingLeft: '10px',
        marginLeft: '10px',
        borderLeft: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    // A heading with a control on its right, otherwise spaced like the rest.
    actionHeading: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
    },
    allFields: {
        'fontFamily': 'inherit',
        'fontSize': '11px',
        'fontWeight': 'bold',
        'letterSpacing': '0.04em',
        'textTransform': 'none',
        'padding': '6px 10px',
        'borderRadius': '2px',
        'border': 'none',
        // blue800 rather than blue700: white on blue700 is only 4.2:1.
        'background': theme.palette.swatches.blue.blue800,
        'color': theme.palette.swatches.grey.grey0,
        'cursor': 'pointer',
        'transition': 'background 0.15s ease-out',
        '&:hover': {
            background: theme.palette.swatches.blue.blue900,
        },
    },
    filter: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        margin: '10px 0 8px 0',
    },
    // A quiet inset field rather than an underline, so it doesn't compete with
    // the section dividers below it.
    filterInput: {
        'flex': 1,
        'fontSize': '13px',
        'color': theme.palette.text.primary,
        'padding': '2px 6px',
        'borderRadius': '3px',
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'background': theme.palette.swatches.grey.grey50,
        'transition': 'border-color 0.15s ease-out, background 0.15s ease-out',
        '&:before, &:after': {
            display: 'none',
        },
        '&:hover': {
            borderColor: theme.palette.swatches.grey.grey300,
        },
        '&.Mui-focused': {
            borderColor: theme.palette.swatches.blue.blue700,
            background: theme.palette.swatches.grey.grey0,
        },
        '& .MuiSvgIcon-root': {
            fontSize: '18px',
            color: theme.palette.swatches.grey.grey500,
        },
        '& input::placeholder': {
            color: theme.palette.swatches.grey.grey500,
            opacity: 1,
        },
    },
    clearFilter: {
        color: theme.palette.swatches.grey.grey500,
        transition: 'opacity 0.2s ease-out',
    },
    // Fields sit on their own surface, like the caption and At-a-glance cards.
    fieldsCard: {
        boxSizing: 'border-box',
        padding: '2px 12px 2px 12px',
        marginBottom: '20px',
        borderRadius: '3px',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        background: theme.palette.swatches.grey.grey0,
    },
    // Hairline dividers run the full card width, so the groups read as one
    // list rather than stacked boxes.
    section: {
        'borderTop': `1px solid ${theme.palette.swatches.grey.grey150}`,
        'margin': '0 -12px',
        'padding': '0 12px',
        // Rows indent under the section head's chevron.
        '& .MuiCollapse-root': {
            marginLeft: '22px',
        },
        // The app's global Collapse styling adds a left rule that reads as a
        // stray vertical line here.
        '& .MuiCollapse-wrapper': {
            borderLeft: 'none',
        },
    },
    sectionChevron: {
        transition: 'transform 200ms ease-out',
    },
    sectionChevronOpen: {
        transform: 'rotate(90deg)',
    },
    sectionHead: {
        'display': 'flex',
        'alignItems': 'center',
        'justifyContent': 'space-between',
        'width': '100%',
        'padding': '8px 0',
        'background': 'none',
        'border': 'none',
        'cursor': 'pointer',
        // Gold marks the panel's top-level headings; a group inside `Fields` is
        // a level down, so it stays grey.
        'color': theme.palette.swatches.grey.grey700,
        'fontSize': '13px',
        'fontWeight': 'bold',
        'textAlign': 'left',
        '& > span': {
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
        },
        '& .MuiSvgIcon-root': {
            fontSize: '18px',
            color: theme.palette.swatches.grey.grey500,
        },
    },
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
    // A tinted square keeps the type icon legible at card scale.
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
    // Head truncates so the ellipsis lands mid-name and the tail stays readable.
    fileMetaHead: {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    fileMetaTail: {
        flexShrink: 0,
    },
    fileSize: {
        flexShrink: 0,
        fontSize: '14px',
        color: theme.palette.swatches.grey.grey600,
        whiteSpace: 'nowrap',
    },
    fileActions: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
    },
    fileDownload: {
        '&.MuiIconButton-root': {
            color: theme.palette.swatches.blue.blue600,
        },
    },
    sectionCount: {
        fontSize: '12px',
        fontWeight: 'normal',
        color: theme.palette.swatches.grey.grey500,
    },
    // One grid, so every label and every value share a column edge instead of
    // meeting at a ragged gutter.
    row: {
        'display': 'grid',
        'gridTemplateColumns': 'minmax(0, 11em) minmax(0, 1fr)',
        'columnGap': '16px',
        'padding': '4px 0',
        'fontSize': '13px',
        'lineHeight': '19px',
        '&:hover $rowCopy': {
            opacity: 1,
        },
    },
    rowLabel: {
        color: theme.palette.swatches.grey.grey500,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    rowValue: {
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'flex-end',
        gap: '4px',
        minWidth: 0,
        color: theme.palette.text.primary,
        textAlign: 'right',
        overflowWrap: 'anywhere',
    },
    rowCopy: {
        'opacity': 0,
        'padding': '1px',
        'color': theme.palette.swatches.grey.grey500,
        'transition': 'opacity 0.15s ease-out',
        '&.Mui-focusVisible': {
            opacity: 1,
        },
        '& .MuiSvgIcon-root': {
            fontSize: '13px',
        },
        // 24px hit area without resizing the icon button.
        '&::after': {
            content: '""',
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: '24px',
            height: '24px',
            transform: 'translate(-50%, -50%)',
        },
    },
    noMatches: {
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey500,
        padding: '8px 0',
    },
    // Same surface as the caption card, copy control included.
    citationCard: {
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '6px',
        padding: '12px 12px 8px 12px',
        marginBottom: '20px',
        borderRadius: '3px',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        background: theme.palette.swatches.grey.grey0,
    },
    citation: {
        fontSize: '13px',
        lineHeight: '19px',
        color: theme.palette.text.primary,
        overflowWrap: 'anywhere',
    },
    citationFoot: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginTop: '6px',
    },
    select: {
        'fontSize': '12px',
        'marginLeft': '4px',
        'color': theme.palette.text.primary,
        '& .MuiOutlinedInput-notchedOutline': {
            borderColor: theme.palette.swatches.grey.grey300,
        },
        '& .MuiSvgIcon-root': {
            color: theme.palette.swatches.grey.grey500,
        },
    },
    selectMenu: {
        '& .MuiPaper-root': {
            background: theme.palette.swatches.grey.grey0,
            color: theme.palette.text.primary,
        },
        '& .MuiMenuItem-root.Mui-selected, & .MuiMenuItem-root:hover': {
            background: theme.palette.swatches.grey.grey150,
        },
    },
}))

// Sections open on load; the rest start collapsed, as in the mockup.
const OPEN_SECTIONS = ['identification']

const matches = (row, filter) =>
    filter === '' ||
    String(row.label).toLowerCase().includes(filter) ||
    String(row.value).toLowerCase().includes(filter)

const Overview = (props) => {
    const { recordData, versions, activeVersion, loading } = props
    const c = useStyles()
    const location = useLocation()
    const navigate = useNavigate()
    const skipVersionChangeRef = useRef(false)
    const dispatch = useDispatch()
    const theme = useTheme()
    const isNarrow = useMediaQuery(theme.breakpoints.down('md'))
    const isPhone = useMediaQuery(theme.breakpoints.down('sm'))
    const isTwoUp = useMediaQuery(theme.breakpoints.down('md'))
    // Mirrors the tile grid's own breakpoints.
    const tileColumns = isPhone ? 1 : isTwoUp ? 2 : 3
    const [filterString, setFilterString] = useState('')
    const filterInputRef = useRef(null)
    const [collapsed, setCollapsed] = useState({})

    const pds_standard = getIn(recordData, ES_PATHS.pds_standard)
    const parsedFilename = parseRecordFilename(getIn(recordData, ES_PATHS.file_name), recordData)

    // A pending record isn't a product without a browse image, so it shows the
    // loading state rather than the empty state.
    const isLoading = loading === true && Object.keys(recordData || {}).length === 0

    const presentation = resolvePresentation(recordData, { instance: getAppInstanceKey() })

    // Phones show only the priority tiles; wider viewports show the configured
    // maximum in the same configured order. Whole rows are preferred, but a
    // record with less than a row's worth still shows what it has.
    const available = isNarrow
        ? presentation.tiles.slice(0, presentation.priorityTiles)
        : presentation.tiles
    const wholeRows = Math.floor(available.length / tileColumns) * tileColumns
    const tiles = available.slice(0, wholeRows || available.length)
    const caption = presentation.caption || presentation.shortCaption
    const captionCopy =
        [presentation.captionTitle, presentation.description, caption]
            .filter((text) => text != null)
            .join('\n') || null

    // The filename's product type code, so wherever that code shows up it can
    // explain itself on hover instead of reading as an acronym.
    const productType = readProductType(parsedFilename)
    const productTypeTitle = productType == null ? null : productType.meaning
    const productTypeColor = productType == null ? null : LIGHT_COLORS[productType.color]
    const isProductType = (value) => productType != null && value === productType.code

    const firstValue = (value) => (Array.isArray(value) ? value[0] : value)
    const recordMission = getSharedMissionKey(
        firstValue(getIn(recordData, ES_PATHS.mission)),
        getAppInstanceKey()
    )
    const rawSpacecraft = firstValue(getIn(recordData, 'gather.common.spacecraft'))
    const rawTarget = getIn(recordData, ES_PATHS.target)
    const rawProductType = firstValue(getIn(recordData, 'gather.common.product_type'))
    const rawKind = firstValue(getIn(recordData, 'gather.common.kind'))
    const rawObjectType = firstValue(getIn(recordData, 'gather.common.object_type'))
    const rawInstrument = getIn(recordData, ES_PATHS.instrument)
    const rawInstrumentName = getIn(recordData, 'gather.common.instrument_name')
    const recordInstruments = getInstrumentsForRecord(recordMission, rawInstrument)
    const primaryInstrumentInfo = recordInstruments[0] || null
    const getInstrumentTooltipInfo = (value, isInstrumentField = false) => {
        if (value == null) {
            return null
        }
        const direct = getInstrumentInfo(recordMission, value)
        if (direct) {
            return direct
        }
        if (
            primaryInstrumentInfo &&
            (isInstrumentField ||
                (rawInstrumentName != null && String(value) === String(rawInstrumentName)))
        ) {
            return primaryInstrumentInfo
        }
        return null
    }

    const missionFilter = recordMission ? [recordMission] : null
    const getFieldTooltipInfo = (label, value) => {
        if (value == null) {
            return null
        }
        switch (label) {
            case 'Instrument':
                return getInstrumentTooltipInfo(value, true)
            case 'Mission':
                return getMissionBlurb(recordMission) || getMissionBlurb(value)
            case 'Spacecraft':
                return getSpacecraftBlurb(value) || getSpacecraftBlurb(rawSpacecraft)
            case 'Product type': {
                const matches = getProductTypeBlurbs(value, missionFilter)
                if (matches.length > 0) {
                    return matches[0]
                }
                const rawMatches = getProductTypeBlurbs(rawProductType, missionFilter)
                return rawMatches[0] || null
            }
            case 'Target': {
                const directTargets = getTargetBlurbs(value)
                if (directTargets.length > 0) {
                    return directTargets
                }
                const rawTargets = getTargetBlurbs(rawTarget)
                return rawTargets.length > 0 ? rawTargets : null
            }
            case 'Kind':
                return getKindBlurb(value) || getKindBlurb(rawKind)
            case 'Object type':
                return getObjectTypeBlurb(value) || getObjectTypeBlurb(rawObjectType)
            default:
                return null
        }
    }

    const getChipTooltipInfo = (chip) => {
        const inst = getInstrumentTooltipInfo(chip)
        if (inst) {
            return inst
        }
        const targets = getTargetBlurbs(chip)
        if (targets.length > 0) {
            return targets
        }
        const spacecraft = getSpacecraftBlurb(chip)
        if (spacecraft) {
            return spacecraft
        }
        const mission = getMissionBlurb(chip)
        if (mission) {
            return mission
        }
        const productTypeMatches = getProductTypeBlurbs(chip, missionFilter)
        if (productTypeMatches.length > 0) {
            return productTypeMatches[0]
        }
        return null
    }

    // Only confident classifications are worth a chip, best confidence first.
    const mlChips = []
    const classifications = getIn(recordData, ES_PATHS.ml_classifications, [])
    if (Array.isArray(classifications)) {
        classifications.forEach((classification) => {
            const className = classification.class
            if (
                className &&
                classification.confidence > 0.5 &&
                !mlChips.some((chip) => chip.class === className)
            )
                mlChips.push({ class: className, confidence: classification.confidence })
        })
        mlChips.sort((a, b) => b.confidence - a.confidence)
    }

    // Both fields of a paired tile render identically; only the second gets a
    // dividing rule.
    const renderTileHalf = (part, paired = false) => {
        const Icon = tileIcons[part.icon]
        const explained = isProductType(part.value)
        const blurbInfo = !explained ? getFieldTooltipInfo(part.label, part.value) : null
        return (
            <div className={`${c.tileHalf} ${paired ? c.tileHalfPaired : ''}`}>
                <div className={c.tileLabel}>
                    {Icon && <Icon />}
                    <span className={c.tileLabelText} title={part.label}>
                        {part.shortLabel}
                    </span>
                </div>
                {explained ? (
                    <Tooltip title={productTypeTitle} arrow>
                        <div
                            className={`${c.tileValue} ${c.explained}`}
                            style={{ color: productTypeColor }}
                        >
                            {part.value}
                        </div>
                    </Tooltip>
                ) : blurbInfo ? (
                    <InstrumentTooltip infos={blurbInfo} placement="top">
                        <div className={`${c.tileValue} ${c.explained}`}>{part.value}</div>
                    </InstrumentTooltip>
                ) : (
                    <div className={c.tileValue} title={part.value}>
                        {part.value}
                    </div>
                )}
            </div>
        )
    }

    // The version selector reads as an Identification field, as in the mockup.
    const showVersions = pds_standard === 'pds4' && versions.length > 0
    const versionRow = showVersions
        ? {
              label: 'Version',
              value:
                  activeVersion != null && versions[activeVersion] != null
                      ? String(versions[activeVersion].versionRaw)
                      : '',
              node: (
                  <>
                      {versions.length > 1 && (
                          <FormControl size="small" variant="standard">
                              <Select
                                  className={c.select}
                                  MenuProps={{ className: c.selectMenu }}
                                  aria-label="record version"
                                  renderValue={() =>
                                      `${versions.length} version${
                                          versions.length === 1 ? '' : 's'
                                      }`
                                  }
                                  displayEmpty
                                  onChange={(e) => {
                                      if (skipVersionChangeRef.current) {
                                          skipVersionChangeRef.current = false
                                          return
                                      }
                                      // Replace so Back still points to the originating page.
                                      const params = new URLSearchParams(window.location.search)
                                      const backToPage = params.get('back') === 'page'
                                      const currentUri = params.get('uri')
                                      const nextState = location.state
                                          ? {
                                                ...location.state,
                                                ...(location.state.recordSource === 'search'
                                                    ? {
                                                          searchHitUri:
                                                              location.state.searchHitUri ||
                                                              currentUri,
                                                      }
                                                    : {}),
                                            }
                                          : location.state
                                      navigate(
                                          `${HASH_PATHS.record}?uri=${versions[e.target.value].uri}${
                                              backToPage ? '&back=page' : ''
                                          }`,
                                          {
                                              replace:
                                                  backToPage ||
                                                  Boolean(location.state?.recordSource),
                                              state: nextState,
                                          }
                                      )
                                  }}
                                  value={activeVersion == null ? '' : activeVersion}
                              >
                                  {versions.map((v, idx) => (
                                      <MenuItem
                                          key={idx}
                                          value={idx}
                                          onClick={(e) => {
                                              if (isNewTabClick(e)) {
                                                  skipVersionChangeRef.current = true
                                                  e.preventDefault()
                                                  e.stopPropagation()
                                                  openRecordInNewTab(v.uri)
                                              }
                                          }}
                                          onAuxClick={(e) => {
                                              if (e.button === 1) {
                                                  e.preventDefault()
                                                  e.stopPropagation()
                                                  openRecordInNewTab(v.uri)
                                              }
                                          }}
                                      >
                                          {v.versionRaw}
                                      </MenuItem>
                                  ))}
                              </Select>
                          </FormControl>
                      )}
                  </>
              ),
          }
        : null

    const filter = filterString.trim().toLowerCase()
    const sections = presentation.sections
        .map((section) =>
            section.id === 'identification' && versionRow != null
                ? { ...section, rows: [...section.rows, versionRow] }
                : section
        )
        .map((section) => ({
            ...section,
            rows: section.rows.filter((row) => matches(row, filter)),
        }))
        .filter((section) => section.rows.length > 0)

    const fieldCount = sections.reduce((total, section) => total + section.rows.length, 0)
    const files = [
        ...getDownloadProducts(recordData),
        ...getSupplementalProducts(recordData),
    ].filter((file) => file.uri)

    const copy = (text, message) => {
        copyToClipboard(text)
        dispatch(setSnackBarText(message, 'success'))
    }

    const renderRow = (row, idx) => {
        const explainedProductType = row.label === 'Product type' && isProductType(row.value)
        const rowBlurb = !explainedProductType ? getFieldTooltipInfo(row.label, row.value) : null
        return (
            <div className={c.row} key={idx}>
                <div className={c.rowLabel}>{row.label}</div>
                <div className={c.rowValue}>
                    {explainedProductType ? (
                        <Tooltip title={productTypeTitle} arrow>
                            <span className={c.explained} style={{ color: productTypeColor }}>
                                {row.value}
                            </span>
                        </Tooltip>
                    ) : rowBlurb ? (
                        <InstrumentTooltip infos={rowBlurb} placement="top">
                            <span className={c.explained}>{row.value}</span>
                        </InstrumentTooltip>
                    ) : (
                        row.value
                    )}
                    {row.node}
                    <Tooltip title="Copy value" arrow>
                        <IconButton
                            className={c.rowCopy}
                            aria-label={`copy ${row.label}`}
                            size="small"
                            onClick={() => copy(row.value, 'Copied value to clipboard!')}
                        >
                            <ContentCopyIcon />
                        </IconButton>
                    </Tooltip>
                </div>
            </div>
        )
    }

    // One card per downloadable product: source plus its related assets.
    const renderFiles = () => {
        if (files.length === 0) return null
        return (
            <>
                <div className={c.heading}>Files</div>
                <div className={c.fileCards}>
                    {files.map((file) => {
                        const filename = getFilename(file.uri)
                        const FileIcon = fileIconFor(file)
                        return (
                            <div className={c.fileCard} key={file.uri}>
                                <div className={c.fileBadge}>
                                    <FileIcon />
                                </div>
                                <div className={c.fileText}>
                                    <div className={c.fileNameRow}>
                                        <span className={c.fileName} title={file.name}>
                                            {file.name}
                                        </span>
                                        {file.extension && (
                                            <span className={c.fileExt}>
                                                {file.extension.toUpperCase()}
                                            </span>
                                        )}
                                    </div>
                                    <div className={c.fileMeta} title={filename}>
                                        <span className={c.fileMetaHead}>
                                            {filename.slice(0, -TAIL_CHARS)}
                                        </span>
                                        <span className={c.fileMetaTail}>
                                            {filename.slice(-TAIL_CHARS)}
                                        </span>
                                    </div>
                                </div>
                                <div className={c.fileActions}>
                                    {file.size && <span className={c.fileSize}>{file.size}</span>}
                                    <Tooltip title={`Download ${filename}`} arrow>
                                        <IconButton
                                            className={c.fileDownload}
                                            aria-label={`download ${filename}`}
                                            size="small"
                                            onClick={() =>
                                                streamDownloadFile(
                                                    getPDSUrl(file.uri, file.release_id),
                                                    filename
                                                )
                                            }
                                        >
                                            <DownloadIcon />
                                        </IconButton>
                                    </Tooltip>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </>
        )
    }

    const renderTimeline = () => {
        if (presentation.timeline.length === 0) return null
        const dotColors = {
            blue: c.timelineDotBlue,
            green: c.timelineDotGreen,
            lightblue: c.timelineDotLightblue,
            purple: c.timelineDotPurple,
        }
        return (
            <>
                <div className={c.heading}>Timeline</div>
                <div className={c.timeline} aria-label="record timeline">
                    {presentation.timeline.map((point, idx) => (
                        <React.Fragment key={idx}>
                            {idx > 0 && (
                                <div className={c.timelineSpan}>
                                    <div
                                        className={c.timelineRule}
                                        style={{ animationDelay: `${idx * 160 - 80}ms` }}
                                    />
                                    <div className={c.timelineGap}>{point.gap}</div>
                                </div>
                            )}
                            <div
                                className={c.timelineNode}
                                style={{ animationDelay: `${idx * 160}ms` }}
                            >
                                <div
                                    className={`${c.timelineDot} ${dotColors[point.color] || ''}`}
                                />
                                <Tooltip title={point.description || ''} arrow>
                                    <div
                                        className={`${c.timelineLabel} ${
                                            point.description != null
                                                ? c.timelineLabelExplained
                                                : ''
                                        }`}
                                    >
                                        {point.label}
                                    </div>
                                </Tooltip>
                                <div className={c.timelineValue}>{point.value}</div>
                            </div>
                        </React.Fragment>
                    ))}
                </div>
            </>
        )
    }

    const renderCaptionCard = () => {
        if (captionCopy == null) return null
        return (
            <div className={c.captionCard} aria-label="record caption">
                <div className={c.cardBody}>
                    {presentation.captionTitle != null && (
                        <div className={c.captionTitle}>{presentation.captionTitle}</div>
                    )}
                    {!isNarrow && presentation.description != null && (
                        <div className={c.captionDescription} aria-label="record description">
                            {presentation.description}
                        </div>
                    )}
                    {caption != null && <div className={c.captionText}>{caption}</div>}
                    {(presentation.captionChips.length > 0 || mlChips.length > 0) && (
                        <div className={c.captionChips}>
                            {presentation.captionChips.map((chip, idx) => {
                                if (isProductType(chip)) {
                                    return (
                                        <Tooltip title={productTypeTitle} arrow key={idx}>
                                            <span
                                                className={`${c.chip} ${c.chipExplained}`}
                                                style={{ color: productTypeColor }}
                                            >
                                                {chip}
                                            </span>
                                        </Tooltip>
                                    )
                                }
                                const chipBlurb = getChipTooltipInfo(chip)
                                if (chipBlurb) {
                                    return (
                                        <InstrumentTooltip
                                            infos={chipBlurb}
                                            placement="top"
                                            key={idx}
                                        >
                                            <span className={`${c.chip} ${c.chipExplained}`}>
                                                {chip}
                                            </span>
                                        </InstrumentTooltip>
                                    )
                                }
                                return (
                                    <span className={c.chip} key={idx}>
                                        {chip}
                                    </span>
                                )
                            })}
                            {mlChips.length > 0 && (
                                <div className={c.mlChips}>
                                    {mlChips.map((chip) => (
                                        <Chip
                                            key={chip.class}
                                            className={c.mlChip}
                                            label={`ML - ${prettify(chip.class)}`}
                                            size="small"
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    {presentation.citationAuthor != null && (
                        <div className={c.captionFoot}>
                            <div className={c.captionAuthor}>
                                @{presentation.citationAuthor}
                            </div>
                        </div>
                    )}
                </div>
                {captionCopy != null && (
                    <Tooltip title="Copy caption" arrow>
                        <IconButton
                            className={c.captionCopy}
                            aria-label="copy record caption"
                            size="small"
                            onClick={() => copy(captionCopy, 'Copied caption to clipboard!')}
                        >
                            <ContentCopyIcon />
                        </IconButton>
                    </Tooltip>
                )}
            </div>
        )
    }

    // The panel keeps its shape while the record resolves, so nothing shifts
    // once the real values arrive.
    const renderSkeleton = () => (
        <>
            <div className={c.metadataScroll} aria-hidden="true">
                <Skeleton className={c.skeleton} variant="text" width="90%" />
                <div className={c.captionCard}>
                    <div className={c.captionChips}>
                        {['64px', '52px', '78px'].map((width) => (
                            <Skeleton
                                className={c.skeleton}
                                variant="rounded"
                                width={width}
                                height={18}
                                key={width}
                            />
                        ))}
                    </div>
                    <Skeleton className={c.skeleton} variant="text" width="45%" height={20} />
                    <Skeleton className={c.skeleton} variant="text" width="80%" />
                </div>
                <div className={c.heading}>At a glance</div>
                <div className={c.tiles}>
                    {Array.from({ length: 9 }).map((_, idx) => (
                        <div className={c.tile} key={idx}>
                            <Skeleton className={c.skeleton} variant="text" width="60%" />
                            <Skeleton
                                className={c.skeleton}
                                variant="text"
                                width="85%"
                                height={20}
                            />
                        </div>
                    ))}
                </div>
                <div className={`${c.heading} ${c.actionHeading}`}>General Fields</div>
                <div className={c.filter}>
                    <Skeleton className={c.skeleton} variant="text" width="100%" height={32} />
                </div>
                {Array.from({ length: 8 }).map((_, idx) => (
                    <div className={c.row} key={idx}>
                        <Skeleton className={c.skeleton} variant="text" width="30%" />
                        <Skeleton className={c.skeleton} variant="text" width="45%" />
                    </div>
                ))}
            </div>
        </>
    )

    return (
        <div className={c.metadata}>
            <PanelHeader
                recordData={recordData}
                extraActions={!isNarrow ? <LabelActions recordData={recordData} /> : null}
            />
            {isLoading ? (
                    renderSkeleton()
                ) : (
                <>
                    <div className={c.metadataScroll}>
                        {renderCaptionCard()}
                        <div className={c.heading}>At a glance</div>
                        <div className={c.tiles}>
                            {tiles.map((tile, idx) => (
                                <div className={c.tile} key={idx}>
                                    <div className={c.tileHalves}>
                                        {renderTileHalf(tile)}
                                        {tile.pair != null && renderTileHalf(tile.pair, true)}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {renderTimeline()}
                        <div className={`${c.heading} ${c.actionHeading}`}>
                            <span>General Fields</span>
                            <Tooltip title="Open the full product label" arrow>
                                <button
                                    className={c.allFields}
                                    aria-label="see all fields"
                                    onClick={() => dispatch(setRecordViewTab('product label'))}
                                >
                                    See all fields
                                </button>
                            </Tooltip>
                        </div>
                        <div className={c.fieldsCard}>
                            <div className={c.filter}>
                                <Input
                                    className={c.filterInput}
                                    value={filterString}
                                    placeholder={`Filter ${fieldCount} field${
                                        fieldCount === 1 ? '' : 's'
                                    }…`}
                                    inputProps={{ 'aria-label': 'filter record fields' }}
                                    inputRef={filterInputRef}
                                    startAdornment={
                                        <InputAdornment position="start">
                                            <SearchIcon />
                                        </InputAdornment>
                                    }
                                    endAdornment={
                                        <InputAdornment position="end">
                                            <IconButton
                                                className={c.clearFilter}
                                                aria-label="clear field filter"
                                                size="small"
                                                style={
                                                    filterString.length > 0
                                                        ? { opacity: 1 }
                                                        : { opacity: 0, visibility: 'hidden' }
                                                }
                                                onClick={() => {
                                                    setFilterString('')
                                                    filterInputRef.current?.focus()
                                                }}
                                            >
                                                <CloseIcon fontSize="inherit" />
                                            </IconButton>
                                        </InputAdornment>
                                    }
                                    onChange={(e) => setFilterString(e.target.value)}
                                />
                            </div>
                            {sections.length === 0 && (
                                <div className={c.noMatches}>No fields match “{filterString}”</div>
                            )}
                            {sections.map((section) => {
                                // Filtering expands everything so matches are never hidden.
                                const open =
                                    filter !== '' ||
                                    (collapsed[section.id] == null
                                        ? OPEN_SECTIONS.includes(section.id)
                                        : !collapsed[section.id])
                                return (
                                    <div className={c.section} key={section.id}>
                                        <button
                                            className={c.sectionHead}
                                            aria-expanded={open}
                                            onClick={() =>
                                                setCollapsed({ ...collapsed, [section.id]: open })
                                            }
                                        >
                                            <span>
                                                <ChevronRightIcon
                                                    className={`${c.sectionChevron} ${
                                                        open ? c.sectionChevronOpen : ''
                                                    }`}
                                                />
                                                {section.title}
                                            </span>
                                            <span className={c.sectionCount}>
                                                {section.rows.length}
                                            </span>
                                        </button>
                                        <Collapse in={open} unmountOnExit>
                                            {section.rows.map(renderRow)}
                                        </Collapse>
                                    </div>
                                )
                            })}
                        </div>
                        {renderFiles()}
                        <RelatedResources
                            recordData={recordData}
                            headingClassName={c.heading}
                        />
                        {presentation.citation != null && getAppConfig().enableRecordCitation && (
                            <>
                                <div className={`${c.heading} ${c.actionHeading}`}>
                                    <span>Citation</span>
                                </div>
                                <div className={c.citationCard} aria-label="record citation">
                                    <div className={c.cardBody}>
                                        <div className={c.citation}>{presentation.citation}</div>
                                        {presentation.citationAuthor != null && (
                                            <div className={c.citationFoot}>
                                                <div className={c.captionAuthor}>
                                                    @{presentation.citationAuthor}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <Tooltip title="Copy citation" arrow>
                                        <IconButton
                                            className={c.captionCopy}
                                            aria-label="copy record citation"
                                            size="small"
                                            onClick={() =>
                                                copy(
                                                    presentation.citation,
                                                    'Copied citation to clipboard!'
                                                )
                                            }
                                        >
                                            <ContentCopyIcon />
                                        </IconButton>
                                    </Tooltip>
                                </div>
                            </>
                        )}
                    </div>
                </>
            )}
        </div>
    )
}

Overview.propTypes = {
    recordData: PropTypes.object,
    versions: PropTypes.array,
    activeVersion: PropTypes.number,
    loading: PropTypes.bool,
}

export default Overview
