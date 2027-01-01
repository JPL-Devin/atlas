import React, { useEffect, useRef, useState } from 'react'
import OpenSeadragon from 'openseadragon'
import 'svg-overlay'
import PropTypes from 'prop-types'

import clsx from 'clsx'

import { makeStyles } from '@mui/styles'

import IconButton from '@mui/material/IconButton'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import HomeIcon from '@mui/icons-material/Home'
import FullscreenIcon from '@mui/icons-material/Fullscreen'
import RotateLeftIcon from '@mui/icons-material/RotateLeft'
import RotateRightIcon from '@mui/icons-material/RotateRight'

import Paper from '@mui/material/Paper'
import Tooltip from '@mui/material/Tooltip'

import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined'

import './OpenSeadragon.css'
import ViewerLoading from '../ViewerLoading/ViewerLoading'

const useStyles = makeStyles((theme) => ({
    OpenSeadragonViewer: {
        'width': '100%',
        'height': '100%',
        'background': theme.palette.swatches.grey.grey150,
        'position': 'relative',
        // The minimap is too cramped to be useful at phone width.
        '& #openSeadragon .navigator': {
            [theme.breakpoints.down('md')]: {
                display: 'none !important',
            },
        },
    },
    OpenSeadragonContainer: {
        position: 'relative',
        isolation: 'isolate',
        zIndex: 1,
        width: '100%',
        height: '100%',
    },
    loadingOverlay: {
        position: 'absolute',
        inset: 0,
        zIndex: 4,
        pointerEvents: 'none',
    },
    slot: {
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        background: theme.palette.swatches.grey.grey150,
        opacity: 0,
        zIndex: 0,
        pointerEvents: 'none',
    },
    slotInner: {
        width: '100%',
        height: '100%',
    },
    slotUnderlay: {
        opacity: 1,
        zIndex: 1,
        pointerEvents: 'none',
    },
    slotActive: {
        opacity: 1,
        zIndex: 2,
        pointerEvents: 'auto',
        transition: 'opacity 280ms ease-out',
    },
    uiOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: 5,
        pointerEvents: 'none',
        padding: theme.spacing(1),
        boxSizing: 'border-box',
    },
    topLeft: {
        paddingTop: theme.spacing(1),
    },
    bottomRight: {
        paddingBottom: theme.spacing(2),
    },
    // The controls sit over a light image surface, so they're light too.
    button: {
        // Flex (still block-level, so the controls stack) keeps the box square.
        'display': 'flex !important',
        'alignItems': 'center',
        'justifyContent': 'center',
        'boxSizing': 'border-box',
        'width': '34px',
        'height': '34px',
        'fontSize': '19px',
        'pointerEvents': 'all',
        'background': theme.palette.swatches.grey.grey100,
        'color': theme.palette.swatches.grey.grey700,
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'padding': 0,
        'margin': theme.spacing(0, 1),
        'borderRadius': 0,
        '&:hover': {
            background: theme.palette.swatches.grey.grey150,
            color: theme.palette.swatches.grey.grey800,
        },
    },
    gap: {
        marginBottom: theme.spacing(2),
    },
    // Stacked controls share one border between them.
    joiner: {
        borderBottom: 'none',
    },
    openFailedWrapper: {
        position: 'relative',
        zIndex: 6,
        opacity: 0,
        transition: `0.2s ease-in opacity`,
        pointerEvents: 'none',
    },
    openFailedShown: {
        pointerEvents: 'initial',
        opacity: 1,
    },
    status: {
        'position': 'absolute',

        'background': theme.palette.swatches.grey.grey800,
        'top': 0,
        'width': '100%',
        'height': '100%',
        'transition': 'all 0.2s ease-out',
        '& > div': {
            transition: 'background 0.4s ease-out',
        },
        '& > div > div': {
            transition: 'background 0.4s ease-out',
        },
    },
    statusHidden: {
        pointerEvents: 'none',
        opacity: 1,
    },
    statusPaper: {
        'position': 'absolute',
        'top': '50%',
        'left': '50%',
        'transform': 'translateX(-50%) translateY(-50%)',
        'background': theme.palette.primary.main,
        'opacity': 0.75,
        '& > div': {
            padding: `${theme.spacing(4)} ${theme.spacing(6)}`,
        },
    },
    statusError: {
        background: theme.palette.accent.main,
        fontSize: '16px',
        color: theme.palette.text.secondary,
        paddingBottom: theme.spacing(0.5),
    },
    statusErrorTitle: {
        'display': 'flex',
        'justifyContent': 'center',
        'fontSize': '24px',
        'fontWeight': 'bold',
        'marginBottom': theme.spacing(1.5),
        '& > div': {
            marginLeft: theme.spacing(1.5),
        },
    },
    statusErrorMessage: {
        textAlign: 'center',
        margin: '0px 5%',
        maxWidth: '550px',
        color: theme.palette.swatches.grey.grey100,
    },
}))

