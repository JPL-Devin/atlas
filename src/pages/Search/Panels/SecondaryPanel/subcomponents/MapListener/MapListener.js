import React, { useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'

import {
    sAKeys,
    sASubscribe,
    sAUnsubscribe,
} from '../../../../../../core/redux/actions/subscribableActions.js'
import { HASH_PATHS, ES_PATHS, AVAILABLE_URI_SIZES } from '../../../../../../core/constants'
import { getIn, getPDSUrl } from '../../../../../../core/utils'
import {
    isNewTabClick,
    openRecordInNewTab,
} from '../../../../../../components/ContextMenu/ContextMenu'

// Kind of ugly but works
// CartoCosmos MapContainer looks at this too
// (Jokingly, the clusterGroup is "global")
window.clusterGroup = null
window.footprintsLayer = null
window.geoGridLayer = null
const targetPath = ['_source', ...ES_PATHS.target]
const geoLocPath = ['_source', ...ES_PATHS.geo_location]
const geoFptPath = ['_source', ...ES_PATHS.geo_footprint]
const matchesTarget = (result, target) => {
    const value = getIn(result, targetPath)
    const targets = Array.isArray(value) ? value : [value]
    return targets.some((name) => typeof name === 'string' && name.toLowerCase() === target)
}

const previewCaptionHeight = 27
const previewGap = 10
const clamp = (value, min, max) => Math.max(min, Math.min(value, max))

const getPreviewPlacement = (viewport, bounds, anchor) => {
    const candidates = [
        { side: 'above', size: bounds.top - previewGap - previewCaptionHeight },
        { side: 'below', size: viewport.height - bounds.bottom - previewGap - previewCaptionHeight },
        { side: 'left', size: bounds.left - previewGap },
        { side: 'right', size: viewport.width - bounds.right - previewGap },
    ]
    const preferredSize = Math.min(180, viewport.width)
    const { side, size } = candidates.find(({ size }) => size >= preferredSize)
        || candidates.reduce((best, candidate) => candidate.size > best.size ? candidate : best)
    const width = Math.max(0, Math.min(size, preferredSize, viewport.height - previewCaptionHeight))
    const height = width + previewCaptionHeight
    const left = {
        left: bounds.left - previewGap - width,
        right: bounds.right + previewGap,
    }[side] ?? clamp(anchor.x - width / 2, 0, viewport.width - width)
    const top = {
        above: bounds.top - previewGap - height,
        below: bounds.bottom + previewGap,
    }[side] ?? clamp(anchor.y - height / 2, 0, viewport.height - height)
    return { side, width, height, left, top }
}

const MapListener = (props) => {
    const { firstOpen, visible } = props

    const navigate = useNavigate()
    const closePreview = useRef(null)

    const results = useSelector((state) => {
        const r = state.getIn(['results'])
        if (typeof r.toJS === 'function') return r.toJS()
        return r
    })
    const geoGrid = useSelector((state) => {
        return state.getIn(['geoGrid'])
    }).toJS()

    const updateMarker = (result) => {
        if (!window.CartoCosmosMap) return

        if (window.circleMarker) window.CartoCosmosMap.removeLayer(window.circleMarker)
        if (result) {
            const pos = getIn(result, geoLocPath)
            if (pos) {
                let target = window.CartoCosmosMap._target || 'None'
                target = target.toLowerCase()
                if (matchesTarget(result, target)) {
                    const [lng, lat] = pos
                    window.circleMarker = L.circleMarker([lat, lng], {
                        radius: 5,
                        color: 'white',
                        weight: '2',
                        fillColor: '#1c67e3',
                        fillOpacity: 1,
                    })
                    window.CartoCosmosMap.addLayer(window.circleMarker)
                    window.circleMarker.bringToFront()
                }
            }
        }
    }
    const updateClusters = () => {
        // Add cluster results to Map
        if (window.CartoCosmosMap) {
            if (window.clusterGroup != null) window.CartoCosmosMap.removeLayer(window.clusterGroup)
            window.clusterGroup = L.markerClusterGroup({ maxClusterRadius: 40 })
            const icon = L.divIcon({
                className: 'carto-result-div-icon',
                html: "<div style='width:12px;height:12px;border-radius:50%;border: 3px solid black;background:#ffd400;transition:background 0.2s ease-in;' class='marker-pin'></div>",
                iconSize: [12, 12],
                iconAnchor: [6, 6],
            })

            const mapTarget = window.CartoCosmosMap._target.toLowerCase()
            results.forEach((r) => {
                const pos = getIn(r, geoLocPath)
                if (pos && matchesTarget(r, mapTarget)) {
                    const [lng, lat] = pos
                    const marker = L.marker([lat, lng], { icon: icon })
                        .on('click', handleClick)
                        .on('add', bindMiddleClick)
                        .on('mouseover', handleHover)
                    marker.data = r
                    window.clusterGroup.addLayer(marker)
                }
            })
            if (window.clusterGroupOn === true)
                window.CartoCosmosMap.addLayer(window.clusterGroup)
        }
    }
    const updateFootprints = () => {
        if (window.CartoCosmosMap) {
            if (window.footprintsLayer != null)
                window.CartoCosmosMap.removeLayer(window.footprintsLayer)

            const geojson = {
                type: 'FeatureCollection',
                features: [],
            }
            const mapTarget = window.CartoCosmosMap._target.toLowerCase()
            results.forEach((r) => {
                const fpt = getIn(r, geoFptPath)
                if (fpt && matchesTarget(r, mapTarget)) {
                    geojson.features.push({
                        type: 'Feature',
                        properties: {
                            uri: getIn(r._source, ES_PATHS.source),
                            gather: {
                                pds_archive: {
                                    file_name: getIn(r._source, ES_PATHS.file_name),
                                    related: { browse: { uri: getIn(r._source, ES_PATHS.thumb) } },
                                },
                            },
                        },
                        geometry: {
                            type: 'Polygon',
                            coordinates: fpt.coordinates,
                        },
                    })
                }
            })

            let leafletLayerObject = {
                style: function (feature) {
                    return {
                        color: '#f64137',
                        weight: '2',
                        fillColor: 'black',
                        fillOpacity: 0.05,
                    }
                },
                onEachFeature: function (feature, layer) {
                    layer.on('mouseover', handleHover)
                    layer.on('click', handleClick)
                    layer.on('add', bindMiddleClick)
                },
            }

            window.footprintsLayer = L.geoJson(geojson, leafletLayerObject)

            if (window.footprintsLayerOn === true)
                window.CartoCosmosMap.addLayer(window.footprintsLayer)
        }
    }

    const updateGeoGrid = () => {
        // Add geo grid to Map
        if (window.CartoCosmosMap && geoGrid) {
            if (window.geoGridLayer != null) window.CartoCosmosMap.removeLayer(window.geoGridLayer)

            const geojson = {
                type: 'FeatureCollection',
                features: [],
            }
            let maxCount = 0
            geoGrid.forEach((g) => {
                if (g.doc_count > maxCount && g.key[0] != 's') maxCount = g.doc_count
            })
            geoGrid.forEach((g) => {
                // bbox is [minlat, minlon, maxlat, maxlon]
                geojson.features.push({
                    type: 'Feature',
                    properties: { count: g.doc_count, percent: g.doc_count / maxCount },
                    geometry: {
                        type: 'Polygon',
                        coordinates: [
                            [
                                [g.bbox[1], g.bbox[2]],
                                [g.bbox[3], g.bbox[2]],
                                [g.bbox[3], g.bbox[0]],
                                [g.bbox[1], g.bbox[0]],
                            ],
                        ],
                    },
                })
            })

            let leafletLayerObject = {
                style: function (feature) {
                    return {
                        color: '#f64137',
                        weight: '0',
                        fillColor: 'black',
                        fillOpacity: feature.properties.percent,
                    }
                },
                onEachFeature: function (feature, layer) {
                    layer.bindTooltip(String(feature.properties.count), {
                        sticky: true,
                        direction: 'right',
                        offset: [20, 0],
                    })
                    layer.on('tooltipopen', () => layer.setStyle({ weight: '2' }))
                    layer.on('tooltipclose', () => layer.setStyle({ weight: '0' }))
                },
            }

            window.geoGridLayer = L.geoJson(geojson, leafletLayerObject)

            if (window.geoGridLayerOn === true) window.CartoCosmosMap.addLayer(window.geoGridLayer)
        }
    }

    // Leaflet only emits 'click'; middle-clicks arrive as DOM 'auxclick' on the layer element
    const bindMiddleClick = (e) => {
        const layer = e.target
        const el = layer.getElement && layer.getElement()
        if (!el || el._atlasAuxBound) return
        el._atlasAuxBound = true
        el.addEventListener('auxclick', (ev) => {
            if (ev.button !== 1) return
            ev.preventDefault()
            const s = layer.data
                ? getIn(layer, 'data._source')
                : getIn(layer, 'feature.properties')
            openRecordInNewTab(getIn(s, ES_PATHS.source))
        })
    }

    const handleClick = (e) => {
        const s = e.target.data
            ? getIn(e.target, 'data._source')
            : getIn(e.target, 'feature.properties')
        const uri = getIn(s, ES_PATHS.source)
        if (isNewTabClick(e.originalEvent)) {
            openRecordInNewTab(uri)
            return
        }
        setTimeout(() => {
            navigate(`${HASH_PATHS.record}?uri=${uri}`, {
                state: { recordSource: 'search' },
            })
        }, 200)
    }
    const handleHover = (e) => {
        const map = window.CartoCosmosMap
        if (!map || e.originalEvent?.buttons || map.dragging?.moving()) return

        closePreview.current?.()

        const layer = e.target
        const element = layer.getElement()
        const pin = element?.querySelector('.marker-pin')
        if (pin) pin.style.background = 'red'
        else layer.setStyle({ fillOpacity: 0.15, weight: '3' })
        const s = layer.data ? getIn(layer, 'data._source') : getIn(layer, 'feature.properties')
        const release_id = getIn(s, ES_PATHS.release_id)
        const thumb_id = getIn(s, ES_PATHS.thumb)
        const imgURL = getPDSUrl(thumb_id, release_id, AVAILABLE_URI_SIZES.sm)

        const container = map.getContainer()
        const viewport = container.getBoundingClientRect()
        const rect = (pin || element)?.getBoundingClientRect()
        const anchor = pin ? {
            x: rect.left + rect.width / 2 - viewport.left,
            y: rect.top + rect.height / 2 - viewport.top,
        } : e.containerPoint
        const anchorBounds = { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y }
        const bounds = rect ? {
            left: rect.left - viewport.left,
            right: rect.right - viewport.left,
            top: rect.top - viewport.top,
            bottom: rect.bottom - viewport.top,
        } : anchorBounds
        let placement = getPreviewPlacement(viewport, bounds, anchor)
        if (!pin && placement.width === 0) placement = getPreviewPlacement(viewport, anchorBounds, anchor)
        const { side, width, height, left, top } = placement

        const hoverInfo = document.createElement('div')
        hoverInfo.id = '_MapListener_hover_info'

        const hoverInfoImg = document.createElement('img')
        hoverInfoImg.src = imgURL
        hoverInfoImg.width = width
        hoverInfoImg.height = width
        hoverInfoImg.style.objectFit = 'contain'
        hoverInfo.appendChild(hoverInfoImg)

        const hoverInfoDiv = document.createElement('div')
        hoverInfoDiv.style.padding = '4px 8px'
        hoverInfoDiv.style.textAlign = 'center'
        hoverInfoDiv.style.overflow = 'hidden'
        hoverInfoDiv.style.textOverflow = 'ellipsis'
        hoverInfoDiv.textContent = getIn(s, ES_PATHS.file_name)
        hoverInfo.appendChild(hoverInfoDiv)

        hoverInfo.style.position = 'absolute'
        hoverInfo.style.width = `${width}px`
        hoverInfo.style.height = `${height}px`
        hoverInfo.style.display = 'flex'
        hoverInfo.style.flexFlow = 'column'
        hoverInfo.style.background = '#000000'
        hoverInfo.style.color = '#fdfdfd'
        hoverInfo.style.fontSize = '16px'
        hoverInfo.style.boxShadow = '0px 2px 2px 0px rgba(0,0,0,0.2)'
        hoverInfo.style.borderRadius = '2px'
        hoverInfo.style.zIndex = 9001
        hoverInfo.style.pointerEvents = 'none'
        hoverInfo.style.left = `${left}px`
        hoverInfo.style.top = `${top}px`

        const caret = document.createElement('div')
        const caretSize = 6
        caret.style.position = 'absolute'
        const edge = { above: 'top', below: 'bottom', left: 'left', right: 'right' }[side]
        caret.style[edge] = '100%'
        caret.style.setProperty(`border-${edge}`, `${caretSize}px solid #000`)
        if (side === 'above' || side === 'below') {
            caret.style.left = `${clamp(anchor.x - left, caretSize, width - caretSize)}px`
            caret.style.transform = 'translateX(-50%)'
            caret.style.borderLeft = caret.style.borderRight = `${caretSize}px solid transparent`
        } else {
            caret.style.top = `${clamp(anchor.y - top, caretSize, height - caretSize)}px`
            caret.style.transform = 'translateY(-50%)'
            caret.style.borderTop = caret.style.borderBottom = `${caretSize}px solid transparent`
        }
        hoverInfo.appendChild(caret)
        container.appendChild(hoverInfo)

        const dismiss = () => {
            layer.off('mouseout remove', dismiss)
            map.off('zoomstart movestart', dismiss)
            hoverInfo.remove()
            if (pin) pin.style.background = '#ffd400'
            else layer.setStyle({ fillOpacity: 0.05, weight: '2' })
            closePreview.current = null
        }
        closePreview.current = dismiss
        layer.on('mouseout remove', dismiss)
        map.on('zoomstart movestart', dismiss)
    }

    useEffect(() => {
        sASubscribe(sAKeys.HOVERED_RESULT, 'MapListener_Hover', updateMarker)
        sASubscribe(sAKeys.MAP_READY, 'MapListener_MapReady', () => {
            closePreview.current?.()
            updateClusters()
            updateFootprints()
            updateGeoGrid()
        })
        return () => {
            sAUnsubscribe('MapListener_Hover')
            sAUnsubscribe('MapListener_MapReady')
        }
    })

    useEffect(() => {
        if (!firstOpen) return
        updateClusters()
        updateFootprints()
    }, [results, firstOpen])
    useEffect(() => {
        if (firstOpen) updateGeoGrid()
    }, [geoGrid, firstOpen])
    useEffect(() => {
        if (!visible) {
            closePreview.current?.()
            window.geoGridLayer?.eachLayer((layer) => layer.closeTooltip())
        }
    }, [visible])
    useEffect(() => () => closePreview.current?.(), [])

    return null
}

MapListener.propTypes = {
    visible: PropTypes.bool,
}

export default MapListener
