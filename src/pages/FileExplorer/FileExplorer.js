import React, { useEffect, useMemo, useCallback } from 'react'
import { useState, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'

import Heading from './Heading/Heading'
import Columns from './Columns/Columns'
import Preview from './Preview/Preview'
import HybridCartMenu from './HybridCartMenu'
import {
    EMPTY_SELECTION,
    pruneSelectionForColumns,
    addSelectedItemsToCart,
} from './selection'

import MenuButton from '../../components/MenuButton/MenuButton'

import Button from '@mui/material/Button'
import useMediaQuery from '@mui/material/useMediaQuery'
import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'

import SortIcon from '@mui/icons-material/Sort'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart'

import clsx from 'clsx'
import Draggable from 'react-draggable'

import { getAppConfig } from '../../core/appConfig'
import { regexSearchPath } from '../../core/regexSearch'
import { resetArchiveExplorer } from '../../core/redux/actions/actions'

const initialPreviewWidth = 512

const useStyles = makeStyles((theme) => ({
    FileExplorer: {
        width: '100%',
        height: '100%',
        position: 'relative',
        color: theme.palette.text.primary,
    },
    title: {
        color: theme.palette.text.primary,
        lineHeight: `${theme.headHeights[2]}px`,
        fontSize: '16px',
        fontWeight: 500,
        margin: 0,
        padding: `0 ${theme.spacing(3)}`,
    },
    topMenu: {},
    content: {
        width: '100%',
        height: `calc(100% - ${theme.headHeights[2] + 1}px)`,
        display: 'flex',
        justifyContent: 'space-between',
        overflow: 'hidden',
        background: theme.palette.swatches.grey.grey150,
        boxShadow: 'inset 0px 1px 2px 0px rgba(0,0,0,0.07)',
    },
    contentMobile: {
        height: '100%',
        width: '100%',
        position: 'absolute',
        top: 0,
        left: 0,
        flexDirection: 'column',
    },
    mobileSelectionBar: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        padding: '6px 10px',
        background: theme.palette.swatches.blue.blue50,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        flexShrink: 0,
    },
    mobileSelectionCount: {
        fontSize: '13px',
        fontWeight: 600,
        color: theme.palette.accent.main,
    },
    mobileSelectionActions: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
    },
    mobileClearSelectionButton: {
        'color': theme.palette.swatches.grey.grey800,
        'fontSize': '11px',
        'lineHeight': '14px',
        'padding': '4px 8px',
        'minWidth': 'auto',
        'textTransform': 'none',
        '&:hover': {
            background: theme.palette.swatches.blue.blue100,
            color: theme.palette.swatches.grey.grey900,
        },
    },
    mobileAddSelectedButton: {
        'background': theme.palette.accent.main,
        'color': theme.palette.text.secondary,
        'fontSize': '11px',
        'lineHeight': '14px',
        'padding': '4px 8px',
        '&:hover': {
            background: theme.palette.accent.secondary,
        },
    },
    mobileColumnsWrap: {
        position: 'relative',
        flex: 1,
        width: '100%',
        minHeight: 0,
    },
    // Covers the columns; without this the preview is laid out below them, out of view.
    mobilePreviewWrap: {
        'position': 'absolute',
        'inset': 0,
        'zIndex': 999,
        '&:empty': {
            display: 'none',
        },
    },
    left: {
        'overflowX': 'auto',
        'overflowY': 'hidden',
        'flex': 1,
        'boxShadow': '1px 0px 2px 0px rgba(0,0,0,0.02)',
        'position': 'relative',
        '&::-webkit-scrollbar-thumb': {
            backgroundColor: theme.palette.swatches.grey.grey300,
            boxShadow: `inset 0px 0px 0px 1px ${theme.palette.swatches.grey.grey50}`,
        },
    },
    leftUnderLarge: {
        overflow: 'hidden',
        flex: 1,
    },
    rightWrapper: {
        display: 'flex',
        position: 'relative',
    },
    right: {
        width: `${initialPreviewWidth}px`,
        boxShadow: '-1px 0px 2px 0px rgba(0,0,0,0.07)',
    },
    divider: {
        width: '8px',
        height: '100%',
        cursor: 'col-resize',
        position: 'absolute',
        height: '100%',
        zIndex: 1000,
    },
}))

