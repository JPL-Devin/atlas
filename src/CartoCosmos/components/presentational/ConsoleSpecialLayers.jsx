import React, { useEffect, useState } from 'react'
import clsx from 'clsx'
import { useSelector } from 'react-redux'

import { makeStyles } from '@mui/styles'

import Tooltip from '@mui/material/Tooltip'

import GpsOnIcon from '@mui/icons-material/GpsNotFixed'
import GpsOffIcon from '@mui/icons-material/GpsOff'
import PanoramaVerticalIcon from '@mui/icons-material/PanoramaVertical';
import MobileOffIcon from '@mui/icons-material/MobileOff';
import GridOnIcon from '@mui/icons-material/GridOn'
import GridOffIcon from '@mui/icons-material/GridOff'

/**
 * Controls css styling for this component using js to css
 */
const useStyles = makeStyles((theme) => ({
    root: {
        'top': '10px',
        'right': '56px',
        'display': 'flex',
        'zIndex': 500,
        'position': 'absolute',
        '& > button': {
            width: '36px',
            height: '36px',
            display: 'grid',
            placeItems: 'center',
            padding: 0,
            boxSizing: 'border-box',
            color: '#fdfdfd',
            background: '#000000',
            border: '1px solid #232323',
            transition: 'all 0.2s ease-in-out',
            '& > svg': {
                pointerEvents: 'none',
            },
        },
        '& > button:hover': {
            cursor: 'pointer',
            background: '#222',
        },
        '& > button:first-child': {
            borderTopLeftRadius: '2px',
            borderBottomLeftRadius: '2px',
        },
        '& > button:last-child': {
            borderTopRightRadius: '2px',
            borderBottomRightRadius: '2px',
        },
    },
    off: {
        color: '#cccccc !important',
    },
}))

/**
 * Component used only in this file, passed in to the Tooltip to
 * determine which tooltip to use if north polar projection is disabled
 *
 * @component
 *
 */

/**
 * Main component that displays the console's projection buttons and handles
 * user click events.
 *
 * @component
 */
export default function ConsoleSpecialButtons() {
    const c = useStyles()

    const mapVisible = useSelector((state) => state.get('mapVisible'))
    const [tooltip, setTooltip] = useState(null)
    const [useClusters, setUseClusters] = useState(false)
    const [useFootprints, setUseFootprints] = useState(false)
    const [useGrid, setUseGrid] = useState(false)

    useEffect(() => () => {
        window.clusterGroupOn = false
        window.footprintsLayerOn = false
        window.geoGridLayerOn = false
    }, [])

    useEffect(() => {
        if (!mapVisible) setTooltip(null)
    }, [mapVisible])

    const renderToggle = (layerKey, label, title, enabled, setEnabled, icon) => {
        const toggle = () => {
            setTooltip(null)
            const next = !enabled
            window[`${layerKey}On`] = next
            setEnabled(next)
            const layer = window[layerKey]
            const map = window.CartoCosmosMap
            if (layer && map) {
                if (next) map.addLayer(layer)
                else map.removeLayer(layer)
            }
        }
        return (
            <Tooltip
                title={title}
                arrow
                placement="bottom-end"
                disableInteractive
                open={mapVisible && tooltip === layerKey}
                onOpen={() => setTooltip(layerKey)}
                onClose={() => setTooltip((current) => current === layerKey ? null : current)}
            >
                <button
                    type="button"
                    aria-label={label}
                    aria-pressed={enabled}
                    onClick={toggle}
                    className={clsx({ [c.off]: !enabled })}
                >
                    {icon}
                </button>
            </Tooltip>
        )
    }

    return (
        <div className={c.root}>
            {renderToggle('clusterGroup', 'Plot centers', 'Plotted imagery centers from the results panel.',
                useClusters, setUseClusters, useClusters ? <GpsOnIcon /> : <GpsOffIcon />)}
            {renderToggle('footprintsLayer', 'Plot footprints', 'Plotted imagery footprints from the results panel.',
                useFootprints, setUseFootprints, useFootprints ? <PanoramaVerticalIcon /> : <MobileOffIcon />)}
            {renderToggle('geoGridLayer', 'Plot center heatmap', 'A heatmap of all query result center points.',
                useGrid, setUseGrid, useGrid ? <GridOnIcon /> : <GridOffIcon />)}
        </div>
    )
}
