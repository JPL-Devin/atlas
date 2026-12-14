import React, { useId, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useDispatch, useSelector } from 'react-redux'
import {
    Box, Button, IconButton, Tooltip,
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import RefreshIcon from '@mui/icons-material/Refresh'

import { getFilterPreset, getFilterPresets } from '../../../../config/filterPresets'
import PresetPicker from './PresetPicker'
import { getAppConfig } from '../../../../core/appConfig'
import { getPresetFilterKeys, getPresetPreview, makePresetFilters, sameFilterLayout } from '../../../../core/searchPresetState'
import { changeSearchPreset, resetFilters } from '../../../../core/redux/actions/actions'

export const PresetReset = ({ disabled }) => {
    const dispatch = useDispatch()
    const resetTitle = useSelector((state) => {
        const id = state.get('searchPresetId')
        if (state.get('filterType') !== 'basic') {
            return 'Restore default filters and values'
        }
        if (!id) {
            return getFilterPreset('all') ? `Restore standard ${getAppConfig().appTitle} filters and default values` : 'Restore default filters and values'
        }
        return state.get('searchPresetEntry')?.presetId === id
            ? 'Restore preset filters and starting values' : 'Restore preset filters and default values'
    })

    return (
        <Tooltip title={resetTitle} describeChild arrow>
            <span>
                <IconButton
                    aria-label="reset filters" disabled={disabled}
                    onClick={() => dispatch(resetFilters())}
                    sx={{ ml: 0.5, color: '#656666', '& svg': { fontSize: 18, transform: 'rotateY(180deg)' } }}
                >
                    <RefreshIcon />
                </IconButton>
            </span>
        </Tooltip>
    )
}

PresetReset.propTypes = {
    disabled: PropTypes.bool,
}

export const PresetIndicator = () => {
    const dispatch = useDispatch()
    const presetId = useSelector((state) => state.get('searchPresetId'))
    const mapping = useSelector((state) => state.getIn(['mappings', 'atlas']))
    const active = useSelector((state) => state.get('activeFilters'))
    const retainedKeys = useSelector((state) => state.get('searchPresetRetainedKeys'))
    const pickerId = useId()
    const presetRow = useRef(null)
    const [anchor, setAnchor] = useState(null)
    const presets = getFilterPresets()
    const preset = getFilterPreset(presetId)
    const { presetPickerMode, presetPickerLabel } = getAppConfig()
    const simple = presetPickerMode === 'simple'
    if (!presets.length) {
        return null
    }

    const current = active.toJS()
    const modified = preset && !sameFilterLayout(current, makePresetFilters(mapping, preset),
        [...(retainedKeys || []), ...Object.keys(preset.query || {})])
    const activeId = presetId || 'all'
    const name = preset?.label || presetPickerLabel
    const getPreview = (item) => getPresetPreview(current, makePresetFilters(mapping, item), item.id === activeId)

    return (
        <>
            <Box ref={presetRow} role="group" aria-label="Filter preset" sx={{ px: 3, pb: 2, minWidth: 0 }}>
                <Button fullWidth size="small" variant="outlined"
                    onClick={() => setAnchor(presetRow.current)} aria-haspopup="dialog"
                    aria-label={preset ? `${simple ? 'Mission' : 'Filter'} preset: ${name}${modified ? ' (modified)' : ''}, change` : undefined}
                    aria-expanded={Boolean(anchor)} aria-controls={anchor ? pickerId : undefined}
                    sx={{
                        minWidth: 0, minHeight: { xs: 42, md: 34 }, gap: 1.5, px: 2,
                        borderColor: '#81a5dd', borderRadius: 1,
                        justifyContent: 'space-between', textAlign: 'left', textTransform: 'none',
                        fontSize: 13, fontWeight: 700, color: '#1559bf',
                        bgcolor: anchor ? '#dae9ff' : '#fff',
                        '&:hover': { bgcolor: '#e1edfc' },
                        '&.Mui-focusVisible': { outline: '2px solid #1559bf', outlineOffset: '-2px' },
                    }}
                >
                    <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                        <Box component="span">{name}</Box>
                        {modified && <>{' '}<Box component="span" sx={{ color: '#725013', fontSize: 11, fontWeight: 500 }}>(modified)</Box></>}
                    </Box>
                    <ExpandMoreIcon sx={{ fontSize: 16, flexShrink: 0 }} />
                </Button>
            </Box>
            {anchor && <PresetPicker id={pickerId} anchor={anchor} presets={presets} activeId={activeId}
                simple={simple} getPreview={getPreview}
                onClose={() => setAnchor(null)}
                onApply={(item, clearKeys) => {
                    setAnchor(null)
                    if (item.id !== activeId) {
                        dispatch(changeSearchPreset(item.id, { clearKeys }))
                    }
                }}
            />}
        </>
    )
}

export const usePresetFilterKeys = () => {
    const id = useSelector((state) => state.get('searchPresetId'))
    const preset = getFilterPreset(id)
    return { preset, keys: getPresetFilterKeys(preset) }
}
