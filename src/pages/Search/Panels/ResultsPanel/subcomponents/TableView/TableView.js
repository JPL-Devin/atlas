import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import {
    HASH_PATHS,
    ES_PATHS,
    AVAILABLE_URI_SIZES,
    IMAGE_EXTENSIONS,
    MODEL_EXTENSIONS,
} from '../../../../../../core/constants'

import { List, AutoSizer, InfiniteLoader } from 'react-virtualized'
import Draggable from 'react-draggable'

import PropTypes from 'prop-types'
import clsx from 'clsx'
import Image from 'mui-image'

import { makeStyles } from '@mui/styles'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'

import {
    search,
    getResultViewIndex,
    setResultViewIndex,
    checkItemInResults,
    setResultSorting,
} from '../../../../../../core/redux/actions/actions.js'
import { sAKeys, sASet } from '../../../../../../core/redux/actions/subscribableActions.js'
import { getIn, getPDSUrl, getExtension } from '../../../../../../core/utils.js'
import { getSortField } from '../../../../../../core/sortFields.js'

import ProductToolbar from '../../../../../../components/ProductToolbar/ProductToolbar'
import ProductIcons from '../../../../../../components/ProductIcons/ProductIcons'

import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'

import BrowseImage from '../../../../../../components/BrowseImage/BrowseImage.js'
import ContextMenu, {
    useContextMenu,
    buildRecordMenuItems,
    recordCartItem,
    useCartIndex,
    recordClickHandlers,
    recordLinkProps,
} from '../../../../../../components/ContextMenu/ContextMenu'

const rowItemHeight = 32