const CROSSFADE_MS = 280

const preloadAndDecode = (url) => {
    const img = new Image()
    let finished = false
    const promise = new Promise((resolve) => {
        img.onload = () => {
            finished = true
            if (typeof img.decode === 'function') {
                img.decode().then(resolve, resolve)
            } else {
                resolve()
            }
        }
        img.onerror = () => {
            finished = true
            resolve()
        }
        img.src = url
    })
    const cancel = () => {
        img.onload = null
        img.onerror = null
        if (!finished) {
            img.src = ''
        }
    }
    return { promise, cancel }
}

const OpenSeadragonViewer = ({
    image,
    settings,
    features,
    loading: externalLoading,
    onOpenFailed,
    describedBy,
}) => {
    const slotRefs = [useRef(null), useRef(null)]
    const viewersRef = useRef([null, null])
    const [viewersReady, setViewersReady] = useState(false)
    const [activeSlot, setActiveSlot] = useState(0)
    const [fadingSlot, setFadingSlot] = useState(null)
    const activeSlotRef = useRef(0)
    const hasLoadedOnceRef = useRef(false)
    const loadedSrcRef = useRef(null)
    const loadIdRef = useRef(0)
    const fadeTimerRef = useRef(null)
    const featuresRef = useRef(features)

    useEffect(() => {
        featuresRef.current = features
    }, [features])

    const [openFailed, setOpenFailed] = useState(false)
    const [imageLoading, setImageLoading] = useState(true)
    const [svgOverlay, setSvgOverlay] = useState(null)

    const c = useStyles()

    const osdSettings = settings || {}

    // Two stacked OSD instances (A/B double-buffer) so the incoming image decodes and paints
    // off-screen before crossfading directly over the previous image with no background flash.
    useEffect(() => {
        const makeViewer = (element) =>
            OpenSeadragon({
                element,
                showNavigationControl: false,
                animationTime: 0.5,
                blendTime: 0,
                constrainDuringPan: true,
                // Pixel peeking goes well past 1:1, in gentler steps than the
                // default doubling.
                maxZoomPixelRatio: 40,
                minZoomLevel: 0.35,
                visibilityRatio: 0.95,
                zoomPerScroll: 1.6,
                zoomPerClick: 1.6,
                // Fill the viewer on load rather than letterboxing the image.
                homeFillsViewer: true,
                // Zoomed-in pixels stay square rather than being interpolated.
                imageSmoothingEnabled: false,
                showNavigator: true,
                showRotationControl: false,
                degrees: window.atlasGlobal.imageRotation || 0,
                navigatorPosition: 'BOTTOM_RIGHT',
                navigatorSizeRatio: 0.09,
                ...osdSettings,
            })

        const v0 = makeViewer(slotRefs[0].current)
        const v1 = makeViewer(slotRefs[1].current)
        if (v0.drawer) {
            v0.drawer.setImageSmoothingEnabled(false)
        }
        if (v1.drawer) {
            v1.drawer.setImageSmoothingEnabled(false)
        }
        viewersRef.current = [v0, v1]
        setViewersReady(true)

        return () => {
            clearTimeout(fadeTimerRef.current)
            v0.destroy()
            v1.destroy()
            viewersRef.current = [null, null]
        }
    }, [])

    // The canvas takes the keyboard focus, so it carries the name. Only the displayed one is named.
    useEffect(() => {
        const canvas = viewersReady && viewersRef.current[activeSlot]?.canvas
        if (!canvas) {
            return
        }
        const attributes = { 'role': 'application', 'aria-label': 'image viewer' }
        if (describedBy) {
            attributes['aria-describedby'] = describedBy
        }
        Object.entries(attributes).forEach(([name, value]) => canvas.setAttribute(name, value))
        return () => Object.keys(attributes).forEach((name) => canvas.removeAttribute(name))
    }, [viewersReady, activeSlot, describedBy])

    // Pre-decode, open into the inactive buffer, wait for `open` -> `tile-drawn`, then crossfade.
    useEffect(() => {
        const src = image && image.src
        if (!src || !viewersReady) {
            return
        }

        // Cancel any in-flight crossfade cleanup timer from a previous transition so it
        // can never close the back buffer while a newer image is loading into it.
        clearTimeout(fadeTimerRef.current)
        fadeTimerRef.current = null
        setFadingSlot(null)

        // Bounce-back (e.g. A -> B -> A before B finishes): cancel any in-flight load for B
        // and clear loading/error state so the spinner never gets stuck on A.
        if (src === loadedSrcRef.current) {
            loadIdRef.current += 1
            setImageLoading(false)
            setOpenFailed(false)
            const inactiveViewer = viewersRef.current[1 - activeSlotRef.current]
            if (inactiveViewer) {
                inactiveViewer.close()
            }
            return
        }

        let cancelled = false
        const myLoadId = ++loadIdRef.current
        const prevSlot = activeSlotRef.current
        const isFullscreen = Boolean(viewersRef.current[prevSlot]?.isFullPage?.())
        // While fullscreen, reuse the fullscreen viewer in-place so stepping never swaps to a hidden buffer.
        const targetSlot = hasLoadedOnceRef.current && !isFullscreen ? 1 - prevSlot : prevSlot
        const targetViewer = viewersRef.current[targetSlot]
        if (!targetViewer) {
            return
        }

        setOpenFailed(false)
        setImageLoading(true)

        let settled = false
        let fallbackRaf = null

        const cleanupHandlers = () => {
            targetViewer.removeHandler('open', onOpen)
            targetViewer.removeHandler('tile-drawn', promoteTarget)
            targetViewer.removeHandler('open-failed', handleOpenFailed)
            if (fallbackRaf != null) {
                cancelAnimationFrame(fallbackRaf)
                fallbackRaf = null
            }
        }

        const promoteTarget = () => {
            if (settled || cancelled || myLoadId !== loadIdRef.current) {
                return
            }
            settled = true
            cleanupHandlers()

            loadedSrcRef.current = src
            const shouldCrossfade = hasLoadedOnceRef.current && targetSlot !== prevSlot
            hasLoadedOnceRef.current = true
            activeSlotRef.current = targetSlot

            if (shouldCrossfade) {
                clearTimeout(fadeTimerRef.current)
                setFadingSlot(prevSlot)
                setActiveSlot(targetSlot)
                fadeTimerRef.current = setTimeout(() => {
                    if (myLoadId !== loadIdRef.current) {
                        return
                    }
                    setFadingSlot(null)
                    const oldViewer = viewersRef.current[prevSlot]
                    if (oldViewer && activeSlotRef.current !== prevSlot) {
                        oldViewer.close()
                    }
                }, CROSSFADE_MS + 40)
            } else {
                setFadingSlot(null)
                setActiveSlot(targetSlot)
            }

            setImageLoading(false)
            const so = targetViewer.svgOverlay()
            setSvgOverlay(so)
            drawFeatures(so, featuresRef.current)
        }

        const onOpen = () => {
            if (settled || cancelled || myLoadId !== loadIdRef.current) {
                return
            }
            targetViewer.viewport.setRotation(window.atlasGlobal.imageRotation || 0)
            // Attach tile-drawn only AFTER open fires so stale draws from an earlier image never trigger promotion.
            targetViewer.addHandler('tile-drawn', promoteTarget)
            fallbackRaf = requestAnimationFrame(() => {
                fallbackRaf = requestAnimationFrame(() => {
                    promoteTarget()
                })
            })
        }

        const handleOpenFailed = () => {
            if (settled || cancelled || myLoadId !== loadIdRef.current) {
                return
            }
            settled = true
            cleanupHandlers()
            setImageLoading(false)
            setOpenFailed(true)
            if (typeof onOpenFailed === 'function') {
                onOpenFailed()
            }
        }

        const preload = preloadAndDecode(src)
        preload.promise.then(() => {
            if (cancelled || myLoadId !== loadIdRef.current) {
                return
            }
            // Ensure the back buffer is completely clear before opening the new image.
            targetViewer.close()
            targetViewer.addHandler('open', onOpen)
            targetViewer.addHandler('open-failed', handleOpenFailed)
            targetViewer.open({
                type: 'image',
                url: src,
                buildPyramid: false,
            })
        })

        return () => {
            cancelled = true
            preload.cancel()
            cleanupHandlers()
            if (!settled) {
                targetViewer.close()
            }
        }
    }, [image && image.src, viewersReady])

    const activeViewer = viewersReady ? viewersRef.current[activeSlot] : null

    useEffect(() => {
        if (activeViewer && svgOverlay) {
            drawFeatures(activeViewer.svgOverlay(), features)
        }
    }, [features, activeViewer, svgOverlay])

    // Labels counter-scale, so they follow every viewport change.
    useEffect(() => {
        if (!activeViewer || !svgOverlay) {
            return
        }
        const onViewportChange = () => scaleFeatureLabels(svgOverlay)
        activeViewer.addHandler('animation', onViewportChange)
        activeViewer.addHandler('animation-finish', onViewportChange)
        activeViewer.addHandler('resize', onViewportChange)
        activeViewer.addHandler('rotate', onViewportChange)
        return () => {
            activeViewer.removeHandler('animation', onViewportChange)
            activeViewer.removeHandler('animation-finish', onViewportChange)
            activeViewer.removeHandler('resize', onViewportChange)
            activeViewer.removeHandler('rotate', onViewportChange)
        }
    }, [activeViewer, svgOverlay])

    const getActiveViewer = () => viewersRef.current[activeSlotRef.current]

    // Only the visible buffer's canvas is a tab stop.
    useEffect(() => {
        viewersRef.current.forEach((v, slot) => {
            if (v && v.canvas) {
                v.canvas.tabIndex = slot === activeSlot ? 0 : -1
            }
        })
    }, [activeSlot, viewersReady])

    // Fullscreen the wrapper, not OSD's own element, so the controls come along.
    const wrapperRef = useRef(null)
    const [isFullscreen, setIsFullscreen] = useState(false)
    useEffect(() => {
        const onChange = () => setIsFullscreen(document.fullscreenElement === wrapperRef.current)
        document.addEventListener('fullscreenchange', onChange)
        return () => document.removeEventListener('fullscreenchange', onChange)
    }, [])
    const toggleFullscreen = () => {
        const wrapper = wrapperRef.current
        if (document.fullscreenElement === wrapper) {
            document.exitFullscreen()
        } else if (wrapper && typeof wrapper.requestFullscreen === 'function') {
            wrapper.requestFullscreen().catch(() => {})
        } else {
            // No element fullscreen (iPhone Safari): OSD's full-page mode.
            const v = getActiveViewer()
            if (v) {
                v.setFullScreen(!v.isFullPage())
            }
        }
    }

    const slotClass = (slot) =>
        clsx(c.slot, {
            [c.slotActive]: activeSlot === slot,
            [c.slotUnderlay]: fadingSlot === slot && activeSlot !== slot,
        })

    return (
        <div className={c.OpenSeadragonViewer} ref={wrapperRef}>
            <div id="openSeadragon" className={c.OpenSeadragonContainer}>
                <div className={slotClass(0)} data-osd-slot="0">
                    <div ref={slotRefs[0]} className={c.slotInner} />
                </div>
                <div className={slotClass(1)} data-osd-slot="1">
                    <div ref={slotRefs[1]} className={c.slotInner} />
                </div>
            </div>
            <div className={c.uiOverlay}>
                <div className={c.topLeft}>
                    <IconButton
                        id="osd-home"
                        className={clsx(c.button, c.joiner)}
                        title="Home"
                        aria-label="image view home"
                        onClick={() => {
                            const v = getActiveViewer()
                            if (v && v.viewport) {
                                v.viewport.setRotation(0)
                                v.viewport.goHome()
                            }
                        }}
                        size="large"
                    >
                        <HomeIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        id="osd-fullscreen"
                        className={clsx(c.button, c.gap)}
                        title="Fullscreen"
                        aria-label="image view fullscreen"
                        aria-pressed={isFullscreen}
                        onClick={toggleFullscreen}
                        size="large"
                    >
                        <FullscreenIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        id="osd-rotateleft"
                        className={clsx(c.button, c.joiner)}
                        title="Rotate Counter-Clockwise"
                        aria-label="image view rotate counter clockwise"
                        onClick={() => {
                            const v = getActiveViewer()
                            if (v && v.viewport) {
                                v.viewport.setRotation((v.viewport.getRotation() - 90) % 360)
                            }
                        }}
                        size="large"
                    >
                        <RotateLeftIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        id="osd-rotateright"
                        className={c.button}
                        title="Rotate Clockwise"
                        aria-label="image view rotate clockwise"
                        onClick={() => {
                            const v = getActiveViewer()
                            if (v && v.viewport) {
                                v.viewport.setRotation((v.viewport.getRotation() + 90) % 360)
                            }
                        }}
                        size="large"
                    >
                        <RotateRightIcon fontSize="inherit" />
                    </IconButton>
                </div>
                <div className={c.bottomRight}>
                    <IconButton
                        id="osd-zoomin"
                        className={clsx(c.button, c.joiner)}
                        title="Zoom In"
                        aria-label="image view zoom in"
                        onClick={() => {
                            const v = getActiveViewer()
                            if (v && v.viewport) {
                                v.viewport.zoomBy(1.6)
                                v.viewport.applyConstraints()
                            }
                        }}
                        size="large"
                    >
                        <AddIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        id="osd-zoomout"
                        className={c.button}
                        title="Zoom Out"
                        aria-label="image view zoom out"
                        onClick={() => {
                            const v = getActiveViewer()
                            if (v && v.viewport) {
                                v.viewport.zoomBy(1 / 1.6)
                                v.viewport.applyConstraints()
                            }
                        }}
                        size="large"
                    >
                        <RemoveIcon fontSize="inherit" />
                    </IconButton>
                </div>
            </div>
            <div className={c.loadingOverlay}>
                <ViewerLoading hidden={(!imageLoading && !externalLoading) || openFailed} />
            </div>
            <div className={clsx(c.openFailedWrapper, { [c.openFailedShown]: openFailed })}>
                <div className={clsx(c.status, { [c.statusHidden]: !openFailed })}>
                    <Paper className={c.statusPaper} elevation={2}>
                        <div className={c.statusError}>
                            <div className={c.statusErrorTitle}>
                                <Tooltip title={''} arrow placement="left-end">
                                    <ErrorOutlineOutlinedIcon fontSize="large" />
                                </Tooltip>
                                <div>This product doesn't have a browse image.</div>
                            </div>
                            <div className={c.statusErrorMessage}>
                                You can still view the label, download the source product and add it
                                to the cart.
                            </div>
                        </div>
                    </Paper>
                </div>
            </div>
        </div>
    )
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const FEATURE_STROKE_WIDTH = 2
const FEATURE_LABEL_SIZE = 11
const LABEL_CLASS = 'osd-feature-label'
// Labels only earn their space once their box is big enough on screen.
const LABEL_MIN_BOX_PX = 44

/**
 * Draws GeoJSON features as vector outlines on the viewer's SVG overlay
 *
 * @param {Object} overlay - OpenSeadragon SVG overlay
 * @param {Array} features - GeoJSON features, optionally with _color and _label
 */
function drawFeatures(overlay, features) {
    if (!overlay) return

    const node = overlay.node()
    node.innerHTML = ''
    // No features means the overlay is cleared, e.g. leaving the ML tab.
    if (!features) return

    const imageSize = overlay._viewer.world._contentSize

    features.forEach((feature) => {
        const geom = feature.geometry
        if (!geom) return

        // Overlay coordinates are the image's width normalized to 1.
        const points =
            geom.type === 'Polygon'
                ? geom.coordinates[0].map((coord) => [
                      coord[0] / imageSize.x,
                      coord[1] / imageSize.x,
                  ])
                : [
                      [0, 0],
                      [1, 0],
                      [1, imageSize.y / imageSize.x],
                      [0, imageSize.y / imageSize.x],
                  ]

        const polygon = document.createElementNS(SVG_NS, 'polygon')
        polygon.setAttribute('points', points.map((p) => p.join(',')).join(' '))
        polygon.setAttribute('fill', 'transparent')
        polygon.setAttribute('stroke', feature._color)
        // Strokes stay the same thickness on screen at every zoom level.
        polygon.setAttribute('stroke-width', FEATURE_STROKE_WIDTH)
        polygon.setAttribute('vector-effect', 'non-scaling-stroke')
        node.appendChild(polygon)

        if (feature._label == null) return

        const anchorX = Math.min(...points.map((p) => p[0]))
        const anchorY = Math.min(...points.map((p) => p[1]))
        const label = document.createElementNS(SVG_NS, 'text')
        label.setAttribute('class', LABEL_CLASS)
        label.setAttribute('data-x', anchorX)
        label.setAttribute('data-y', anchorY)
        label.setAttribute('data-w', Math.max(...points.map((p) => p[0])) - anchorX)
        label.setAttribute('font-size', FEATURE_LABEL_SIZE)
        label.setAttribute('font-weight', 'bold')
        label.setAttribute('fill', feature._color)
        label.setAttribute('paint-order', 'stroke')
        label.setAttribute('stroke', 'rgba(0,0,0,0.65)')
        label.setAttribute('stroke-width', 3)
        label.setAttribute('vector-effect', 'non-scaling-stroke')
        label.textContent = feature._label
        node.appendChild(label)
    })

    scaleFeatureLabels(overlay)
}

/**
 * Keeps feature labels at a fixed screen size, since the overlay itself scales
 *
 * @param {Object} overlay - OpenSeadragon SVG overlay
 */
function scaleFeatureLabels(overlay) {
    if (!overlay) return
    const node = overlay.node()
    // The overlay's transform carries both zoom and the viewer's rotation.
    const consolidated = node.transform.baseVal.consolidate()
    const m = consolidated ? consolidated.matrix : null
    const scale = m ? Math.sqrt(m.a * m.a + m.b * m.b) : 1
    if (!scale) return

    node.querySelectorAll(`.${LABEL_CLASS}`).forEach((label) => {
        const x = Number(label.getAttribute('data-x'))
        const y = Number(label.getAttribute('data-y'))
        const boxPx = Number(label.getAttribute('data-w')) * scale
        label.setAttribute('display', boxPx < LABEL_MIN_BOX_PX ? 'none' : 'inline')
        label.setAttribute(
            'transform',
            `translate(${x} ${y}) scale(${1 / scale}) translate(0 -4)`
        )
    })
}

OpenSeadragonViewer.propTypes = {
    image: PropTypes.object,
    settings: PropTypes.object,
    features: PropTypes.array,
    loading: PropTypes.bool,
    onOpenFailed: PropTypes.func,
    describedBy: PropTypes.string,
}

export default OpenSeadragonViewer
