import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { Link } from 'react-router-dom'
import PropTypes from 'prop-types'
import clsx from 'clsx'
import Url from 'url-parse'

import ViewSlider from 'react-view-slider'

import {
    getIn,
    getPDSUrl,
    splitUri,
    getFilename,
    getBundleVolumeUri,
    abbreviateNumber,
    copyToClipboard,
} from '../../../core/utils'
import { ES_PATHS, HASH_PATHS, getDisplayName, getShortDisplayName } from '../../../core/constants'
import { scopedRegexSearchPath } from '../../../core/regexSearch'
import { getPublicUrl } from '../../../core/runtimeConfig'
import { streamDownloadFile } from '../../../core/downloaders/ZipStream.js'

import {
    addFilexColumn,
    removeFilexColumn,
    updateFilexColumn,
    queryFilexColumn,
    setFilexPreview,
    addToCart,
    setSnackBarText,
    setShowDeprecated,
    getArchiveExplorerPath,
} from '../../../core/redux/actions/actions'

import { makeStyles } from '@mui/styles'

import MenuButton from '../../../components/MenuButton/MenuButton'
import { FileTypeIcon } from '../../../components/ProductIcons/ProductIcons'
import ContextMenu, {
    useContextMenu,
    buildRecordMenuItems,
    cartIndexOf,
    cartMenuItem,
    isNewTabClick,
    openUrlInNewTab,
} from '../../../components/ContextMenu/ContextMenu'
import { getAppConfig } from '../../../core/appConfig'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import TextField from '@mui/material/TextField'
import LinearProgress from '@mui/material/LinearProgress'
import InputAdornment from '@mui/material/InputAdornment'
import Paper from '@mui/material/Paper'

import AddIcon from '@mui/icons-material/Add'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import SortIcon from '@mui/icons-material/Sort'
import FolderIcon from '@mui/icons-material/Folder'
import FolderOffIcon from '@mui/icons-material/FolderOff'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import GetAppIcon from '@mui/icons-material/GetApp'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'
import SearchIcon from '@mui/icons-material/Search'
import FilterListIcon from '@mui/icons-material/FilterList'
import TravelExploreIcon from '@mui/icons-material/TravelExplore'
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined'
import RefreshIcon from '@mui/icons-material/Refresh'

import Draggable from 'react-draggable'
import { List as VirtualizedList, AutoSizer } from 'react-virtualized'
import Highlighter from 'react-highlight-words'

import {
    EMPTY_SELECTION,
    setSelectionAnchor,
    toggleSelectionItem,
    selectSelectionRange,
    toggleSelectAllVisible,
    getColumnSelectionStats,
} from '../selection'
import {
    INITIAL_COLUMN_WIDTH,
    MIN_COLUMN_WIDTH,
    VOLUME_COLUMN_WIDTH,
    computeColumnWidth,
} from './columnWidth'
import HybridCartMenu from '../HybridCartMenu'
import {
    buildFileExplorerPreview,
    hybridCopyFields as getHybridCopyFields,
    hybridStandards,
} from '../hybrid'

const DEPRECATED_COLOR = '#834325'

const getHybridUris = (source) => {
    const available = hybridStandards(source)
    if (
        !available ||
        available.length !== 2 ||
        !source.hybridCopies.pds3.uri ||
        !source.hybridCopies.pds4.uri
    ) {
        return null
    }
    return {
        pds3: source.hybridCopies.pds3.uri,
        pds4: source.hybridCopies.pds4.uri,
    }
}

const getHybridCopyFieldsByStandard = (source) => {
    const standards = hybridStandards(source)
    return standards
        ? Object.fromEntries(
              standards.map((standard) => [
                  standard,
                  getHybridCopyFields(source.hybridCopies, standard),
              ])
          )
        : null
}