const useStyles = makeStyles((theme) => ({
    TableView: {
        width: '100%',
        height: '100%',
        padding: `0px`,
        boxSizing: 'border-box',
        overflow: 'hidden',
    },
    content: {
        'height': '100%',
        'overflowY': 'hidden',
        'background': 'white',
        '& > div': {
            whiteSpace: 'nowrap',
        },
        '& .ReactVirtualize__List': {
            overflowX: 'hidden',
            overflowY: 'auto',
        },
    },
    rowItem: {
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey150}`,
        'min-height': `${rowItemHeight}px`,
        'max-height': `${rowItemHeight}px`,
        'lineHeight': `${rowItemHeight}px`,
        'box-sizing': 'border-box',
        'position': 'relative',
        'width': '100%',
        'background': theme.palette.primary.main,
        'transition': 'background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.blue.blue100,
        },
    },
    lastViewedRow: {
        background: theme.palette.swatches.blue.blue100,
        boxShadow: `inset 4px 0 0 0 ${theme.palette.accent.main}`,
    },
    cell: {
        'borderRight': `1px solid ${theme.palette.swatches.grey.grey150}`,
        'padding': '0px 6px',
        'boxSizing': 'border-box',
        'whiteSpace': 'nowrap',
        'textOverflow': 'ellipsis',
        'overflow': 'hidden',
        'display': 'inline-block',
        'cursor': 'pointer',
        'transition': 'box-shadow 0.2s ease-out, background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.grey.grey0,
            boxShadow: `inset 0px 0px 0px 1px ${theme.palette.accent.main}`,
        },
    },
    cellRaw: {
        borderRight: `1px solid ${theme.palette.swatches.grey.grey150}`,
        boxSizing: 'border-box',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
        overflow: 'hidden',
        display: 'inline-block',
        height: `${rowItemHeight}px`,
    },
    cellThumbnail: {
        'background-color': `${theme.palette.swatches.black.black0}`,
        'width': `${rowItemHeight}px`,
        'height': `${rowItemHeight}px`,
        'zIndex': 2,
        '& img': {
            width: '100%',
            height: '100%',
        },
        'cursor': 'pointer',
        'display': 'inline-block',
        'position': 'relative',
        '&:hover .thumbnailIcon': {
            opacity: '1',
        },
        '&:hover .hoverImage': {
            position: 'absolute !important',
            width: '128px !important',
            height: 'auto !important',
            pointerEvents: 'none',
            zIndex: 1000000,
            left: `${rowItemHeight + 10}px !important`,
            background: `${theme.palette.accent.main} !important`,
            boxShadow: '0px 2px 3px 0px rgba(0, 0, 0, 0.25)',
            transform: `translateY(calc(-50% + ${rowItemHeight / 2}px))`,
            borderRadius: '4px',
        },
    },
    // Covers the thumbnail to carry its focus ring; the mouse goes through to the cell
    recordLink: {
        position: 'absolute',
        inset: 0,
        zIndex: 1,
        pointerEvents: 'none',
    },
    cellImage: {
        'opacity': 1,
        'object-fit': 'cover !important',
        'user-select': 'none',
        'overflow': 'hidden',
        'text-overflow': 'ellipsis',
        'image-rendering': 'pixelated',
        'width': `${rowItemHeight}px !important`,
        'height': `${rowItemHeight}px !important`,
        'display': 'inline-block',
        'position': 'static !important',
        'background': `linear-gradient(to bottom, #060606, ${theme.palette.swatches.black.black0}) !important`,
    },
    thumbnailIcon: {
        position: 'absolute',
        width: `${rowItemHeight + 10}px !important`,
        height: `${rowItemHeight}px !important`,
        background: theme.palette.accent.main,
        pointerEvents: 'none',
        opacity: '0',
        boxSizing: 'border-box',
        padding: '6px',
    },
    modelIcon: {
        width: '100%',
        height: '100%',
    },
    header: {
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey300}`,
        'min-height': `${theme.headHeights[3]}px`,
        'max-height': `${theme.headHeights[3]}px`,
        'lineHeight': `${theme.headHeights[3]}px`,
        'display': 'inline-block',
        'whiteSpace': 'nowrap',
        'box-sizing': 'border-box',
        'min-width': '100%',
        'background': theme.palette.swatches.grey.grey150,
    },
    cellHeader: {
        'padding': '0px 6px',
        'fontWeight': 'bold',
        'display': 'inline-block',
        'boxSizing': 'border-box',
        'position': 'relative',
        '&:hover .tableViewSortButton': {
            opacity: 1,
        },
        '& > div:last-child': {
            'position': 'absolute',
            'top': '0px',
            'left': '-5px',
            'width': '9px',
            'height': '100%',
            'cursor': 'col-resize',
            '& > div': {
                width: '1px',
                margin: '0px 4px',
                height: '100%',
                background: theme.palette.swatches.grey.grey300,
            },
        },
        '& > div.react-draggable-dragging:last-child': {
            'left': '-70px',
            'width': '139px',
            'height': '100vh',
            'zIndex': 1000,
            '& > div': {
                width: '1px',
                margin: '0px 69px',
                background: theme.palette.accent.main,
            },
        },
    },
    cellHeaderContent: {
        display: 'flex',
    },
    cellHeaderName: {
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
        marginRight: '1px',
        textTransform: 'uppercase',
    },
    cellHeaderThumbnail: {
        'borderRight': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'box-sizing': 'border-box',
        'display': 'inline-block',
    },
    visuallyHidden: {
        position: 'absolute',
        width: '1px',
        height: '1px',
        overflow: 'hidden',
        clipPath: 'inset(50%)',
    },
    sortButton: {
        position: 'absolute',
        margin: '3.5px',
        padding: '1.5px',
        borderRadius: '50%',
        opacity: 0,
        transition: 'opacity 0.2s ease-out',
        '&.Mui-focusVisible': {
            opacity: 1,
        },
    },
    sortButtonActive: {
        opacity: 1,
        color: theme.palette.accent.main,
    },
}))

let resultsLength = -1
let loadedMore = false

const TableView = (props) => {
    const { results, paging } = props

    const c = useStyles()
    const dispatch = useDispatch()

    const resultsPerPage = paging.resultsPerPage

    //columns
    const cols = [
        { type: 'toolbar', width: rowItemHeight * 3 },
        {
            type: 'thumbnail',
            width: rowItemHeight,
            name: '',
            path: ['pds_archive', 'file_name'],
        },
    ]

    const resultSorting = useSelector((state) => {
        return state.getIn(['resultSorting'])
    }).toJS()

    const mappingAll = useSelector((state) => {
        return state.getIn(['mappings', 'all'])
    })
    const isSortable = (field) => getSortField(mappingAll, field) != null

    let resultsTable = useSelector((state) => {
        return state.getIn(['resultsTable'])
    })
    if (typeof resultsTable.toJS === 'function') resultsTable = resultsTable.toJS()

    resultsTable.columns.forEach((path) => {
        cols.push({ type: 'label', path: path.split('.') })
    })

    if (results.length != resultsLength) loadedMore = true
    resultsLength = results.length

    const [columnWidths, setColumnWidths] = useState([32, 32, 520].concat(Array(497).fill(200)))

    // On unmount, cancel in-flight thumbnail image requests to free up
    // browser HTTP connection slots for the next page
    useLayoutEffect(() => {
        return () => {
            const imgs = document.querySelectorAll('.hoverImage')
            imgs.forEach((img) => {
                img.src = ''
            })
        }
    }, [])

    const headerRef = React.useRef(null)
    const tableContainerRef = React.useRef(null)
    const listRef = React.useRef(null)
    const didRestoreScrollRef = React.useRef(false)

    const setSort = (field, direction) => {
        dispatch(setResultSorting(field, direction))
    }
    // Load More
    const loadData = () => {
        if (loadedMore && results.length < paging.total) {
            loadedMore = false
            dispatch(search(parseInt(results.length / resultsPerPage)))
        }
    }

    return (
        <div className={`${c.TableView} fade-in`}>
            <div
                className={c.content}
                id="TableViewContent"
                role="table"
                aria-label="Search results"
                aria-rowcount={(paging.total ?? results.length) + 1}
            >
                <div className={c.header} ref={headerRef} role="row" aria-rowindex={1}>
                    {makeHeader(
                        cols,
                        columnWidths,
                        setColumnWidths,
                        resultSorting,
                        setSort,
                        isSortable
                    )}
                </div>
                <InfiniteLoader
                    isRowLoaded={({ index }) => results[index]}
                    loadMoreRows={loadData}
                    rowCount={10000}
                >
                    {({ onRowsRendered, registerChild }) => (
                        <AutoSizer
                            onResize={({ height }) => {
                                if (didRestoreScrollRef.current || height <= 0) {
                                    return
                                }
                                didRestoreScrollRef.current = true
                                const resultViewIndex = getResultViewIndex()
                                if (resultViewIndex > 0 && results[resultViewIndex]) {
                                    requestAnimationFrame(() => {
                                        listRef.current?.scrollToRow(resultViewIndex)
                                    })
                                }
                            }}
                        >
                            {({ width, height }) => (
                                <List
                                    role="rowgroup"
                                    containerRole="presentation"
                                    aria-label="Result rows"
                                    aria-readonly={null}
                                    ref={(el) => {
                                        listRef.current = el
                                        registerChild(el)
                                    }}
                                    onRowsRendered={onRowsRendered}
                                    width={Math.max(
                                        width,
                                        columnWidths
                                            .slice(0, cols.length)
                                            .reduce((a, b) => a + b, 0) + 64
                                    )}
                                    height={height - 32}
                                    overscanRowCount={10}
                                    rowCount={results.length}
                                    rowHeight={rowItemHeight}
                                    rowRenderer={({ index, key, style }) => (
                                        <div key={key} style={style} role="presentation">
                                            <RowItem
                                                index={index}
                                                data={results[index]}
                                                cols={cols}
                                                columnWidths={columnWidths}
                                            />
                                        </div>
                                    )}
                                />
                            )}
                        </AutoSizer>
                    )}
                </InfiniteLoader>
            </div>
        </div>
    )
}

// Defined outside TableView so rows, and any keyboard focus in them, survive its re-renders
const RowItem = ({ index, data, cols, columnWidths }) => {
    const c = useStyles()

    const navigate = useNavigate()
    const dispatch = useDispatch()
    const { contextMenu, openContextMenu, closeContextMenu } = useContextMenu()
    const s = data != null ? data._source : null
    const recordUri = getIn(s, ES_PATHS.source)
    const cartIndex = useCartIndex(recordUri)
    const lastViewedRecordUri = useSelector((state) => state.get('lastViewedRecordUri'))
    const isLastViewed = lastViewedRecordUri != null && recordUri === lastViewedRecordUri

    // Scrolling unmounts far-off rows; hand their focus to the scroller so paging can go on
    const rowRef = React.useRef(null)
    useLayoutEffect(() => {
        const row = rowRef.current
        return () => {
            if (row?.contains(document.activeElement)) {
                row.closest('[role="rowgroup"]')?.focus({ preventScroll: true })
            }
        }
    }, [])

    if (data == null) return null

    const toRecord = recordClickHandlers(recordUri, navigate, null, {
        state: { recordSource: 'search' },
    })

    return (
        <div
            key={index}
            ref={rowRef}
            role="row"
            aria-rowindex={data.result_key + 2}
            result-id={index}
            result-key={data.result_key}
            data-last-viewed={isLastViewed ? 'true' : undefined}
            className={`${c.rowItem} ${isLastViewed ? c.lastViewedRow : ''} TableViewRowItem`}
            onContextMenu={openContextMenu}
            onMouseEnter={() => {
                sASet(sAKeys.HOVERED_RESULT, data)
            }}
            onMouseLeave={() => {
                sASet(sAKeys.HOVERED_RESULT, null)
            }}
        >
            {makeColumns(index, data, cols, columnWidths, toRecord, recordUri)}
            <ContextMenu
                contextMenu={contextMenu}
                onClose={closeContextMenu}
                title={getIn(s, ES_PATHS.file_name, '')}
                items={buildRecordMenuItems({
                    filename: getIn(s, ES_PATHS.file_name, ''),
                    sourceUri: getIn(s, ES_PATHS.source),
                    labelUri: getIn(s, ES_PATHS.label),
                    browseUri: getIn(s, ES_PATHS.browse),
                    releaseId: getIn(s, ES_PATHS.release_id),
                    cartItem: recordCartItem(s),
                    cartIndex,
                    dispatch,
                    navigate,
                })}
            />
        </div>
    )
}

RowItem.propTypes = {
    index: PropTypes.number.isRequired,
    data: PropTypes.object,
    cols: PropTypes.arrayOf(PropTypes.object).isRequired,
    columnWidths: PropTypes.arrayOf(PropTypes.number).isRequired,
}

const makeColumns = (idx, data, cols, columnWidths, toRecord, recordUri) => {
    const c = useStyles()

    const s = data._source

    const release_id = getIn(s, ES_PATHS.release_id)

    let thumb_id = getIn(s, ES_PATHS.thumb)

    if (MODEL_EXTENSIONS.includes(getExtension(thumb_id).toLowerCase())) {
        thumb_id =
            getIn(s, ES_PATHS.supplemental, []).find((f) =>
                IMAGE_EXTENSIONS.includes(getExtension(f))
            ) || thumb_id
    }

    const imgURL = getPDSUrl(thumb_id, release_id, AVAILABLE_URI_SIZES.xs)

    const fileName = getIn(s, ES_PATHS.file_name, '')

    let colElements = []
    cols.forEach((col, index) => {
        switch (col.type) {
            case 'toolbar':
                colElements.push(
                    <div
                        key={`${index}_${index}`}
                        role="cell"
                        className={c.cellRaw}
                        style={{
                            width: col.width,
                            position: 'relative',
                        }}
                    >
                        <ProductToolbar result={data} noHover={true} />
                    </div>
                )
                break
            case 'thumbnail':
                colElements.push(
                    <div
                        key={`${index}_${index}`}
                        role="cell"
                        className={c.cellThumbnail}
                        {...toRecord}
                    >
                        <BrowseImage
                            src={
                                IMAGE_EXTENSIONS.includes(getExtension(imgURL, true))
                                    ? imgURL
                                    : 'null'
                            }
                            className={clsx(c.cellImage, 'hoverImage')}
                            alt=""
                            filename={fileName}
                        />
                        {recordUri && (
                            <a
                                className={c.recordLink}
                                aria-label={fileName || 'Open record'}
                                {...recordLinkProps(recordUri)}
                            />
                        )}
                    </div>
                )
                break
            case 'label':
                const rawValue = getIn(s, col.path, '--')

                let value = ''
                switch (typeof rawValue) {
                    case 'string':
                        value = rawValue
                        break
                    case 'object':
                        if (Array.isArray(rawValue)) {
                            value = rawValue.join(',')
                        } else {
                            value = rawValue
                        }
                        break
                    default:
                        value = rawValue
                        break
                }

                colElements.push(
                    <div
                        key={`${index}_${index}`}
                        role="cell"
                        className={c.cell}
                        style={{
                            width: columnWidths[index],
                        }}
                        title={value}
                        {...toRecord}
                    >
                        {typeof value === 'string' ? value : JSON.stringify(value)}
                    </div>
                )
                break
            default:
                console.warn(`Unknown Table View column type: ${col.type}`)
        }
    })
    return colElements
}

const makeHeader = (cols, columnWidths, setColumnWidths, resultSorting, setSort, isSortable) => {
    const c = useStyles()

    const nodeRef = useRef(null)

    let colHeader = []
    cols.forEach((col, index) => {
        switch (col.type) {
            case 'toolbar':
                colHeader.push(
                    <div
                        key={index}
                        role="columnheader"
                        className={c.cellHeaderThumbnail}
                        style={{
                            width: col.width,
                        }}
                    >
                        <span className={c.visuallyHidden}>Actions</span>
                    </div>
                )
                break
            case 'thumbnail':
                colHeader.push(
                    <div
                        key={index}
                        role="columnheader"
                        className={c.cellHeaderThumbnail}
                        style={{
                            width: 32,
                        }}
                    >
                        <span className={c.visuallyHidden}>Record</span>
                    </div>
                )
                break
            case 'label':
                const colField = col.path.join('.')
                colHeader.push(
                    <div
                        key={index}
                        role="columnheader"
                        aria-label={col.name || col.path[col.path.length - 1]}
                        aria-sort={
                            resultSorting.field === colField
                                ? resultSorting.direction === 'asc'
                                    ? 'ascending'
                                    : 'descending'
                                : undefined
                        }
                        className={c.cellHeader}
                        style={{
                            width: columnWidths[index],
                        }}
                    >
                        <div className={c.cellHeaderContent}>
                            <div className={c.cellHeaderName} title={colField}>
                                {col.name || col.path[col.path.length - 1]}
                            </div>
                            {isSortable(colField) && (
                                <div className={c.cellSorting}>
                                    <Tooltip title="Sort Column" arrow placement="top">
                                        <IconButton
                                            className={clsx('tableViewSortButton', c.sortButton, {
                                                [c.sortButtonActive]:
                                                    resultSorting.field === colField,
                                            })}
                                            aria-label={`sort ${
                                                col.name || col.path[col.path.length - 1]
                                            } column${
                                                resultSorting.field === colField
                                                    ? resultSorting.direction === 'asc'
                                                        ? ', sorted ascending'
                                                        : ', sorted descending'
                                                    : ''
                                            }`}
                                            aria-pressed={resultSorting.field === colField}
                                            size="small"
                                            onClick={() => {
                                                if (resultSorting.field === colField)
                                                    setSort(
                                                        null,
                                                        resultSorting.direction === 'asc'
                                                            ? 'desc'
                                                            : 'asc'
                                                    )
                                                else setSort(colField, resultSorting.direction)
                                            }}
                                        >
                                            {resultSorting.direction === 'asc' ? (
                                                <ArrowUpwardIcon />
                                            ) : (
                                                <ArrowDownwardIcon />
                                            )}
                                        </IconButton>
                                    </Tooltip>
                                </div>
                            )}
                        </div>
                        <Draggable
                            nodeRef={nodeRef}
                            axis="x"
                            position={{ x: 0, y: 0 }}
                            onStop={(e, d) => {
                                const newColumnWidths = JSON.parse(JSON.stringify(columnWidths))
                                newColumnWidths[index - 1] += d.x
                                newColumnWidths[index - 1] = Math.max(
                                    newColumnWidths[index - 1],
                                    50
                                )
                                setColumnWidths(newColumnWidths)
                            }}
                        >
                            <div ref={nodeRef} className={c.cellHeaderDrag}>
                                <div></div>
                            </div>
                        </Draggable>
                    </div>
                )
                break
            default:
                console.warn(`Unknown Table View column type: ${col.type}`)
        }
    })
    return colHeader
}

TableView.propTypes = {}

export default TableView
