import React, { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import PropTypes from 'prop-types'
import {
    Box,
    Button,
    FormControlLabel,
    Switch,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
    useMediaQuery,
    useTheme,
} from '@mui/material'

import { getAppConfig } from '../../../../core/appConfig'
import {
    GEO_LIMITS,
    GEO_RELATIONS,
    getGeoBounds,
    getMapBoundaryFacet,
    hasGeoBounds,
    normalizeGeoState,
} from '../../../../core/geoFilters'
import { setFieldState, setWorkspace } from '../../../../core/redux/actions/actions'

const inputPositions = { north: '1 / 2', west: '2 / 1', east: '2 / 3', south: '3 / 2' }

const CoverageBar = ({ label, start, end, limit, wrap }) => {
    const toPercent = (value) => ((value + limit) * 100) / (2 * limit)
    const segments = wrap
        ? [
              [start, limit],
              [-limit, end],
          ]
        : [[start, end]]
    const size = end - start + (wrap ? 2 * limit : 0)

    return (
        <Box sx={{ display: 'grid', gap: 1 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="caption">−{limit}°</Typography>
                <Typography variant="caption">
                    {label}: {Number(size.toFixed(2))}°
                </Typography>
                <Typography variant="caption">{limit}°</Typography>
            </Box>
            <Box
                aria-hidden="true"
                sx={{
                    position: 'relative',
                    bgcolor: 'action.selected',
                    height: 8,
                    borderRadius: '4px',
                }}
            >
                {segments.map(([from, to]) => (
                    <Box
                        key={from}
                        sx={{
                            position: 'absolute',
                            bgcolor: 'accent.main',
                            height: '100%',
                            borderRadius: 'inherit',
                            left: `${toPercent(from)}%`,
                            width: `${toPercent(to) - toPercent(from)}%`,
                        }}
                    />
                ))}
            </Box>
        </Box>
    )
}

CoverageBar.propTypes = {
    label: PropTypes.string.isRequired,
    start: PropTypes.number.isRequired,
    end: PropTypes.number.isRequired,
    limit: PropTypes.number.isRequired,
    wrap: PropTypes.bool,
}

const GeoBoundsFilter = ({ filterKey, facetId }) => {
    const dispatch = useDispatch()
    const theme = useTheme()
    const mobile = useMediaQuery(theme.breakpoints.down('md'))
    const workspace = useSelector((state) => state.getIn(['workspace', 'main']))
    const mapping = useSelector((state) => state.getIn(['mappings', 'atlas']))
    const facet = useSelector((state) =>
        state.getIn(['activeFilters', filterKey, 'facets', facetId])
    )
    const applied = facet.get('state')
    const geoType = facet.get('geoType')
    const isFootprint = geoType === 'geo_shape'
    const canDraw =
        getAppConfig().enableMap && getMapBoundaryFacet(mapping)?.field === facet.get('field')
    const [draft, setDraft] = useState(() => applied?.toJS() ?? {})
    const [invalidInput, setInvalidInput] = useState({})

    useEffect(() => {
        setDraft(applied?.toJS() ?? {})
        setInvalidInput({})
    }, [applied])

    const state = normalizeGeoState(draft, geoType)
    const invalid = state == null || Object.values(invalidInput).some(Boolean)
    const hasBounds = hasGeoBounds(state?.bounds)
    const hasApplied = hasGeoBounds(applied?.get('bounds')?.toJS()) || applied?.get('exists')
    const canSearch = !invalid && (hasBounds || state?.exists || hasApplied)
    const { west, south, east, north } = getGeoBounds(state?.bounds)
    const relation = draft.relation || 'intersects'
    const update = (next) => dispatch(setFieldState(filterKey, facetId, next))

    const clear = () => {
        const empty = normalizeGeoState({}, geoType)
        setDraft(empty)
        setInvalidInput({})
        if (hasApplied) {
            update(empty)
        }
    }

    const openMap = () =>
        dispatch(
            setWorkspace({
                ...workspace.toJS(),
                ...(mobile ? { mobileMap: true, mobileFilters: false } : { resultsView: 'Map' }),
            })
        )

    return (
        <Box
            component="form"
            sx={{ display: 'grid', gap: 3, px: 4, py: 2 }}
            onSubmit={(event) => {
                event.preventDefault()
                if (canSearch) update(state)
            }}
        >
            {isFootprint && (
                <Box sx={{ display: 'grid', gap: 2 }}>
                    <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
                        Footprint must
                    </Typography>
                    <ToggleButtonGroup
                        exclusive
                        fullWidth
                        size="small"
                        aria-label="Footprint must"
                        value={relation}
                        onChange={(event, value) =>
                            value && setDraft({ ...draft, relation: value })
                        }
                        sx={{
                            '& .MuiToggleButton-root': {
                                textTransform: 'none',
                                fontSize: 11,
                                lineHeight: 1.25,
                                px: 1,
                                py: 2,
                            },
                        }}
                    >
                        {Object.entries(GEO_RELATIONS).map(([value, { label }]) => (
                            <ToggleButton key={value} value={value}>
                                {label}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                    <Typography variant="caption" color="text.primary" sx={{ opacity: 0.7 }}>
                        {GEO_RELATIONS[relation].hint}
                    </Typography>
                </Box>
            )}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    columnGap: 3,
                    rowGap: 3,
                    pt: 1,
                    alignItems: 'center',
                }}
            >
                {Object.entries(inputPositions).map(([edge, gridArea]) => {
                    const limit = Math.abs(GEO_LIMITS[edge])
                    return (
                        <TextField
                            key={edge}
                            sx={{ gridArea, minWidth: 0 }}
                            size="small"
                            type="number"
                            label={edge[0].toUpperCase() + edge.slice(1)}
                            value={draft.bounds?.[edge] ?? ''}
                            inputProps={{ min: -limit, max: limit, step: 'any' }}
                            error={!!invalidInput[edge]}
                            onChange={({ target }) => {
                                const { value, validity } = target
                                setInvalidInput({ ...invalidInput, [edge]: !validity.valid })
                                setDraft({ ...draft, bounds: { ...draft.bounds, [edge]: value } })
                            }}
                        />
                    )
                })}
                <Typography
                    variant="caption"
                    color="text.primary"
                    sx={{ gridArea: '2 / 2', textAlign: 'center', lineHeight: 1.5, opacity: 0.7 }}
                >
                    Lat ±90°
                    <br />
                    Lon ±180°
                </Typography>
            </Box>
            {invalid ? (
                <Typography variant="caption" color="error" role="alert">
                    Enter coordinates within range. North must not be below South.
                </Typography>
            ) : (
                <Box sx={{ display: 'grid', gap: 2 }}>
                    <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
                        Coverage
                    </Typography>
                    <CoverageBar
                        label="Longitude width"
                        start={west}
                        end={east}
                        limit={180}
                        wrap={west > east}
                    />
                    <CoverageBar label="Latitude height" start={south} end={north} limit={90} />
                </Box>
            )}
            {isFootprint && (
                <FormControlLabel
                    sx={{ m: 0, gap: 2 }}
                    control={
                        <Switch
                            size="small"
                            checked={!!draft.exists}
                            sx={{
                                '& .MuiSwitch-switchBase:not(.Mui-checked)': {
                                    color: 'swatches.grey.grey500',
                                },
                            }}
                            onChange={(event) => {
                                setDraft({ ...draft, exists: event.target.checked })
                            }}
                        />
                    }
                    label={
                        <Typography variant="caption">
                            Only records that have a footprint
                        </Typography>
                    }
                />
            )}
            {canDraw && (
                <Box
                    sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 1,
                        px: 3,
                        py: 2,
                        bgcolor: 'action.hover',
                        borderRadius: 1,
                        borderLeft: '2px solid',
                        borderColor: 'accent.main',
                    }}
                >
                    <Typography variant="caption">Or draw it on the map</Typography>
                    <Button
                        size="small"
                        onClick={openMap}
                        sx={{ textTransform: 'none', color: 'accent.main', fontWeight: 600 }}
                    >
                        Open Map panel →
                    </Button>
                </Box>
            )}
            <Box sx={{ mt: 1, display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                <Button
                    size="small"
                    variant="contained"
                    onClick={clear}
                    sx={{
                        'bgcolor': 'swatches.grey.grey500',
                        '&:hover': { bgcolor: 'swatches.red.red500' },
                    }}
                >
                    Clear
                </Button>
                <Button type="submit" size="small" variant="contained" disabled={!canSearch}>
                    Search
                </Button>
            </Box>
        </Box>
    )
}

GeoBoundsFilter.propTypes = {
    filterKey: PropTypes.string.isRequired,
    facetId: PropTypes.number.isRequired,
}

export default GeoBoundsFilter