const useStyles = makeStyles((theme) => ({
    Columns: {
        height: '100%',
        display: 'inline-flex',
        transition: 'opacity 0.2s ease-in-out',
    },
    columnsMobile: {
        width: 'unset !important',
        borderRight: 'none',
    },
    introMessage: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        maxWidth: '320px',
        boxSizing: 'border-box',
        margin: theme.spacing(4),
        padding: '16px 20px',
        background: theme.palette.swatches.grey.grey0 || '#fff',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRadius: '6px',
        boxShadow: '0px 1px 3px rgba(0,0,0,0.08)',
        position: 'relative',
        '& > span': {
            position: 'absolute',
            top: '50%',
            left: '-9px',
            transform: 'translateY(-50%)',
            width: 0,
            height: 0,
            borderTop: '6px solid transparent',
            borderBottom: '6px solid transparent',
            borderRight: `6px solid ${theme.palette.swatches.grey.grey300}`,
        },
    },
    introIcon: {
        fontSize: '28px',
        color: theme.palette.accent.main,
        flexShrink: 0,
    },
    introTitle: {
        fontSize: '15px',
        fontWeight: 600,
        color: theme.palette.text.primary,
        lineHeight: '20px',
    },
    introSubtitle: {
        fontSize: '13px',
        lineHeight: '18px',
        color: theme.palette.swatches.grey.grey600,
    },
    Column: {
        display: 'flex',
        height: '100%',
        minWidth: `${MIN_COLUMN_WIDTH}px`,
        borderRight: `1px solid ${theme.palette.swatches.grey.grey200}`,
        position: 'relative',
        background: theme.palette.swatches.grey.grey100,
        boxShadow: 'inset -1px 0px 2px rgba(0,0,0,0.06)',
        transition: 'width 0.3s ease-in-out, flex-basis 0.3s ease-in-out',
    },
    mobile: {
        width: '100vw !important',
    },
    tabletColumn: {
        height: `calc(100% - ${theme.headHeights[4]}px)`,
        width: '50%',
    },
    content: {
        height: '100%',
        // minus divider width
        width: '100%',
        position: 'relative',
    },
    header: {
        'height': `${theme.headHeights[2]}px`,
        'background': theme.palette.swatches.grey.grey0,
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'boxSizing': 'border-box',
        'display': 'flex',
        'justifyContent': 'space-between',
        '& > div': {
            width: '100%',
            display: 'flex',
            justifyContent: 'space-between',
        },
        '& > div > div:first-child': {
            flex: 1,
            display: 'flex',
            maxWidth: 'calc(100% - 0px)',
        },
    },
    headerMobile: {
        '& > div > div:first-child': {
            maxWidth: 'calc(100% - 88px)',
        },
    },
    filterHeader: {},
    filterHeaderMobile: {},
    volumeHeader: {
        '& > div': {
            display: 'flex',
        },
    },
    directoryHeader: {},
    backButton: {
        lineHeight: '32px',
        borderRadius: 0,
        marginRight: '-12px',
    },
    searchButton: {
        lineHeight: '32px',
        borderRadius: 0,
        marginRight: '-12px',
    },
    searchButtonActive: {
        borderTop: `2px solid Transparent`,
        borderBottom: `2px solid ${theme.palette.accent.main}`,
    },
    dropdown: {
        'margin': '4px',
        'background': theme.palette.swatches.grey.grey600,
        'padding': '0px 0px 0px 11px',
        'borderRadius': '3px',
        'color': theme.palette.swatches.grey.grey0,
        '&::before': {
            borderBottom: 'unset',
        },
        '& > svg': {
            color: theme.palette.swatches.grey.grey0,
        },
    },
    dropdownMobile: {
        float: 'right',
    },
    headerTools: {
        display: 'flex',
    },
    buttonSort: {
        width: `${theme.headHeights[2]}px`,
        height: `${theme.headHeights[2]}px`,
    },
    buttonMore: {
        width: `${theme.headHeights[2]}px`,
        height: `${theme.headHeights[2]}px`,
    },
    iconSort: {
        transform: 'rotateY(180deg)',
    },
    body: {
        height: `calc(100% - ${theme.headHeights[2] + theme.headHeights[4]}px)`,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        boxSizing: 'border-box',
        overflowY: 'auto',
        transition: 'height 0.2s ease-in-out',
    },
    bodyVolume: {
        overflow: 'hidden',
    },
    bodyWithFilterOpen: {
        height: `calc(100% - ${theme.headHeights[2] + theme.headHeights[4] + 37}px)`,
    },
    bodyMobile: {
        height: `calc(100% - ${
            theme.headHeights[2] + theme.headHeights[4] + theme.headHeights[4]
        }px)`,
    },
    list: {
        listStyleType: 'none',
        margin: 0,
        padding: `2px 0px`,
    },
    listVirtualized: {
        listStyleType: 'none',
        margin: 0,
        padding: 0,
        height: '100%',
    },
    listItem: {
        'display': 'flex',
        'boxSizing': 'border-box',
        'height': '29px',
        'lineHeight': '28px',
        'padding': `0px 12px 0px 4px`,
        'marginLeft': theme.spacing(1),
        'borderRadius': '4px 0px 0px 4px',
        'cursor': 'pointer',
        //'transition': 'background 0.1s ease-in',
        'overflow': 'hidden',
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey150}`,
        '&:hover': {
            'background': theme.palette.swatches.grey.grey150,
            '& .listItemButtons': {
                pointerEvents: 'inherit',
                opacity: 1,
            },
            '& .rowCopyChip': {
                opacity: 0,
            },
        },
        // Separate rule: a selector list with :has() is dropped whole where :has() is unsupported.
        '&:has(.listItemButtons :focus-visible)': {
            'background': theme.palette.swatches.grey.grey150,
            '& .listItemButtons': {
                pointerEvents: 'inherit',
                opacity: 1,
            },
            '& .rowCopyChip': {
                opacity: 0,
            },
        },
    },
    listItemLessPadding: {
        paddingRight: '0px',
    },
    listItemFilter: {
        justifyContent: 'space-between',
        padding: `0px ${theme.spacing(2)} 0px 0px`,
    },
    liType: {
        fontSize: '24px',
        padding: '2px',
        flexShrink: 0,
    },
    liName: {
        margin: `0px ${theme.spacing(1.5)}`,
        lineHeight: '30px',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
    },
    directoryItemText: {
        flex: 1,
        minWidth: 0,
    },
    rowButton: {
        '&:focus-visible': {
            outline: `2px solid ${theme.palette.accent.main}`,
            outlineOffset: '-2px',
        },
        // The shared accent ring would vanish on the active row's accent background.
        '&[aria-current="true"]:focus-visible': {
            outlineColor: theme.palette.swatches.grey.grey0,
        },
    },
    rowEnd: {
        display: 'grid',
        flexShrink: 0,
        alignItems: 'center',
    },
    rowEndChip: {
        gridArea: '1 / 1',
        justifySelf: 'end',
        marginRight: 8,
    },
    rowEndButtons: {
        gridArea: '1 / 1',
        justifySelf: 'end',
    },
    rowCopyChip: {
        transition: 'opacity 0.2s ease-out',
        pointerEvents: 'none',
    },
    volumeRowContent: {
        minWidth: 0,
    },
    volumeRowName: {
        flex: 1,
        minWidth: 0,
    },
    liNameMobile: {
        lineHeight: `${theme.headHeights[3]}px`,
    },
    liTypeDeprecated: {
        width: '22px',
        padding: '2px 2px 2px 5px',
    },
    deprecatedColor: {
        color: DEPRECATED_COLOR,
    },
    listItemActive: {
        background: `${theme.palette.accent.main} !important`,
        color: theme.palette.text.secondary,
    },
    listItemSelected: {
        'background': theme.palette.swatches.blue.blue50,
        '&:hover': {
            background: theme.palette.swatches.blue.blue100,
        },
    },
    rowCheckbox: {
        'padding': '2px',
        'marginRight': '2px',
        'alignSelf': 'center',
        'flexShrink': 0,
        'color': theme.palette.swatches.grey.grey400,
        '&.Mui-checked': {
            color: theme.palette.accent.main,
        },
        '& .MuiSvgIcon-root': {
            fontSize: '16px',
        },
    },
    rowCheckboxActive: {
        'color': `${theme.palette.swatches.grey.grey0} !important`,
        '&.Mui-checked': {
            color: `${theme.palette.swatches.grey.grey0} !important`,
        },
    },
    headerCheckbox: {
        'padding': '2px',
        'marginLeft': '4px',
        'alignSelf': 'center',
        'flexShrink': 0,
        'color': theme.palette.swatches.grey.grey500,
        '&.Mui-checked, &.MuiCheckbox-indeterminate': {
            color: theme.palette.accent.main,
        },
        '& .MuiSvgIcon-root': {
            fontSize: '16px',
        },
    },
    directoryHeaderLeft: {
        display: 'flex',
        alignItems: 'center',
        minWidth: 0,
        flex: 1,
        paddingLeft: '4px',
    },
    footerSelected: {
        color: theme.palette.accent.main,
        fontWeight: 600,
    },
    listItemMobile: {
        height: `${theme.headHeights[3]}px`,
        lineHeight: `${theme.headHeights[3]}px`,
        fontSize: '16px',
    },
    footer: {
        padding: `0px ${theme.spacing(1.5)}`,
        height: `${theme.headHeights[4]}px`,
        lineHeight: `${theme.headHeights[4]}px`,
        color: theme.palette.swatches.grey.grey500,
        fontSize: '13px',
        display: 'flex',
        justifyContent: 'space-between',
    },
    footerPath: {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        width: 'calc(100% - 70px)',
    },
    divider: {
        'width': '20px',
        'height': '40px',
        'position': 'absolute',
        'right': 0,
        'lineHeight': '40px',
        'cursor': 'col-resize',
        'boxSizing': 'border-box',
        'textAlign': 'center',
        'paddingTop': '4px',
        'color': theme.palette.swatches.grey.grey300,
        'transform': 'unset !important',
        'transition': 'color 0.2s ease-out',
        '&:hover': {
            color: theme.palette.swatches.grey.grey500,
        },
    },
    flex: {
        display: 'flex',
    },
    flex2: {
        display: 'flex',
        justifyContent: 'space-between',
        maxWidth: '100%',
        width: '100%',
    },
    flexBetween: {
        flex: 1,
        display: 'flex',
        justifyContent: 'space-between',
        minWidth: 0,
    },
    liflex: {
        display: 'flex',
        flex: 1,
        overflow: 'hidden',
    },
    docCount: {
        marginLeft: '8px',
    },
    iconSvg: {
        width: '24px',
        height: '24px',
        paddingLeft: '2px',
    },
    volumeTitle: {
        padding: '8px 10px 6px 12px',
        fontSize: '15px',
        fontWeight: 700,
        fontFamily: 'inherit',
        textTransform: 'capitalize',
    },
    volumeTitleMobile: {
        fontSize: '16px',
        padding: '7px 2px 7px 12px',
        fontFamily: 'inherit',
    },
    directoryTitle: {
        padding: '12px 10px 9px 12px',
        color: theme.palette.swatches.grey.grey700,
        fontSize: '12px',
        overflow: 'hidden',
        boxSizing: 'border-box',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
    },
    directoryTitleMobile: {
        fontSize: '16px',
        padding: '7px 2px 7px 12px',
        fontFamily: 'inherit',
    },
    noContent: {
        textAlign: 'center',
        color: theme.palette.swatches.grey.grey500,
        padding: '4px 0px',
    },
    loading: {
        'position': 'absolute',
        'width': '100%',
        '& .MuiLinearProgress-barColorPrimary': {
            background: theme.palette.swatches.blue.blue500,
        },
    },
    loadError: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 9,
        padding: 12,
        textAlign: 'center',
    },
    loadErrorMessage: {
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        padding: `${theme.spacing(3)} ${theme.spacing(2)}`,
        background: theme.palette.swatches.red.red500,
        color: theme.palette.text.primary,
        fontSize: 13,
        lineHeight: 1.45,
        textAlign: 'center',
        width: '100%',
    },
    loadErrorAlert: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
    },
    loadErrorIcon: {
        fontSize: 32,
    },
    loadErrorTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        lineHeight: 1.3,
    },
    loadErrorRetry: {
        border: '1px solid rgba(0,0,0,0.5)',
        color: theme.palette.text.primary,
        marginTop: 6,
        background: 'rgba(255,255,255,0.25)',
        '&:hover': {
            borderColor: 'rgba(0,0,0,0.5)',
            background: 'rgba(255,255,255,0.4)',
        },
    },
    viewSlider: {},
    viewSliderViewport: {
        '& > div': {
            'overflow': 'hidden !important',
            'background': 'white',
            '& > div': {
                height: '100%',
            },
        },
    },
    sliderPosition: {
        'display': 'flex',
        'width': '100%',
        'height': `${theme.headHeights[4]}px`,
        'position': 'absolute',
        'bottom': '0px',
        'left': '0px',
        'boxSizing': 'border-box',
        'padding': '0px 4px',
        'borderTop': `1px solid ${theme.palette.swatches.grey.grey200}`,
        '& > div': {
            transition: 'all 0.2s ease-in-out',
        },
        '& > div > div': {
            height: '4px',
            borderRadius: '4px',
            transition: 'all 0.2s ease-in-out',
        },
    },
    sliderPositionTablet: {
        width: 'calc(100% - 553px)',
        marginLeft: `${theme.headHeights[1] + 1}px`,
    },
    positionInactive: {
        '& > div': {
            background: theme.palette.swatches.grey.grey200,
        },
    },
    positionActive: {
        '& > div': {
            background: theme.palette.accent.main,
        },
    },
    finalColumn: {
        //background: `linear-gradient(to right, ${theme.palette.swatches.grey.grey100}, transparent)`,
        //boxShadow: 'none',
        //borderRight: 'none',
    },
    finalColumnHead: {
        //background: `linear-gradient(to right, ${theme.palette.swatches.grey.grey0}, transparent)`,
    },
    detailsButton: {
        'marginRight': '-9px',
        'marginTop': '-1px',
        '& > button': {
            padding: '7px 12px',
        },
    },
    listItemButtons: {
        lineHeight: '25px',
        right: '0px',
        flexShrink: 0,
        background: theme.palette.swatches.grey.grey150,
        transition: 'opacity 0.2s ease-out',
        opacity: 0,
        pointerEvents: 'none',
    },
    listItemButtonsActive: {
        'background': theme.palette.accent.main,
        '& button': {
            color: theme.palette.swatches.grey.grey0,
        },
        // The shared accent ring would vanish on the accent background.
        '& .MuiButtonBase-root.Mui-focusVisible': {
            outlineColor: theme.palette.swatches.grey.grey0,
        },
    },
    button: {
        padding: '4px 4px 3px 4px',
    },
    filterSearch: {
        height: '0px',
        overflow: 'hidden',
        transition: 'height 0.2s ease-in-out',
    },
    filterSearchOpen: {
        height: '37px',
    },
    filterSearchInput: {
        'width': '100%',
        'height': '37px',
        '& input': {
            padding: '10px 12px',
        },
        '& .MuiFilledInput-underline:after': {
            borderBottom: `2px solid ${theme.palette.accent.main}`,
        },
        '& .MuiInputAdornment-root': {
            marginTop: '0px !important',
            marginRight: '-3px',
        },
    },
    highlight: {
        fontWeight: 'bold',
    },
    subHeader: {
        'boxSizing': 'border-box',
        'padding': '8px 12px 4px 12px',
        'borderBottom': 'none',
        'background': theme.palette.swatches.grey.grey50,
        'margin': '0px',
        'cursor': 'default',
        '&:hover': {
            background: theme.palette.swatches.grey.grey50,
        },
    },
    subHeaderText: {
        color: theme.palette.swatches.grey.grey600,
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        fontSize: '11px',
    },
    pdsVersionText: {
        fontSize: '0.7em',
        fontWeight: 400,
        color: theme.palette.swatches.grey.grey500,
        marginLeft: theme.spacing(0.5),
        opacity: 0.8,
    },
    copyStandardChip: {
        alignSelf: 'center',
        borderRadius: 3,
        flexShrink: 0,
        fontSize: 9.5,
        fontWeight: 700,
        height: 'fit-content',
        letterSpacing: '.5px',
        lineHeight: '14px',
        marginLeft: 8,
        padding: '1px 5px',
    },
    copyStandardChipPds3: {
        background: '#e7e7e7',
        color: '#444',
    },
    copyStandardChipPds4: {
        background: '#dfe9fb',
        color: '#1c4fa8',
    },
    hybridChip: {
        background: '#fbf6e6',
        color: '#8B6508',
    },
    copyStandardChipActive: {
        background: 'rgba(255,255,255,.22)',
        color: '#fff',
    },
}))

const buildColumnItemUrl = (columns, columnId, params, item) => {
    const base = getPublicUrl()
    if (params.type === 'directory') {
        const hybridAncestor = (columns || [])
            .slice(0, columnId)
            .some((column) => column.type === 'volume' && column.active?.type === 'hybrid')
        const path = getArchiveExplorerPath(item.uri, hybridAncestor ? 'hybrid' : undefined)
        return path ? `${base}${path}` : null
    }
    const urlParams = []
    ;(columns || []).slice(0, columnId).forEach((col) => {
        if (col.active != null && col.type === 'filter' && col.value) {
            urlParams.push({ key: col.value.split('.').pop(), value: col.active.key })
        }
    })
    if (params.type === 'filter' && params.value) {
        urlParams.push({ key: params.value.split('.').pop(), value: item.key })
    } else if (params.type === 'volume') {
        urlParams.push({ key: 'bundle', value: item.key })
        urlParams.push({
            key: 'pds',
            value: item.type === 'hybrid' ? 'hybrid' : item.type === 'volume' ? '3' : '4',
        })
    }
    const qs = urlParams.map((p) => `${p.key}=${encodeURI(p.value)}`).join('&')
    return `${base}${HASH_PATHS.fileExplorer}${qs ? `?${qs}` : ''}`
}

// Column a keyboard-opened row is loading on mobile, so its first row can take focus.
const keyboardOpened = { column: null }
const setKeyboardOpenedColumn = (column) => {
    keyboardOpened.column = column
}

const Column = (props) => {
    const {
        params,
        columnId,
        numCols,
        prevColumn,
        prevNames,
        isMobile,
        mobileBack,
        mobileForward,
        isTablet,
        forceBackArrow,
        sort,
        setSort,
        setShowMobilePreview,
        pds_standard,
        selection = EMPTY_SELECTION,
        setSelection,
    } = props
    const mainPath = getIn(prevColumn, 'active.parent_uri', ':/').split(':/')[1]

    const c = useStyles()

    const dispatch = useDispatch()

    const showDeprecated = useSelector((state) => {
        return state.getIn(['showDeprecated'], false)
    })

    const colRef = useRef(null)
    const firstItemRef = useRef(null)

    const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu()
    const [hybridCartMenu, setHybridCartMenu] = useState(null)

    const openHybridCartMenu = (event, menu) => {
        setHybridCartMenu({ anchorEl: event.currentTarget, ...menu })
    }

    const closeHybridCartMenu = () => setHybridCartMenu(null)

    const selectHybridCopy = (standard) => {
        if (!hybridCartMenu) {
            return
        }
        const uri = hybridCartMenu.hybridUris?.[standard]
        if (!uri) {
            return
        }
        const { hybridCopyFields, ...item } = hybridCartMenu.item
        const copyFields = hybridCopyFields?.[standard]
        const related = hybridCartMenu.item.related
            ? {
                  ...hybridCartMenu.item.related,
                  src: { ...(hybridCartMenu.item.related.src || {}), uri },
              }
            : { src: { uri } }
        dispatch(
            addToCart(hybridCartMenu.itemType, {
                ...item,
                ...(copyFields || {}),
                uri,
                related,
            })
        )
        dispatch(setSnackBarText(`Added to Cart as ${standard.toUpperCase()} copy!`, 'success'))
    }

    const copyAction = (label, text, what) => ({
        label,
        icon: 'copy',
        onClick: () => {
            copyToClipboard(text).then((ok) =>
                dispatch(
                    ok
                        ? setSnackBarText(`Copied ${what} to clipboard!`, 'success')
                        : setSnackBarText(`Could not copy ${what} to clipboard`, 'error')
                )
            )
        },
    })
    const cart = useSelector((state) => state.get('cart').toJS() || [])
    const cartAction = (type, item) => cartMenuItem(dispatch, type, item, cartIndexOf(cart, item.uri))
    const hybridCartActions = (type, item) => {
        const { hybridCopyFields, ...cartItem } = item
        return ['pds4', 'pds3'].map((standard) => {
            const uri = item.hybridUris[standard]
            const copyFields = hybridCopyFields?.[standard]
            const related = item.related
                ? { ...item.related, src: { ...(item.related.src || {}), uri } }
                : { src: { uri } }
            const selectedItem = { ...cartItem, ...(copyFields || {}), uri, related }
            const action = cartAction(type, selectedItem)
            if (!action.danger) {
                action.onClick = () => {
                    dispatch(addToCart(type, selectedItem))
                    dispatch(
                        setSnackBarText(
                            `Added to Cart as ${standard.toUpperCase()} copy!`,
                            'success'
                        )
                    )
                }
            }
            return {
                ...action,
                label: action.danger
                    ? `Remove ${standard.toUpperCase()} copy from Cart`
                    : `Add ${standard.toUpperCase()} copy to cart`,
            }
        })
    }

    // Row data is set by each <li>'s onContextMenu: { kind, name, s?, uri? }
    const buildRowMenu = (row) => {
        if (row == null) return { title: null, items: [] }
        switch (row.kind) {
            case 'file': {
                const s = row.s
                const releaseId = getIn(s, ES_PATHS.archive.release_id)
                const items = buildRecordMenuItems({
                    filename: row.name,
                    sourceUri: s.uri,
                    labelUri: getIn(s, ES_PATHS.related.concat(['label', 'uri'])),
                    browseUri: getIn(s, ES_PATHS.related.concat(['browse', 'uri'])),
                    releaseId,
                    dispatch,
                    openInNewTab: false,
                    archiveExplorerPds: hybridStandards(s) ? 'hybrid' : undefined,
                })
                if (getAppConfig().enableCart) {
                    if (items.length > 0) items.push('-')
                    const item = {
                        uri: getIn(s, ES_PATHS.source),
                        related: getIn(s, ES_PATHS.related),
                        release_id: releaseId,
                        size: getIn(s, ES_PATHS.archive.size),
                        hybridUris: getHybridUris(s),
                        ...(getHybridUris(s)
                            ? { hybridCopyFields: getHybridCopyFieldsByStandard(s) }
                            : {}),
                    }
                    items.push(
                        ...(item.hybridUris
                            ? hybridCartActions('file', item)
                            : [cartAction('file', item)])
                    )
                }
                return { title: row.name, items }
            }
            case 'directory': {
                const s = row.s
                const item = {
                    uri: getIn(s, ES_PATHS.source),
                    related: getIn(s, ES_PATHS.related),
                    release_id: getIn(s, ES_PATHS.archive.release_id),
                    size: getIn(s, ES_PATHS.archive.size),
                    hybridUris: getHybridUris(s),
                }
                return {
                    title: row.name,
                    items: !getAppConfig().enableCart
                        ? [copyAction('Copy name', row.name, 'name')]
                        : [
                              copyAction('Copy name', row.name, 'name'),
                              '-',
                              ...(item.hybridUris
                                  ? hybridCartActions('directory', item)
                                  : [cartAction('directory', item)]),
                          ],
                }
            }
            case 'volume': {
                const item = {
                    uri: row.uri,
                    related: { src: { uri: row.uri } },
                    size: 0,
                    hybridUris: row.hybridUris,
                }
                return {
                    title: row.name,
                    items: !getAppConfig().enableCart
                        ? [copyAction('Copy name', row.name, 'name')]
                        : [
                              copyAction('Copy name', row.name, 'name'),
                              '-',
                              ...(item.hybridUris
                                  ? hybridCartActions('directory', item)
                                  : [cartAction('directory', item)]),
                          ],
                }
            }
            case 'filter':
            default:
                return {
                    title: row.name,
                    items: [copyAction('Copy name', row.name, 'name')],
                }
        }
    }
    const rowMenu = buildRowMenu(contextMenu && contextMenu.data)

    // Get columns and lastFilexFilterDoc from Redux for building bundle/volume URIs
    const columns = useSelector((state) => {
        const cols = state.get('columns')
        return typeof cols.toJS === 'function' ? [] : cols
    })
    const lastFilexFilterDoc = useSelector((state) => {
        return state.get('lastFilexFilterDoc')
    })

    let content = null

    switch (params.type) {
        case 'filter':
            content = getIn(params, 'results.buckets')
            break
        case 'volume':
            content = getIn(params, 'results.buckets')
            break
        case 'directory':
            content = getIn(params, 'results')
            break
        default:
            break
    }

    // This reclicks a product to repopulate it's preview.
    // Used in deep link
    useEffect(() => {
        if (scrollLoading) {
            return
        }
        if (params.active?._needsData === true && content) {
            for (let i = 0; i < content.length; i++) {
                const r = content[i]
                if (getIn(r, '_source.archive.name') === params.active?.key) {
                    const source = r._source
                    if (hybridStandards(source)) {
                        const archive = source.archive || {}
                        const hybridUris = getHybridUris(source)
                        const selectionType =
                            getIn(source, ES_PATHS.archive.fs_type) === 'directory'
                                ? 'directory'
                                : 'file'
                        const selectionItem = {
                            uri: getIn(source, ES_PATHS.source) || archive.uri,
                            type: selectionType,
                            related: getIn(source, ES_PATHS.related),
                            release_id: getIn(source, ES_PATHS.archive.release_id),
                            size: getIn(source, ES_PATHS.archive.size),
                            ...(hybridUris ? { hybridUris } : {}),
                            ...(hybridUris && selectionType === 'file'
                                ? { hybridCopyFields: getHybridCopyFieldsByStandard(source) }
                                : {}),
                        }
                        dispatch(
                            setFilexPreview(
                                buildFileExplorerPreview(
                                    source,
                                    selectionItem,
                                    params.active?.key
                                )
                            )
                        )
                    } else {
                        dispatch(
                            setFilexPreview({
                                ...r._source.archive,
                                ...r._source.pds4_label,
                                key: params.active?.key,
                            })
                        )
                    }
                    break
                }
            }
        }
    }, [params])

    const [fontsLoaded, setFontsLoaded] = useState(
        () =>
            typeof document === 'undefined' ||
            !document.fonts ||
            document.fonts.status === 'loaded'
    )

    useEffect(() => {
        if (fontsLoaded || typeof document === 'undefined' || !document.fonts) {
            return
        }
        let cancelled = false
        document.fonts.ready.then(() => {
            if (!cancelled) {
                setFontsLoaded(true)
            }
        })
        return () => {
            cancelled = true
        }
    }, [fontsLoaded])

    const prevNamesKey = prevNames
        ? prevNames.map((n) => `${n.title ?? ''}/${n.name ?? ''}`).join('|')
        : ''
    const contentLength = Array.isArray(content) ? content.length : 0

    const columnWidth = useMemo(() => {
        const defaultWidth =
            params.type === 'volume' ? VOLUME_COLUMN_WIDTH : INITIAL_COLUMN_WIDTH
        if (content == null) {
            return defaultWidth
        }
        return computeColumnWidth({
            type: params.type,
            content,
            prevNames,
            prevActiveKey: prevColumn?.active?.key,
            displayName: params.display_name,
            pdsStandard: pds_standard,
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps -- contentLength and prevNamesKey track in-place array updates; fontsLoaded triggers re-measure after webfonts load.
    }, [
        content,
        contentLength,
        params.type,
        params.display_name,
        prevNamesKey,
        prevColumn?.active?.key,
        pds_standard,
        fontsLoaded,
    ])

    useEffect(() => {
        if (scrollLoading) {
            setScrollLoading(false)
            return
        }
        if (colRef && colRef.current && content != null) {
            // And if there's only one item, click it
            if (!isMobile && content.length === 1 && firstItemRef && firstItemRef.current) {
                firstItemRef.current.click()
            }
            if (isMobile && keyboardOpened.column === columnId && content.length > 0) {
                setKeyboardOpenedColumn(null)
                const focused = document.activeElement
                if (focused === document.body || focused.hasAttribute('data-filex-row')) {
                    // The virtualized volume list renders its rows a frame later.
                    requestAnimationFrame(() => {
                        const rows = colRef.current?.querySelectorAll('[data-filex-row]') ?? []
                        const row = Array.from(rows).find((el) => el.ariaCurrent) || rows[0]
                        row?.focus({ preventScroll: true })
                    })
                }
            }
        }
    }, [content, prevNames ? prevNames.length : null])

    const [touchStart, setTouchStart] = useState(null)
    const [touchEnd, setTouchEnd] = useState(null)
    const [scrollLoading, setScrollLoading] = useState(false)
    const loadFailed = params.error === true
    useEffect(() => {
        if (loadFailed) {
            setScrollLoading(false)
        }
    }, [loadFailed])
    const [filterSearchOpen, setFilterSearchOpen] = useState(false)
    const [filterSearchValue, setFilterSearchValue] = useState('')
    const filterSearchInputRef = useRef(null)
    const filterSearchId = `filex-column-filter-${columnId}`

    // Keyboard access for a row's name: Enter/Space opens it like a click, arrows move between rows and columns.
    const handleRowKeyDown = (e) => {
        if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) {
            return
        }
        const rowsOf = (column) => Array.from(column.querySelectorAll('[data-filex-row]'))
        const column = e.currentTarget.closest('[data-filex-column]')
        let next = null
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            // On mobile the opened column replaces this one, so focus follows into it.
            setKeyboardOpenedColumn(isMobile ? columnId + 1 : null)
            e.currentTarget.click()
            return
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const rows = rowsOf(column)
            next = rows[rows.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1)]
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            const columnEls = Array.from(document.querySelectorAll('[data-filex-column]'))
            const sibling = columnEls[columnEls.indexOf(column) + (e.key === 'ArrowRight' ? 1 : -1)]
            if (sibling) {
                next =
                    sibling.querySelector('[data-filex-row][aria-current="true"]') ||
                    rowsOf(sibling)[0]
            }
        } else {
            return
        }
        e.preventDefault()
        if (next) {
            next.focus()
        }
    }
    const rowButtonProps = (isActive) => ({
        'role': 'button',
        'tabIndex': 0,
        'data-filex-row': '',
        'aria-current': isActive ? 'true' : undefined,
        'onKeyDown': handleRowKeyDown,
    })

    const handleTouchStart = (e) => {
        setTouchStart(e.targetTouches[0].clientX)
    }
    const handleTouchMove = (e) => {
        // Not all touches move
        setTouchEnd(e.targetTouches[0].clientX)
    }
    const handleTouchEnd = () => {
        if (isMobile && touchEnd != null) {
            if (touchStart - touchEnd > 100) {
                // left swipe
                mobileForward()
            }

            if (touchStart - touchEnd < -100)
                // right swipe
                mobileBack()
        }
        setTouchEnd(null)
    }
    const handleScroll = (e) => {
        const distanceFromBottom =
            e.currentTarget.scrollHeight -
            (e.currentTarget.scrollTop + e.currentTarget.getBoundingClientRect().height - 1)
        if (
            !scrollLoading &&
            distanceFromBottom < 10 &&
            params &&
            params.results &&
            params.total > params.results.length
        ) {
            setScrollLoading(true)
            dispatch(queryFilexColumn(columnId, null, null))
        }
    }

    const isFinalColumn = !isMobile && columnId === numCols - 1

    const total =
        (params.type === 'filter' || params.type === 'volume') && content != null
            ? content.length
            : params.total || 0

    const isVolumeColumn = params.type === 'volume'
    const isSelectableColumn = isVolumeColumn || params.type === 'directory'

    const buildBundleVolumeUri = (bundleKey, itemType, pdsStandard) =>
        getBundleVolumeUri(columns, columnId, bundleKey, itemType, pdsStandard)

    let volumeFlatRows = null
    let visibleSelectionItems = []
    let visibleDirectoryEntries = null

    if (params.type === 'volume' && content != null) {
        const hybrids = content.filter((item) => item.type === 'hybrid')
        const bundles = content.filter((item) => item.type === 'bundle')
        const volumes = content.filter((item) => item.type === 'volume' || !item.type)
        const hasHybrid = hybrids.length > 0
        const hasNonHybrid = bundles.length > 0 || volumes.length > 0
        const hasBoth = bundles.length > 0 && volumes.length > 0
        volumeFlatRows = []
        if (hasHybrid) {
            if (hasNonHybrid) {
                volumeFlatRows.push({ _header: 'Hybrid (PDS3 + PDS4)' })
            }
            hybrids.forEach((item) => {
                const hybridUris = {
                    pds3: buildBundleVolumeUri(item.key, 'hybrid', 'pds3'),
                    pds4: buildBundleVolumeUri(item.key, 'hybrid', 'pds4'),
                }
                const selectionItem = {
                    uri: hybridUris.pds4,
                    hybridUris,
                    type: 'directory',
                    name: getFilename(item.key),
                    related: { src: { uri: hybridUris.pds4 } },
                    size: 0,
                }
                const selectableIdx = visibleSelectionItems.length
                visibleSelectionItems.push(selectionItem)
                volumeFlatRows.push({
                    ...item,
                    hybridUris,
                    _typePrefix: 'hybrid',
                    _selectionItem: selectionItem,
                    _selectableIdx: selectableIdx,
                })
            })
        }
        if (bundles.length > 0) {
            if (hasHybrid || hasBoth) {
                volumeFlatRows.push({ _header: 'Bundles (PDS4)' })
            }
            bundles.forEach((item) => {
                const uri = buildBundleVolumeUri(item.key, item.type || 'volume')
                const selectionItem = {
                    uri,
                    type: 'directory',
                    name: getFilename(item.key),
                    related: { src: { uri } },
                    size: 0,
                }
                const selectableIdx = visibleSelectionItems.length
                visibleSelectionItems.push(selectionItem)
                volumeFlatRows.push({
                    ...item,
                    _typePrefix: 'bundle',
                    _selectionItem: selectionItem,
                    _selectableIdx: selectableIdx,
                })
            })
        }
        if (volumes.length > 0) {
            if (hasHybrid || hasBoth) {
                volumeFlatRows.push({ _header: 'Volumes (PDS3)' })
            }
            volumes.forEach((item) => {
                const uri = buildBundleVolumeUri(item.key, item.type || 'volume')
                const selectionItem = {
                    uri,
                    type: 'directory',
                    name: getFilename(item.key),
                    related: { src: { uri } },
                    size: 0,
                }
                const selectableIdx = visibleSelectionItems.length
                visibleSelectionItems.push(selectionItem)
                volumeFlatRows.push({
                    ...item,
                    _typePrefix: 'volume',
                    _selectionItem: selectionItem,
                    _selectableIdx: selectableIdx,
                })
            })
        }
    } else if (params.type === 'directory' && content != null) {
        visibleDirectoryEntries = []
        content.forEach((r, idx) => {
            const s = r._source || {}
            const result = s.archive || {}
            const pds4_label = s.pds4_label || {}
            if (
                result.name &&
                filterSearchValue &&
                filterSearchValue.length > 0 &&
                result.name.toLowerCase().indexOf(filterSearchValue) == -1
            ) {
                return
            }
            const fsType = getIn(s, ES_PATHS.archive.fs_type) === 'directory' ? 'directory' : 'file'
            const uri = getIn(s, ES_PATHS.source) || result.uri
            const hybridUris = getHybridUris(s)
            const hybridCopyFields =
                hybridUris && fsType === 'file' ? getHybridCopyFieldsByStandard(s) : null
            const selectionItem = {
                uri,
                type: fsType,
                name: result.name || getFilename(uri),
                related: getIn(s, ES_PATHS.related),
                release_id: getIn(s, ES_PATHS.archive.release_id),
                size: getIn(s, ES_PATHS.archive.size),
                ...(hybridUris ? { hybridUris } : {}),
                ...(hybridCopyFields ? { hybridCopyFields } : {}),
            }
            const selectableIdx = visibleSelectionItems.length
            visibleSelectionItems.push(selectionItem)
            visibleDirectoryEntries.push({
                r,
                idx,
                s,
                result,
                pds4_label,
                hybridUris,
                isDeprecated: (result.uri || result.name || '')
                    .toLowerCase()
                    .includes('deprecated'),
                isActive: params.active && params.active.key === result.name,
                selectionItem,
                selectableIdx,
            })
        })
    }

    const selectionStats = isSelectableColumn
        ? getColumnSelectionStats(selection, columnId, visibleSelectionItems)
        : {
              selectedCount: 0,
              visibleSelectedCount: 0,
              allVisibleSelected: false,
              someVisibleSelected: false,
          }

    const isItemSelected = (uri) =>
        Boolean(uri && selection.columnId === columnId && selection.items[uri])

    const handleCheckboxClick = (e, selectionItem, selectableIdx) => {
        e.stopPropagation()
        if (!setSelection) return
        if (e.shiftKey) {
            e.preventDefault()
            window.getSelection?.()?.removeAllRanges?.()
            setSelection((prev) =>
                selectSelectionRange(prev, columnId, visibleSelectionItems, selectableIdx)
            )
            return
        }
        setSelection((prev) => toggleSelectionItem(prev, columnId, selectionItem))
    }

    const handleHeaderSelectAll = (e) => {
        e.stopPropagation()
        if (!setSelection) return
        setSelection((prev) => toggleSelectAllVisible(prev, columnId, visibleSelectionItems))
    }

    const selectAllTooltip = selectionStats.allVisibleSelected
        ? 'Deselect all in column'
        : params.type === 'directory' && total > visibleSelectionItems.length && !filterSearchValue
        ? `Select loaded items (${visibleSelectionItems.length} of ${total})`
        : 'Select all in column'

    let currentParentUri =
        params?.results?.[0]?._source?.archive?.parent_uri ??
        (getIn(params, 'type') === 'directory' ? getIn(prevColumn, 'active.uri') : undefined)
    if (currentParentUri == null && params?.results?.sampleEntry?._source?.archive?.parent_uri)
        currentParentUri = splitUri(
            params.results.sampleEntry._source.archive.parent_uri,
            'spacecraft/'
        )
    const regexSearchLink = (
        <Tooltip title="URI Regex Search Here" arrow>
            <IconButton
                aria-label="URI Regex Search Here"
                component={Link}
                to={scopedRegexSearchPath(currentParentUri)}
                size="large"
            >
                <SearchIcon fontSize="small" />
            </IconButton>
        </Tooltip>
    )

    return (
        <div
            className={clsx(
                c.Column,
                {
                    'fade-in': !isTablet,
                    'width-in-240': true,
                    [c.finalColumn]: isFinalColumn,
                },
                { [c.mobile]: isMobile, [c.tabletColumn]: isTablet }
            )}
            style={{ width: columnWidth }}
            ref={colRef}
            data-filex-column=""
            onTouchStart={(e) => handleTouchStart(e)}
            onTouchMove={(e) => handleTouchMove(e)}
            onTouchEnd={() => handleTouchEnd()}
        >
            <div className={c.content}>
                <div
                    className={clsx(c.header, c[params.type + 'Header'], {
                        [c.headerMobile]: isMobile,
                        [c[params.type + 'HeaderMobile']]: isMobile,
                        [c.finalColumnHead]: isFinalColumn,
                    })}
                >
                    <div className={c.flexBetween}>
                        <div className={c.flexBetween}>
                            {(isMobile || forceBackArrow) && columnId > 0 && (
                                <IconButton
                                    className={c.backButton}
                                    aria-label="back"
                                    onClick={() => {
                                        mobileBack()
                                    }}
                                    size="large"
                                >
                                    <ArrowBackIcon fontSize="small" />
                                </IconButton>
                            )}
                            <>
                                {params.type === 'filter' &&
                                params.fields &&
                                params.fields.length > 0 ? (
                                    /*
                                    <Select
                                        className={clsx(c.dropdown, {
                                            [c.dropdownMobile]: isMobile,
                                        })}
                                        value={params.value}
                                        onChange={(e) => {
                                            dispatch(
                                                updateFilexColumn(columnId, {
                                                    value: e.target.value,
                                                })
                                            )
                                        }}
                                        displayEmpty
                                        inputProps={{ 'aria-label': 'Without label' }}
                                    >
                                        {params.fields.map((field, idx) => (
                                            <MenuItem value={field.value} key={idx}>
                                                {field.display_name || field.value}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                    */
                                    <Typography
                                        className={clsx(c.volumeTitle, {
                                            [c.volumeTitleMobile]: isMobile,
                                        })}
                                        variant="h6"
                                    >
                                        {params.display_name}
                                    </Typography>
                                ) : null}
                                {params.type === 'volume' ? (
                                    <div className={c.flex2}>
                                        <div className={c.flex}>
                                            {visibleSelectionItems.length > 0 && (
                                                <Tooltip title={selectAllTooltip} arrow>
                                                    <Checkbox
                                                        className={c.headerCheckbox}
                                                        size="small"
                                                        checked={selectionStats.allVisibleSelected}
                                                        indeterminate={
                                                            selectionStats.someVisibleSelected
                                                        }
                                                        onClick={handleHeaderSelectAll}
                                                        inputProps={{
                                                            'aria-label':
                                                                'select all in volume column',
                                                        }}
                                                    />
                                                </Tooltip>
                                            )}
                                            <Typography
                                                className={clsx(c.volumeTitle, {
                                                    [c.volumeTitleMobile]: isMobile,
                                                })}
                                                variant="h6"
                                            >
                                                {(() => {
                                                    if (!content || content.length === 0) {
                                                        return pds_standard === 'pds3'
                                                            ? 'Volumes'
                                                            : 'Bundles'
                                                    }

                                                    const hasHybrids = content.some(
                                                        (item) => item.type === 'hybrid'
                                                    )
                                                    if (
                                                        hasHybrids &&
                                                        content.every((item) => item.type === 'hybrid')
                                                    ) {
                                                        return (
                                                            <>
                                                                Volumes{' '}
                                                                <span className={c.pdsVersionText}>
                                                                    (PDS3 + PDS4)
                                                                </span>
                                                            </>
                                                        )
                                                    }
                                                    if (hasHybrids) {
                                                        return 'Bundles / Volumes'
                                                    }

                                                    const hasBundles = content.some(
                                                        (item) => item.type === 'bundle'
                                                    )
                                                    const hasVolumes = content.some(
                                                        (item) =>
                                                            item.type === 'volume' || !item.type
                                                    )

                                                    if (hasBundles && hasVolumes) {
                                                        return 'Bundles / Volumes'
                                                    } else if (hasBundles) {
                                                        return (
                                                            <>
                                                                Bundles
                                                                <span className={c.pdsVersionText}>
                                                                    (PDS4)
                                                                </span>
                                                            </>
                                                        )
                                                    } else {
                                                        return (
                                                            <>
                                                                Volumes
                                                                <span className={c.pdsVersionText}>
                                                                    (PDS3)
                                                                </span>
                                                            </>
                                                        )
                                                    }
                                                })()}
                                            </Typography>
                                        </div>
                                        <div className={c.flex}>
                                            <MenuButton
                                                key={1}
                                                options={['Show Deprecated']}
                                                checkboxIndices={[0]}
                                                active={showDeprecated ? 'Show Deprecated' : null}
                                                buttonComponent={
                                                    <MoreVertIcon fontSize="inherit" />
                                                }
                                                title={'Options'}
                                                onChange={(option, idx) => {
                                                    if (option === 'Show Deprecated') {
                                                        // Toggle show deprecated
                                                        dispatch(setShowDeprecated(!showDeprecated))
                                                        // Clear results and re-query to apply filter
                                                        dispatch(
                                                            updateFilexColumn(columnId, {
                                                                results: null,
                                                            })
                                                        )
                                                        dispatch(queryFilexColumn(columnId, null, null))
                                                    }
                                                }}
                                            />
                                            {regexSearchLink}
                                        </div>
                                    </div>
                                ) : null}
                                {params.type === 'directory' && prevColumn?.active?.key != null ? (
                                    <div className={c.flex2}>
                                        <div className={c.directoryHeaderLeft}>
                                            {visibleSelectionItems.length > 0 && (
                                                <Tooltip title={selectAllTooltip} arrow>
                                                    <Checkbox
                                                        className={c.headerCheckbox}
                                                        size="small"
                                                        checked={selectionStats.allVisibleSelected}
                                                        indeterminate={
                                                            selectionStats.someVisibleSelected
                                                        }
                                                        onClick={handleHeaderSelectAll}
                                                        inputProps={{
                                                            'aria-label':
                                                                'select all in directory column',
                                                        }}
                                                    />
                                                </Tooltip>
                                            )}
                                            <Typography
                                                className={clsx(c.directoryTitle, {
                                                    [c.directoryTitleMobile]: isMobile,
                                                })}
                                                variant="h6"
                                            >
                                                {prevNames
                                                    ? prevNames.map((n) => n.title).join('/')
                                                    : prevColumn.active.key}
                                            </Typography>
                                        </div>
                                        <div className={c.flex} style={{ flexShrink: 0 }}>
                                            <Tooltip title="Filter List" arrow>
                                                <IconButton
                                                    //className={}
                                                    aria-label="filter"
                                                    aria-expanded={filterSearchOpen}
                                                    aria-controls={filterSearchId}
                                                    onClick={() => {
                                                        setFilterSearchOpen(!filterSearchOpen)
                                                        if (!filterSearchOpen) {
                                                            setTimeout(() =>
                                                                filterSearchInputRef.current?.focus()
                                                            )
                                                        }
                                                    }}
                                                    size="large"
                                                >
                                                    <FilterListIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>

                                            {regexSearchLink}
                                        </div>
                                    </div>
                                ) : null}
                            </>
                        </div>
                        <div className={c.flex}>
                            {setShowMobilePreview && prevColumn && (
                                <IconButton
                                    key={0}
                                    aria-label="details"
                                    onClick={() => {
                                        setShowMobilePreview(true, prevColumn.active)
                                    }}
                                    size="large"
                                >
                                    <InfoOutlinedIcon fontSize="small" />
                                </IconButton>
                            )}
                            {setSort && (
                                <MenuButton
                                    key={1}
                                    options={['Folders', 'Files', 'A-Z', 'Z-A']}
                                    active={sort}
                                    buttonComponent={<SortIcon fontSize="inherit" />}
                                    title={'Sort'}
                                    onChange={(option) => {
                                        setSort(option)
                                    }}
                                />
                            )}
                        </div>
                    </div>
                </div>
                {params.type === 'directory' && prevColumn?.active?.key != null ? (
                    <div
                        id={filterSearchId}
                        className={clsx(c.filterSearch, { [c.filterSearchOpen]: filterSearchOpen })}
                        inert={filterSearchOpen ? undefined : ''}
                    >
                        <TextField
                            className={c.filterSearchInput}
                            placeholder="Filter"
                            inputRef={filterSearchInputRef}
                            inputProps={{ 'aria-label': 'Filter this column' }}
                            value={filterSearchValue}
                            variant="filled"
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <FilterListIcon fontSize="small" />
                                    </InputAdornment>
                                ),
                            }}
                            onChange={(e) => {
                                setFilterSearchValue(e.target.value.toLowerCase())
                            }}
                        />
                    </div>
                ) : null}
                {!loadFailed && (content == null || scrollLoading) ? (
                    <div className={c.loading}>
                        <LinearProgress />
                    </div>
                ) : null}
                {loadFailed ? (
                    <div className={c.loadError}>
                        <Paper className={c.loadErrorMessage} elevation={2}>
                            <div className={c.loadErrorAlert} role="alert">
                                <ErrorOutlineOutlinedIcon className={c.loadErrorIcon} />
                                <strong className={c.loadErrorTitle}>
                                    Could not load {content == null ? 'this list' : 'more items'}
                                </strong>
                                <div>Atlas could not complete the request.</div>
                            </div>
                            <Button
                                className={c.loadErrorRetry}
                                variant="outlined"
                                color="inherit"
                                size="small"
                                startIcon={<RefreshIcon />}
                                onClick={() => dispatch(queryFilexColumn(columnId, null, null))}
                            >
                                Retry
                            </Button>
                        </Paper>
                    </div>
                ) : null}
                <div
                    className={clsx(c.body, {
                        [c.bodyMobile]: isMobile,
                        [c.bodyWithFilterOpen]: filterSearchOpen,
                        [c.bodyVolume]: isVolumeColumn,
                    })}
                    onScroll={handleScroll}
                >
                    {content != null ? (
                        <ul className={clsx(
                            isVolumeColumn ? c.listVirtualized : c.list,
                            { 'fade-in': !prevNames }
                        )}>
                            {content.length == 0 ? (
                                <div className={c.noContent}>
                                    <Typography>This directory is empty.</Typography>
                                </div>
                            ) : null}
                            {content.length > 0 &&
                            filterSearchValue &&
                            visibleDirectoryEntries?.length === 0 ? (
                                <div className={c.noContent} role="status">
                                    <Typography>No items match the filter.</Typography>
                                </div>
                            ) : null}
                            {params.type === 'filter'
                                ? content
                                      .slice() // optional: makes a shallow copy to avoid mutating original array
                                      .sort((a, b) => {
                                          const nameA = getShortDisplayName(a.key)
                                          const nameB = getShortDisplayName(b.key)
                                          return nameA.localeCompare(nameB)
                                      })
                                      .map((result, idx) => (
                                          <li
                                              key={idx}
                                              className={clsx(c.listItem, c.listItemFilter, {
                                                  [c.listItemActive]:
                                                      params.active &&
                                                      params.active.key === result.key,
                                                  [c.listItemMobile]: isMobile,
                                              })}
                                              onClick={(e) => {
                                                  if (isNewTabClick(e)) {
                                                      e.preventDefault()
                                                      openUrlInNewTab(
                                                          buildColumnItemUrl(
                                                              columns,
                                                              columnId,
                                                              params,
                                                              result
                                                          )
                                                      )
                                                      return
                                                  }
                                                  dispatch(
                                                      updateFilexColumn(columnId, {
                                                          active: { ...result, fs_type: 'filter' },
                                                      })
                                                  )
                                              }}
                                              onAuxClick={(e) => {
                                                  if (e.button === 1) {
                                                      e.preventDefault()
                                                      openUrlInNewTab(
                                                          buildColumnItemUrl(
                                                              columns,
                                                              columnId,
                                                              params,
                                                              result
                                                          )
                                                      )
                                                  }
                                              }}
                                              onContextMenu={(e) =>
                                                  openContextMenu(e, {
                                                      kind: 'filter',
                                                      name: getDisplayName(result.key),
                                                  })
                                              }
                                          >
                                              <div className={c.liflex}>
                                                  <div className={c.liType}>
                                                      <svg
                                                          className={c.iconSvg}
                                                          viewBox="0 0 24 24"
                                                      >
                                                          <path
                                                              fill="currentColor"
                                                              d="M15,19.88C15.04,20.18 14.94,20.5 14.71,20.71C14.32,21.1 13.69,21.1 13.3,20.71L9.29,16.7C9.06,16.47 8.96,16.16 9,15.87V10.75L4.21,4.62C3.87,4.19 3.95,3.56 4.38,3.22C4.57,3.08 4.78,3 5,3V3H19V3C19.22,3 19.43,3.08 19.62,3.22C20.05,3.56 20.13,4.19 19.79,4.62L15,10.75V19.88M7.04,5L11,10.06V15.58L13,17.58V10.05L16.96,5H7.04Z"
                                                          />
                                                      </svg>
                                                  </div>
                                                  <div
                                                      className={clsx(c.liName, c.rowButton, {
                                                          [c.liNameMobile]: isMobile,
                                                      })}
                                                      title={getDisplayName(result.key)}
                                                      {...rowButtonProps(
                                                          params.active &&
                                                              params.active.key === result.key
                                                      )}
                                                  >
                                                      {getShortDisplayName(result.key)}
                                                  </div>
                                              </div>
                                              <div className={c.flex}>
                                                  <div className={c.docCount}>
                                                      {abbreviateNumber(result.doc_count)}
                                                  </div>
                                              </div>
                                          </li>
                                      ))
                                : params.type === 'volume'
                                ? (() => {
                                      const flatRows = volumeFlatRows || []
                                      const ITEM_HEIGHT = 29
                                      const HEADER_HEIGHT = 32
                                      const getRowHeight = ({ index }) =>
                                          flatRows[index]._header ? HEADER_HEIGHT : ITEM_HEIGHT

                                      const rowRenderer = ({ index, key, style }) => {
                                          const row = flatRows[index]
                                          if (row._header) {
                                              return (
                                                  <li
                                                      key={key}
                                                      className={c.subHeader}
                                                      style={style}
                                                  >
                                                      <Typography
                                                          variant="caption"
                                                          className={c.subHeaderText}
                                                      >
                                                          {row._header}
                                                      </Typography>
                                                  </li>
                                              )
                                          }

                                          const result = row
                                          const selectionItem = row._selectionItem
                                          const selectableIdx = row._selectableIdx
                                          const isSelected = isItemSelected(selectionItem.uri)
                                          const uniqueKey = `${result.type || 'volume'}-${
                                              result.key
                                          }`
                                          const isDeprecated = result.key
                                              .toLowerCase()
                                              .includes('deprecated')
                                          const isActive =
                                              params.active &&
                                              (params.active.uniqueKey === uniqueKey ||
                                                  (result.type === 'hybrid' &&
                                                      params.active.key === result.key) ||
                                                  (!params.active.uniqueKey &&
                                                      params.active.key === result.key))
                                          const rowStyle = {
                                              ...style,
                                              marginLeft: 0,
                                              paddingLeft: 4,
                                              width: style.width,
                                          }
                                          return (
                                              <li
                                                  key={key}
                                                  style={rowStyle}
                                                  className={clsx(
                                                      c.listItem,
                                                      c.listItemFilter,
                                                      {
                                                          [c.listItemActive]: isActive,
                                                          [c.listItemSelected]:
                                                              isSelected && !isActive,
                                                          [c.listItemMobile]: isMobile,
                                                      }
                                                  )}
                                                  onClick={(e) => {
                                                      if (isNewTabClick(e)) {
                                                          e.preventDefault()
                                                          openUrlInNewTab(
                                                              buildColumnItemUrl(
                                                                  columns,
                                                                  columnId,
                                                                  params,
                                                                  result
                                                              )
                                                          )
                                                          return
                                                      }
                                                      if (e.shiftKey && setSelection) {
                                                          e.preventDefault()
                                                          window.getSelection?.()?.removeAllRanges?.()
                                                          setSelection((prev) =>
                                                              selectSelectionRange(
                                                                  prev,
                                                                  columnId,
                                                                  visibleSelectionItems,
                                                                  selectableIdx
                                                              )
                                                          )
                                                          return
                                                      }
                                                      if (
                                                          setSelection &&
                                                          e.nativeEvent?.isTrusted !== false
                                                      ) {
                                                          setSelection((prev) =>
                                                              setSelectionAnchor(
                                                                  prev,
                                                                  columnId,
                                                                  selectionItem.uri
                                                              )
                                                          )
                                                      }
                                                      const {
                                                          _selectionItem: _ignoredSelectionItem,
                                                          _selectableIdx: _ignoredSelectableIdx,
                                                          _typePrefix: _ignoredTypePrefix,
                                                          ...cleanResult
                                                      } = result
                                                      dispatch(
                                                          updateFilexColumn(columnId, {
                                                              active: {
                                                                  ...cleanResult,
                                                                  fs_type: 'volume',
                                                                  uniqueKey: uniqueKey,
                                                                  key: result.key,
                                                              },
                                                          })
                                                      )
                                                  }}
                                                  onAuxClick={(e) => {
                                                      if (e.button === 1) {
                                                          e.preventDefault()
                                                          openUrlInNewTab(
                                                              buildColumnItemUrl(
                                                                  columns,
                                                                  columnId,
                                                                  params,
                                                                  result
                                                              )
                                                          )
                                                      }
                                                  }}
                                                  onContextMenu={(e) =>
                                                      openContextMenu(e, {
                                                          kind: 'volume',
                                                          name: result.key,
                                                          uri: selectionItem.uri,
                                                          hybridUris: selectionItem.hybridUris,
                                                      })
                                                  }
                                              >
                                                  <div className={c.flexBetween}>
                                                      <div
                                                          className={clsx(
                                                              c.liflex,
                                                              c.volumeRowContent
                                                          )}
                                                      >
                                                          <Checkbox
                                                              className={clsx(c.rowCheckbox, {
                                                                  [c.rowCheckboxActive]: isActive,
                                                              })}
                                                              size="small"
                                                              checked={isSelected}
                                                              onClick={(e) =>
                                                                  handleCheckboxClick(
                                                                      e,
                                                                      selectionItem,
                                                                      selectableIdx
                                                                  )
                                                              }
                                                              onAuxClick={(e) => e.stopPropagation()}
                                                              inputProps={{
                                                                  'aria-label': `select ${getFilename(
                                                                      result.key
                                                                  )}`,
                                                              }}
                                                          />
                                                          <div
                                                              className={clsx(c.liType, {
                                                                  [c.liTypeDeprecated]:
                                                                      isDeprecated,
                                                                  [c.deprecatedColor]:
                                                                      isDeprecated && !isActive,
                                                              })}
                                                          >
                                                              {isDeprecated ? (
                                                                  <FolderOffIcon size="small" />
                                                              ) : (
                                                                  <svg
                                                                      className={c.iconSvg}
                                                                      viewBox="0 0 24 24"
                                                                  >
                                                                      <path
                                                                          fill="currentColor"
                                                                          d="M2,10.96C1.5,10.68 1.35,10.07 1.63,9.59L3.13,7C3.24,6.8 3.41,6.66 3.6,6.58L11.43,2.18C11.59,2.06 11.79,2 12,2C12.21,2 12.41,2.06 12.57,2.18L20.47,6.62C20.66,6.72 20.82,6.88 20.91,7.08L22.36,9.6C22.64,10.08 22.47,10.69 22,10.96L21,11.54V16.5C21,16.88 20.79,17.21 20.47,17.38L12.57,21.82C12.41,21.94 12.21,22 12,22C11.79,22 11.59,21.94 11.43,21.82L3.53,17.38C3.21,17.21 3,16.88 3,16.5V10.96C2.7,11.13 2.32,11.14 2,10.96M12,4.15V4.15L12,10.85V10.85L17.96,7.5L12,4.15M5,15.91L11,19.29V12.58L5,9.21V15.91M19,15.91V12.69L14,15.59C13.67,15.77 13.3,15.76 13,15.6V19.29L19,15.91M13.85,13.36L20.13,9.73L19.55,8.72L13.27,12.35L13.85,13.36Z"
                                                                      />
                                                                  </svg>
                                                              )}
                                                          </div>
                                                          <div
                                                              className={clsx(
                                                                  c.liName,
                                                                  c.volumeRowName,
                                                                  c.rowButton,
                                                                  {
                                                                      [c.liNameMobile]: isMobile,
                                                                      [c.deprecatedColor]:
                                                                          isDeprecated && !isActive,
                                                                  }
                                                              )}
                                                              title={result.key}
                                                              {...rowButtonProps(isActive)}
                                                          >
                                                              {getFilename(result.key)}
                                                          </div>
                                                      </div>
                                                      <div className={c.rowEnd}>
                                                          {result.type === 'hybrid' && (
                                                              <span
                                                                  className={clsx(
                                                                      c.copyStandardChip,
                                                                      c.hybridChip,
                                                                      c.rowEndChip,
                                                                      c.rowCopyChip,
                                                                      'rowCopyChip',
                                                                      {
                                                                          [c.copyStandardChipActive]:
                                                                              isActive,
                                                                      }
                                                                  )}
                                                              >
                                                                  HYBRID
                                                              </span>
                                                          )}
                                                          <div
                                                              className={clsx(
                                                                  c.listItemButtons,
                                                                  c.rowEndButtons,
                                                                  'listItemButtons',
                                                                  {
                                                                      [c.listItemButtonsActive]:
                                                                          params.active &&
                                                                          (params.active
                                                                              .uniqueKey ===
                                                                              uniqueKey ||
                                                                              (result.type ===
                                                                                  'hybrid' &&
                                                                                  params.active
                                                                                      .key ===
                                                                                      result.key)),
                                                                  }
                                                              )}
                                                              onAuxClick={(e) =>
                                                                  e.stopPropagation()
                                                              }
                                                          >
                                                              <Tooltip title="Add to Cart" arrow>
                                                                  <IconButton
                                                                      className={clsx(c.button, {
                                                                          [c.buttonMobile]:
                                                                              isMobile,
                                                                      })}
                                                                      aria-label="add to cart"
                                                                      onClick={(e) => {
                                                                          e.stopPropagation()
                                                                          const bundleVolumeUri =
                                                                              buildBundleVolumeUri(
                                                                                  result.key,
                                                                                  result.type ||
                                                                                      'volume'
                                                                              )
                                                                          if (result.hybridUris) {
                                                                              openHybridCartMenu(e, {
                                                                                  name: result.key,
                                                                                  itemType: 'directory',
                                                                                  item: {
                                                                                      uri: bundleVolumeUri,
                                                                                      related: {
                                                                                          src: {
                                                                                              uri: bundleVolumeUri,
                                                                                          },
                                                                                      },
                                                                                      size: 0,
                                                                                  },
                                                                                  hybridUris:
                                                                                      result.hybridUris,
                                                                              })
                                                                              return
                                                                          }
                                                                          dispatch(
                                                                              addToCart(
                                                                                  'directory',
                                                                                  {
                                                                                      uri: bundleVolumeUri,
                                                                                      related: {
                                                                                          src: {
                                                                                              uri: bundleVolumeUri,
                                                                                          },
                                                                                      },
                                                                                      size: 0,
                                                                                  }
                                                                              )
                                                                          )

                                                                          dispatch(
                                                                              setSnackBarText(
                                                                                  'Added to Cart!',
                                                                                  'success'
                                                                              )
                                                                          )
                                                                      }}
                                                                      size="large"
                                                                  >
                                                                      <AddShoppingCartIcon size="small" />
                                                                  </IconButton>
                                                              </Tooltip>
                                                          </div>
                                                      </div>
                                                  </div>
                                              </li>
                                          )
                                      }

                                      return (
                                          <AutoSizer>
                                              {({ width, height }) => (
                                                  <VirtualizedList
                                                      width={width}
                                                      height={height}
                                                      rowCount={flatRows.length}
                                                      rowHeight={getRowHeight}
                                                      rowRenderer={rowRenderer}
                                                      overscanRowCount={10}
                                                      selectionState={selection}
                                                      style={{
                                                          outline: 'none',
                                                          overflowX: 'hidden',
                                                      }}
                                                  />
                                              )}
                                          </AutoSizer>
                                      )
                                  })()
                                : (visibleDirectoryEntries || []).map((entry) => {
                                      const {
                                          r,
                                          idx,
                                          s,
                                          result,
                                          isDeprecated,
                                          isActive,
                                          selectionItem,
                                          selectableIdx,
                                      } = entry
                                      const copyStandards = hybridStandards(s)
                                      const isSelected = isItemSelected(selectionItem.uri)

                                      return (
                                          <li
                                              key={idx}
                                              ref={idx === 0 ? firstItemRef : null}
                                              className={clsx(c.listItem, c.listItemLessPadding, {
                                                  [c.listItemActive]: isActive,
                                                  [c.listItemSelected]: isSelected && !isActive,
                                                  [c.listItemMobile]: isMobile,
                                              })}
                                              onClick={(e) => {
                                                  if (isNewTabClick(e)) {
                                                      e.preventDefault()
                                                      openUrlInNewTab(
                                                          buildColumnItemUrl(
                                                              columns,
                                                              columnId,
                                                              params,
                                                              { ...result, uri: selectionItem.uri }
                                                          )
                                                      )
                                                      return
                                                  }
                                                  if (e.shiftKey && setSelection) {
                                                      e.preventDefault()
                                                      window.getSelection?.()?.removeAllRanges?.()
                                                      setSelection((prev) =>
                                                          selectSelectionRange(
                                                              prev,
                                                              columnId,
                                                              visibleSelectionItems,
                                                              selectableIdx
                                                          )
                                                      )
                                                      return
                                                  }
                                                  if (setSelection && e.nativeEvent?.isTrusted !== false) {
                                                      setSelection((prev) =>
                                                          setSelectionAnchor(
                                                              prev,
                                                              columnId,
                                                              selectionItem.uri
                                                          )
                                                      )
                                                  }
                                                  dispatch(
                                                      updateFilexColumn(columnId, {
                                                          active: {
                                                              ...buildFileExplorerPreview(
                                                                  s,
                                                                  selectionItem,
                                                                  result.name
                                                              ),
                                                          },
                                                      })
                                                  )
                                              }}
                                              onAuxClick={(e) => {
                                                  if (e.button === 1) {
                                                      e.preventDefault()
                                                      openUrlInNewTab(
                                                          buildColumnItemUrl(
                                                              columns,
                                                              columnId,
                                                              params,
                                                              { ...result, uri: selectionItem.uri }
                                                          )
                                                      )
                                                  }
                                              }}
                                              onContextMenu={(e) =>
                                                  openContextMenu(e, {
                                                      kind:
                                                          getIn(s, ES_PATHS.archive.fs_type) ===
                                                          'file'
                                                              ? 'file'
                                                              : 'directory',
                                                      name: result.name || getFilename(s.uri),
                                                      s,
                                                  })
                                              }
                                          >
                                              <Checkbox
                                                  className={clsx(c.rowCheckbox, {
                                                      [c.rowCheckboxActive]: isActive,
                                                  })}
                                                  size="small"
                                                  checked={isSelected}
                                                  onClick={(e) =>
                                                      handleCheckboxClick(
                                                          e,
                                                          selectionItem,
                                                          selectableIdx
                                                      )
                                                  }
                                                  onAuxClick={(e) => e.stopPropagation()}
                                                  inputProps={{
                                                      'aria-label': `select ${
                                                          result.name || getFilename(s.uri)
                                                      }`,
                                                  }}
                                              />
                                              <div
                                                  className={clsx(c.liType, {
                                                      [c.liTypeDeprecated]: isDeprecated,
                                                      [c.deprecatedColor]:
                                                          isDeprecated && !isActive,
                                                  })}
                                              >
                                                  {getIn(r._source, ES_PATHS.archive.fs_type) ===
                                                  'file' ? (
                                                      <>
                                                          <FileTypeIcon
                                                              filename={result.uri}
                                                              tinted={!isActive && !isDeprecated}
                                                              size="small"
                                                          />
                                                      </>
                                                  ) : isDeprecated ? (
                                                      <FolderOffIcon size="small" />
                                                  ) : (
                                                      <FolderIcon size="small" />
                                                  )}
                                              </div>
                                              <div className={c.flexBetween}>
                                                  <div
                                                      className={clsx(
                                                          c.liName,
                                                          c.directoryItemText,
                                                          c.rowButton,
                                                          {
                                                              [c.liNameMobile]: isMobile,
                                                              [c.deprecatedColor]:
                                                                  isDeprecated && !isActive,
                                                          }
                                                      )}
                                                      title={result.name}
                                                      {...rowButtonProps(isActive)}
                                                  >
                                                      <Highlighter
                                                          highlightClassName={c.highlight}
                                                          searchWords={[filterSearchValue]}
                                                          autoEscape={true}
                                                          textToHighlight={String(
                                                              prevNames
                                                                  ? prevNames
                                                                        .map((n) => n.name)
                                                                        .join('/')
                                                                  : result.name
                                                          )}
                                                      />
                                                  </div>
                                                  <div className={c.rowEnd}>
                                                      {copyStandards?.length === 1 && (
                                                          <span
                                                              className={clsx(
                                                                  c.copyStandardChip,
                                                                  copyStandards[0] === 'pds4'
                                                                      ? c.copyStandardChipPds4
                                                                      : c.copyStandardChipPds3,
                                                                  c.rowEndChip,
                                                                  c.rowCopyChip,
                                                                  'rowCopyChip',
                                                                  {
                                                                      [c.copyStandardChipActive]:
                                                                          isActive,
                                                                  }
                                                              )}
                                                          >
                                                              {copyStandards[0].toUpperCase()}
                                                          </span>
                                                      )}
                                                      <div
                                                          className={clsx(
                                                              c.listItemButtons,
                                                              c.rowEndButtons,
                                                              'listItemButtons',
                                                              {
                                                                  [c.listItemButtonsActive]:
                                                                      params.active &&
                                                                      params.active.key ===
                                                                          result.name,
                                                              }
                                                          )}
                                                          onAuxClick={(e) =>
                                                              e.stopPropagation()
                                                          }
                                                      >
                                                          {getIn(s, ES_PATHS.archive.fs_type) ===
                                                          'file' ? (
                                                              <Tooltip title="Download" arrow>
                                                                  <IconButton
                                                                      className={clsx(c.button, {
                                                                          [c.buttonMobile]: isMobile,
                                                                      })}
                                                                      aria-label="quick download"
                                                                      onClick={(e) => {
                                                                          e.stopPropagation()
                                                                          if (s.uri != null) {
                                                                              streamDownloadFile(
                                                                                  getPDSUrl(
                                                                                      s.uri,
                                                                                      getIn(
                                                                                          s,
                                                                                          ES_PATHS
                                                                                              .archive
                                                                                              .release_id
                                                                                      )
                                                                                  ),
                                                                                  getFilename(s.uri)
                                                                              )
                                                                          }
                                                                      }}
                                                                      size="large"
                                                                  >
                                                                      <GetAppIcon size="small" />
                                                                  </IconButton>
                                                              </Tooltip>
                                                          ) : null}
                                                          <Tooltip title="Add to Cart" arrow>
                                                              <IconButton
                                                                  className={clsx(c.button, {
                                                                      [c.buttonMobile]: isMobile,
                                                                  })}
                                                                  aria-label="add to cart"
                                                                  onClick={(e) => {
                                                                      e.stopPropagation()
                                                                      const item = {
                                                                          uri: getIn(
                                                                              s,
                                                                              ES_PATHS.source
                                                                          ),
                                                                          related: getIn(
                                                                              s,
                                                                              ES_PATHS.related
                                                                          ),
                                                                          release_id: getIn(
                                                                              s,
                                                                              ES_PATHS.archive
                                                                                  .release_id
                                                                          ),
                                                                          size: getIn(
                                                                              s,
                                                                              ES_PATHS.archive.size
                                                                          ),
                                                                          ...(selectionItem.hybridCopyFields
                                                                              ? {
                                                                                    hybridCopyFields:
                                                                                        selectionItem.hybridCopyFields,
                                                                                }
                                                                              : {}),
                                                                      }
                                                                      if (selectionItem.hybridUris) {
                                                                          openHybridCartMenu(e, {
                                                                              name:
                                                                                  result.name ||
                                                                                  getFilename(
                                                                                      item.uri
                                                                                  ),
                                                                              itemType:
                                                                                  selectionItem.type,
                                                                              item,
                                                                              hybridUris:
                                                                                  selectionItem.hybridUris,
                                                                          })
                                                                          return
                                                                      }
                                                                      dispatch(
                                                                          addToCart(
                                                                              selectionItem.type,
                                                                              item
                                                                          )
                                                                      )

                                                                      dispatch(
                                                                          setSnackBarText(
                                                                              'Added to Cart!',
                                                                              'success'
                                                                          )
                                                                      )
                                                                  }}
                                                                  size="large"
                                                              >
                                                                  <AddShoppingCartIcon size="small" />
                                                              </IconButton>
                                                          </Tooltip>
                                                      </div>
                                                  </div>
                                              </div>
                                          </li>
                                      )
                                  })}
                        </ul>
                    ) : null}
                    <ContextMenu
                        contextMenu={contextMenu}
                        onClose={closeContextMenu}
                        title={rowMenu.title}
                        items={rowMenu.items}
                    />
                    {hybridCartMenu && (
                        <HybridCartMenu
                            anchorEl={hybridCartMenu.anchorEl}
                            open={Boolean(hybridCartMenu.anchorEl)}
                            onClose={closeHybridCartMenu}
                            name={hybridCartMenu.name}
                            hybridUris={hybridCartMenu.hybridUris}
                            itemType={hybridCartMenu.itemType}
                            onSelect={selectHybridCopy}
                        />
                    )}
                </div>
                <div className={c.footer}>
                    <div>
                        {selectionStats.selectedCount > 0 ? (
                            <span className={c.footerSelected}>
                                {selectionStats.selectedCount} selected
                            </span>
                        ) : isMobile ? (
                            mainPath
                        ) : null}
                    </div>
                    <div>
                        {content != null ? (
                            <React.Fragment>
                                {total} item
                                {total === 1 ? '' : 's'}
                            </React.Fragment>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    )
}

Column.propTypes = {
    params: PropTypes.shape({
        active: PropTypes.shape({
            _needsData: PropTypes.bool,
            key: PropTypes.string,
            uniqueKey: PropTypes.string,
        }),
        display_name: PropTypes.string,
        error: PropTypes.bool,
        type: PropTypes.string,
    }),
}

let slideTimeout

const Columns = (props) => {
    const {
        isMobile,
        sort,
        slideToRight,
        forceNColumns,
        setSort,
        setShowMobilePreview,
        selection,
        setSelection,
    } = props

    const c = useStyles()

    const dispatch = useDispatch()

    const columnsRef = useRef()

    const columns = useSelector((state) => {
        const cols = state.get('columns')
        return typeof cols.toJS === 'function' ? [] : cols
    })
    const lastFilexFilterDoc = useSelector((state) => {
        return state.get('lastFilexFilterDoc')
    })

    const [mobileActiveColumnIndex, setMobileActiveColumnIndex] = useState(0)

    // Make sure we always have at least one column
    useEffect(() => {
        const url = new Url(window.location, true)
        if (columns.length === 0) {
            let mission = null
            let spacecraft = null
            if (url.query.uri != null) {
                mission = getIn(url.query, [ES_PATHS.archive.mission.join('.')])
                spacecraft = getIn(url.query, [ES_PATHS.archive.spacecraft.join('.')])
            }

            // type, sort, fields, value, active, isLast, cb
            dispatch(
                addFilexColumn(
                    'filter',
                    'az',
                    [
                        { display_name: 'Missions', value: ES_PATHS.archive.mission.join('.') },
                        {
                            display_name: 'Spacecraft',
                            value: ES_PATHS.archive.spacecraft.join('.'),
                        },
                    ],
                    spacecraft != null
                        ? ES_PATHS.archive.spacecraft.join('.')
                        : ES_PATHS.archive.mission.join('.'),
                    spacecraft != null
                        ? { key: spacecraft }
                        : mission != null
                        ? { key: mission }
                        : null
                )
            )
            // Set the value if one came from the url
            const nextActive =
                spacecraft != null
                    ? { active: { key: spacecraft } }
                    : mission != null
                    ? { active: { key: mission } }
                    : null
            if (nextActive) dispatch(updateFilexColumn(0, nextActive, false, true))
        }
        if ((isMobile || forceNColumns > 0) && columns.length - 1 > mobileActiveColumnIndex) {
            // Find the first column without an active element
            for (let i = 0; i < columns.length; i++) {
                if (columns[i].active == null) {
                    if (mobileActiveColumnIndex < i) setMobileActiveColumnIndex(i)
                    break
                }
            }
        }
    }, [columns])

    // Slide to column on new column load
    useEffect(() => {
        if (!isMobile && columns[columns.length - 1]?.results != null) {
            clearTimeout(slideTimeout)
            slideTimeout = setTimeout(() => {
                if (slideToRight) slideToRight()
            }, 750)
        }
    }, [
        columns.length,
        columns[columns.length - 1] != null ? columns[columns.length - 1].results : [],
    ])

    //Sort by A-Z first
    columns.forEach((c) => {
        if (c.results != null && c.type === 'directory')
            c.results.sort((a, b) =>
                a._source?.archive?.name.localeCompare(b._source?.archive?.name)
            )
        else if (c.results?.buckets != null && c.type != 'directory')
            c.results.buckets.sort((a, b) => a.key.localeCompare(b.key))
    })

    switch (sort) {
        case 'Z-A':
            columns.forEach((c) => {
                if (c.results != null) {
                    if (c.type === 'directory') c.results.reverse()
                    else c.results.buckets.reverse()
                }
            })
            break
        case 'Folders':
            columns.forEach((c) => {
                if (c.results != null && c.type === 'directory') {
                    c.results.sort((a, b) =>
                        b._source?.archive?.fs_type === 'file' &&
                        a._source?.archive?.fs_type === 'directory'
                            ? -1
                            : 0
                    )
                }
            })
            break
        case 'Files':
            columns.forEach((c) => {
                if (c.results != null && c.type === 'directory') {
                    c.results.sort((a, b) =>
                        a._source?.archive?.fs_type === 'file' &&
                        b._source?.archive?.fs_type === 'directory'
                            ? -1
                            : 0
                    )
                }
            })
            break
        default:
            //A-Z is default
            break
    }

    const setMobileIndex = (idx) => {
        let maxAllowedColumnIndex = 0
        for (let i = 0; i < columns.length; i++) {
            maxAllowedColumnIndex = i
            if (columns[i].active == null) {
                break
            }
        }
        if (idx <= maxAllowedColumnIndex && idx >= 0) setMobileActiveColumnIndex(idx)
    }
    const mobileBack = () => {
        if (mobileActiveColumnIndex > 0) setMobileActiveColumnIndex(mobileActiveColumnIndex - 1)
    }
    const mobileForward = () => {
        let maxAllowedColumnIndex = 0
        for (let i = 0; i < columns.length; i++) {
            maxAllowedColumnIndex = i
            if (columns[i].active == null) {
                break
            }
        }
        if (mobileActiveColumnIndex < maxAllowedColumnIndex)
            setMobileActiveColumnIndex(mobileActiveColumnIndex + 1)
    }

    let prevTitleNames = []

    return (
        <div
            className={clsx(c.Columns, {
                [c.columnsMobile]: isMobile,
            })}
            ref={columnsRef}
        >
            {isMobile ? (
                <>
                    <ViewSlider
                        renderView={({ index, active, transitionState }) => {
                            return (
                                <>
                                    {columns[index] ? (
                                        <Column
                                            columnId={index}
                                            numCols={columns.length}
                                            params={columns[index]}
                                            prevColumn={index > 0 ? columns[index - 1] : null}
                                            isMobile={true}
                                            mobileBack={mobileBack}
                                            mobileForward={mobileForward}
                                            sort={sort}
                                            setSort={setSort}
                                            setShowMobilePreview={setShowMobilePreview}
                                            pds_standard={getIn(
                                                lastFilexFilterDoc,
                                                ES_PATHS.archive.pds_standard
                                            )}
                                            selection={selection}
                                            setSelection={setSelection}
                                        />
                                    ) : null}
                                </>
                            )
                        }}
                        className={c.viewSlider}
                        numViews={columns.length}
                        activeView={mobileActiveColumnIndex}
                        animateHeight={false}
                        fillParent={true}
                        transitionDuration={300}
                        viewportClassName={c.viewSliderViewport}
                        transitionTimingFunction="cubic-bezier(0.12, 0, 0.39, 0)"
                    />
                    <div className={c.sliderPosition}>
                        {[...Array(40).keys()].map((v) => (
                            <div
                                key={v}
                                style={{
                                    width: `${v >= columns.length ? 0 : 100 / columns.length}%`,
                                    padding: v >= columns.length ? 0 : '10px 4px',
                                }}
                                className={clsx({
                                    [c.positionInactive]: v !== mobileActiveColumnIndex,
                                    [c.positionActive]: v === mobileActiveColumnIndex,
                                })}
                                onClick={() => {
                                    setMobileIndex(v)
                                }}
                            >
                                <div></div>
                            </div>
                        ))}
                    </div>
                </>
            ) : (
                <>
                    {columns.map((column, idx) => {
                        const prevColumn = idx > 0 ? columns[idx - 1] : null
                        // Collapse column if it's not the end and only have one item
                        const r = getIn(column, 'results', [])
                        let prevNames
                        if (
                            column.type === 'directory' &&
                            r.length === 1 &&
                            idx != columns.length - 1
                        ) {
                            prevTitleNames.push({
                                title: prevColumn?.active?.key,
                                name: r?.[0]?._source?.archive?.name,
                            })
                            prevNames = prevTitleNames
                            // Now need to render column if the next one is collapsing the same way
                            if (
                                idx + 1 != columns.length - 1 &&
                                columns[idx + 1].type === 'directory' &&
                                getIn(columns[idx + 1], 'results', []).length === 1
                            ) {
                                return null
                            }
                        } else {
                            prevTitleNames = []
                        }
                        if (
                            !forceNColumns ||
                            (idx > mobileActiveColumnIndex - forceNColumns &&
                                idx <= mobileActiveColumnIndex)
                        )
                            return (
                                <React.Fragment key={idx}>
                                    <Column
                                        columnId={idx}
                                        params={column}
                                        prevColumn={prevColumn}
                                        prevNames={prevNames}
                                        numCols={columns.length}
                                        isMobile={isMobile}
                                        mobileBack={mobileBack}
                                        mobileForward={mobileForward}
                                        isTablet={forceNColumns > 0}
                                        forceBackArrow={
                                            forceNColumns > 0 &&
                                            idx == mobileActiveColumnIndex - forceNColumns + 1
                                        }
                                        pds_standard={getIn(
                                            lastFilexFilterDoc,
                                            ES_PATHS.archive.pds_standard
                                        )}
                                        selection={selection}
                                        setSelection={setSelection}
                                    />
                                </React.Fragment>
                            )
                    })}
                    {forceNColumns > 0 && (
                        <div className={clsx(c.sliderPosition, c.sliderPositionTablet)}>
                            {[...Array(40).keys()].map((v) => (
                                <div
                                    key={v}
                                    style={{
                                        width: `${v >= columns.length ? 0 : 100 / columns.length}%`,
                                        padding: v >= columns.length ? 0 : '10px 4px',
                                    }}
                                    className={clsx({
                                        [c.positionInactive]: v !== mobileActiveColumnIndex,
                                        [c.positionActive]: v === mobileActiveColumnIndex,
                                    })}
                                    onClick={() => {
                                        setMobileIndex(v)
                                    }}
                                >
                                    <div></div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
            {!isMobile && columns && columns.length === 1 && (
                <div>
                    <div
                        className={clsx(c.introMessage, 'ArchiveExplorerIntro')}
                        role="status"
                    >
                        <span aria-hidden="true"></span>
                        <TravelExploreIcon className={c.introIcon} />
                        <div>
                            <div className={c.introTitle}>Choose a mission</div>
                            <div className={c.introSubtitle}>
                                Pick a mission on the left to browse its bundles, volumes, and files.
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

Columns.propTypes = { sort: PropTypes.string }

export default Columns