let slidingRight = false

const FileExplorer = (props) => {
    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - Archive Explorer | PDS-IMG`
    }, [])

    const c = useStyles()

    const dispatch = useDispatch()
    const location = useLocation()
    const navigate = useNavigate()
    const [ready, setReady] = useState(() => location.state?.fromHome !== true)

    useEffect(() => {
        if (!ready) {
            dispatch(resetArchiveExplorer())
            // eslint-disable-next-line react-hooks/set-state-in-effect -- Mount the columns after Redux has reset.
            setReady(true)
        }
    }, [dispatch, ready])

    useEffect(() => {
        if (!ready) {return}
        const params = new URLSearchParams(location.search)
        const pattern = params.get('_regex')
        if (!pattern) {return}
        navigate(regexSearchPath({
            pattern,
            caseSensitive: params.get('_regexCase') === '1',
            includeDirectories: params.get('_regexDirs') !== '0',
        }), { replace: true })
    }, [location.search, navigate, ready])

    const slideRef = useRef(null)
    const rightRef = useRef(null)
    const dragRef = useRef(null)

    let [sort, setSort] = useState('Folders')

    let [showMobilePreview, setShowMobilePreview] = useState(false)
    let [forcedPreview, setForcedPreview] = useState(null)

    const [selection, setSelection] = useState(EMPTY_SELECTION)
    const [isAddingSelected, setIsAddingSelected] = useState(false)
    const [selectedHybridMenuAnchor, setSelectedHybridMenuAnchor] = useState(null)

    const columns = useSelector((state) => {
        const cols = state.get('columns')
        return Array.isArray(cols) ? cols : []
    })
    const columnsLength = columns.length
    const selectedColumnParentKey =
        selection.columnId != null && selection.columnId > 0
            ? columns
                  .slice(0, selection.columnId)
                  .map(
                      (col) =>
                          col?.active?.uri || col?.active?.uniqueKey || col?.active?.key || ''
                  )
                  .join('|')
            : ''
    const prevParentKeyRef = useRef({ columnId: null, parentKey: '' })

    useEffect(() => {
        setSelection((prev) => pruneSelectionForColumns(prev, columnsLength))
    }, [columnsLength])

    useEffect(() => {
        const prevRef = prevParentKeyRef.current
        if (
            selection.columnId != null &&
            prevRef.columnId === selection.columnId &&
            prevRef.parentKey !== selectedColumnParentKey
        ) {
            setSelection(EMPTY_SELECTION)
        }
        prevParentKeyRef.current = {
            columnId: selection.columnId,
            parentKey: selectedColumnParentKey,
        }
    }, [selection.columnId, selectedColumnParentKey])

    const selectedItems = useMemo(() => Object.values(selection.items || {}), [selection.items])
    const selectedCount = selectedItems.length

    const handleClearSelection = useCallback(() => {
        setSelection(EMPTY_SELECTION)
    }, [])

    useEffect(() => {
        if (selectedCount === 0) {
            return
        }
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setSelection(EMPTY_SELECTION)
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [selectedCount])

    const handleAddSelectedToCart = useCallback(async (event) => {
        if (selectedItems.length === 0 || isAddingSelected) {
            return
        }
        if (selectedItems.some((item) => item.hybridUris)) {
            setSelectedHybridMenuAnchor(event.currentTarget)
            return
        }
        setIsAddingSelected(true)
        try {
            await addSelectedItemsToCart(dispatch, selectedItems)
        } finally {
            setIsAddingSelected(false)
        }
    }, [dispatch, isAddingSelected, selectedItems])

    const handleAddSelectedHybridCopies = useCallback(
        async (standard) => {
            if (selectedItems.length === 0 || isAddingSelected) {
                return
            }
            setSelectedHybridMenuAnchor(null)
            setIsAddingSelected(true)
            try {
                await addSelectedItemsToCart(dispatch, selectedItems, standard)
            } finally {
                setIsAddingSelected(false)
            }
        },
        [dispatch, isAddingSelected, selectedItems]
    )

    const firstSelectedHybrid = selectedItems.find((item) => item.hybridUris)
    const selectedHybridCount = selectedItems.filter((item) => item.hybridUris).length

    const theme = useTheme()
    const isMobile = useMediaQuery(theme.breakpoints.down('md'))

    // The mobile preview covers the columns: they go inert, focus follows it in, and returns when it closes.
    const mobilePreviewRef = useRef(null)
    const mobilePreviewMounted = isMobile && ready
    useEffect(() => {
        const wrap = mobilePreviewRef.current
        if (!wrap) {
            return undefined
        }
        let opener = null
        let open = false
        const sync = () => {
            const nowOpen = wrap.childElementCount > 0
            for (const el of wrap.parentElement.children) {
                if (el !== wrap) {
                    el.toggleAttribute('inert', nowOpen)
                }
            }
            if (nowOpen && (!open || document.activeElement === document.body)) {
                if (!open) {
                    opener = document.activeElement
                }
                wrap.querySelector('button')?.focus()
            } else if (!nowOpen && open) {
                if (opener?.isConnected && opener !== document.body) {
                    opener.focus()
                }
                opener = null
            }
            open = nowOpen
        }
        sync()
        const observer = new MutationObserver(sync)
        observer.observe(wrap, { childList: true })
        return () => observer.disconnect()
    }, [mobilePreviewMounted])

    const isLarge = useMediaQuery(theme.breakpoints.down('lg'))

    const slideToRight = () => {
        if (slidingRight || slideRef == null || slideRef.current == null) return
        else slidingRight = true

        // cancel if already on top
        if (!(slideRef && slideRef.current.scrollWidth > slideRef.current.offsetWidth)) {
            slidingRight = false
            return
        }

        const cosParameter = (slideRef.current.scrollWidth - slideRef.current.offsetWidth) / 2
        let scrollCount = 0,
            oldTimestamp = null,
            duration = Math.max(
                Math.min(3 * (slideRef.current.scrollWidth - slideRef.current.offsetWidth), 1000),
                400
            ) // n ms per pixel to scroll

        function step(newTimestamp) {
            if (oldTimestamp !== null) {
                // if duration is 0 scrollCount will be Infinity
                scrollCount += (Math.PI * (newTimestamp - oldTimestamp)) / duration
                if (scrollCount >= Math.PI) {
                    slideRef.current.scrollLeft =
                        slideRef.current.scrollWidth - slideRef.current.offsetWidth
                    slidingRight = false
                    return
                }
                slideRef.current.scrollLeft = Math.max(
                    slideRef.current.scrollLeft,
                    slideRef.current.scrollWidth -
                        slideRef.current.offsetWidth -
                        (cosParameter + cosParameter * Math.cos(scrollCount))
                )
            }
            oldTimestamp = newTimestamp
            window.requestAnimationFrame(step)
        }
        window.requestAnimationFrame(step)
    }

    const setShowMobilePreviewWrapper = (show, forcedPreview) => {
        setShowMobilePreview(show)
        if (show && forcedPreview != null) {
            setForcedPreview(forcedPreview)
        } else setForcedPreview(null)
    }

    if (!ready) {
        return null
    }

    // If mobile
    if (isMobile) {
        return (
            <div className={c.FileExplorer}>
                <div className={clsx(c.content, c.contentMobile)}>
                    {selectedCount > 0 && (
                        <div className={c.mobileSelectionBar}>
                            <span className={c.mobileSelectionCount}>
                                {selectedCount} selected
                            </span>
                            <div className={c.mobileSelectionActions}>
                                <Button
                                    className={c.mobileClearSelectionButton}
                                    size="small"
                                    aria-label="clear selection"
                                    onClick={handleClearSelection}
                                >
                                    Clear
                                </Button>
                                {getAppConfig().enableCart && (
                                    <Button
                                        className={c.mobileAddSelectedButton}
                                        variant="contained"
                                        size="small"
                                        aria-label="add selected items to cart"
                                        disabled={isAddingSelected}
                                        onClick={handleAddSelectedToCart}
                                        endIcon={<AddShoppingCartIcon fontSize="small" />}
                                    >
                                        Add Selected
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                    <div className={c.mobileColumnsWrap}>
                        <Columns
                            isMobile={true}
                            sort={sort}
                            setSort={setSort}
                            setShowMobilePreview={setShowMobilePreviewWrapper}
                            selection={selection}
                            setSelection={setSelection}
                        />
                        <div className={c.mobilePreviewWrap} ref={mobilePreviewRef}>
                            <Preview
                                isMobile={true}
                                showMobilePreview={showMobilePreview}
                                setShowMobilePreview={setShowMobilePreviewWrapper}
                                forcedPreview={forcedPreview}
                            />
                        </div>
                    </div>
                </div>
                {selectedHybridMenuAnchor && firstSelectedHybrid && (
                    <HybridCartMenu
                        anchorEl={selectedHybridMenuAnchor}
                        open={Boolean(selectedHybridMenuAnchor)}
                        onClose={() => setSelectedHybridMenuAnchor(null)}
                        name="Add selected copies to cart"
                        hybridUris={firstSelectedHybrid.hybridUris}
                        selectedHybridCount={selectedHybridCount}
                        onSelect={handleAddSelectedHybridCopies}
                    />
                )}
            </div>
        )
    }
    return (
        <div className={c.FileExplorer}>
            <Heading
                selectedCount={selectedCount}
                isAddingSelected={isAddingSelected}
                onAddSelectedToCart={handleAddSelectedToCart}
                onClearSelection={handleClearSelection}
                menuItems={[
                    <MenuButton
                        key={'mI2'}
                        options={['Folders', 'Files', 'A-Z', 'Z-A']}
                        active={sort}
                        buttonComponent={<SortIcon fontSize="inherit" />}
                        title={'Sort'}
                        onChange={(option) => {
                            setSort(option)
                        }}
                    />,
                ]}
            />
            <div className={c.content}>
                <div
                    className={clsx(c.left, { [c.leftUnderLarge]: isLarge && !isMobile })}
                    ref={slideRef}
                >
                    <Columns
                        sort={sort}
                        slideToRight={slideToRight}
                        forceNColumns={isLarge ? 2 : false}
                        selection={selection}
                        setSelection={setSelection}
                    />
                </div>
                <div className={c.rightWrapper}>
                    <Draggable
                        axis="x"
                        defaultPosition={{ x: 0, y: 0 }}
                        position={null}
                        scale={1}
                        onStart={(e) => {}}
                        onDrag={(e, ui) => {
                            if (rightRef && rightRef.current) {
                                const currentWidth = parseInt(
                                    (
                                        rightRef.current.style.width ||
                                        initialPreviewWidth.toString()
                                    ).replace('px', '')
                                )
                                const newWidth =
                                    Math.max(
                                        500,
                                        Math.min(window.innerWidth / 2, currentWidth - ui.deltaX)
                                    ) + 'px'
                                rightRef.current.style.width = newWidth
                            }
                        }}
                        onStop={(e) => {
                            if (dragRef && dragRef.current) {
                                dragRef.current.style.transform = 'translate(0px, 0px)'
                            }
                        }}
                    >
                        <div className={c.divider} ref={dragRef}></div>
                    </Draggable>
                    <div className={c.right} ref={rightRef}>
                        <Preview />
                    </div>
                </div>
            </div>
            {selectedHybridMenuAnchor && firstSelectedHybrid && (
                <HybridCartMenu
                    anchorEl={selectedHybridMenuAnchor}
                    open={Boolean(selectedHybridMenuAnchor)}
                    onClose={() => setSelectedHybridMenuAnchor(null)}
                    name="Add selected copies to cart"
                    hybridUris={firstSelectedHybrid.hybridUris}
                    selectedHybridCount={selectedHybridCount}
                    onSelect={handleAddSelectedHybridCopies}
                />
            )}
        </div>
    )
}

FileExplorer.propTypes = {}

export default FileExplorer
