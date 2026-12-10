import React, { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import PropTypes from 'prop-types'
import {
    Box,
    Button,
    Slider,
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
    getMapBoundaryFilter,
    hasGeoBounds,
    normalizeGeoState,
} from '../../../../core/geoFilters'
import { setFieldState, setWorkspace } from '../../../../core/redux/actions/actions'

const inputPositions = { north: '1 / 2', west: '2 / 1', east: '2 / 3', south: '3 / 2' }
const coverageAxes = [
    { label: 'Longitude width', edges: ['west', 'east'] },
    { label: 'Latitude height', edges: ['south', 'north'] },
]
const edgeLabel = (edge) => edge[0].toUpperCase() + edge.slice(1)

const CoverageSlider = ({ label, edges, bounds, onChange }) => {
    const [start, end] = edges.map((edge) => bounds[edge])
    const limit = Math.abs(GEO_LIMITS[edges[0]])
    const wrap = start > end
    const thumbs = wrap ? [...edges].reverse() : edges
    const values = thumbs.map((edge) => bounds[edge])
    const size = end - start + (wrap ? 2 * limit : 0)

    return (
        <Box sx={{ px: 2 }}>
            <Slider
                value={values}
                min={-limit}
                max={limit}
                step={0.01}
                disableSwap
                track={wrap ? 'inverted' : 'normal'}
                getAriaLabel={(index) => edgeLabel(thumbs[index])}
                getAriaValueText={(value) => `${value}°`}
                valueLabelDisplay="auto"
                onChange={(_, next, index) => {
                    const fixed = values[1 - index]
                    const moved = next.find((value) => value !== fixed) ?? fixed
                    const bounded = index === 0 ? Math.min(moved, fixed) : Math.max(moved, fixed)
                    if (wrap && bounded === fixed) return
                    onChange(thumbs[index], bounded)
                }}
            />
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="caption">−{limit}°</Typography>
                <Typography variant="caption">
                    {label}: {Number(size.toFixed(2))}°
                </Typography>
                <Typography variant="caption">{limit}°</Typography>
            </Box>
        </Box>
    )
}

CoverageSlider.propTypes = {
    label: PropTypes.string.isRequired,
    edges: PropTypes.arrayOf(PropTypes.string).isRequired,
    bounds: PropTypes.objectOf(PropTypes.number).isRequired,
    onChange: PropTypes.func.isRequired,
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
        getAppConfig().enableMap && getMapBoundaryFilter(mapping)?.facets[0].field === facet.get('field')
    const [draft, setDraft] = useState(() => applied?.toJS() ?? {})
    const [invalidInput, setInvalidInput] = useState({})
    const [sliderBounds, setSliderBounds] = useState(() => getGeoBounds(draft.bounds))

    useEffect(() => {
        setDraft(applied?.toJS() ?? {})
        setInvalidInput({})
        setSliderBounds(getGeoBounds(applied?.get('bounds')?.toJS()))
    }, [applied])

    const state = normalizeGeoState(draft, geoType)
    const invalid = state == null || Object.values(invalidInput).some(Boolean)
    const hasBounds = hasGeoBounds(state?.bounds)
    const hasApplied = hasGeoBounds(applied?.get('bounds')?.toJS())
    const canSearch = !invalid && (hasBounds || hasApplied)
    const relation = draft.relation || 'intersects'
    const update = (next) => dispatch(setFieldState(filterKey, facetId, next))

    const changeBound = (edge, value, valid, fromSlider = false) => {
        const nextInvalid = { ...invalidInput, [edge]: !valid }
        const bounds = { ...draft.bounds, [edge]: value }
        setInvalidInput(nextInvalid)
        setDraft({ ...draft, bounds })

        const { edges } = coverageAxes.find((axis) => axis.edges.includes(edge))
        const axis =
            !edges.some((key) => nextInvalid[key]) &&
            normalizeGeoState(
                {
                    bounds: Object.fromEntries(edges.map((key) => [key, bounds[key]])),
                },
                geoType
            )
        if (axis) {
            const next = getGeoBounds(axis.bounds)
            setSliderBounds((current) => ({
                ...current,
                [edges[0]]: next[edges[0]],
                [edges[1]]: next[edges[1]],
            }))
        } else if (fromSlider) {
            setSliderBounds((current) => ({ ...current, [edge]: value }))
        }
    }

    const clear = () => {
        const empty = normalizeGeoState({}, geoType)
        setDraft(empty)
        setInvalidInput({})
        setSliderBounds(getGeoBounds())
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
                            label={edgeLabel(edge)}
                            value={draft.bounds?.[edge] ?? ''}
                            inputProps={{ min: -limit, max: limit, step: 'any' }}
                            error={!!invalidInput[edge]}
                            onChange={({ target }) =>
                                changeBound(edge, target.value, target.validity.valid)
                            }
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
            {invalid && (
                <Typography variant="caption" color="error" role="alert">
                    Enter coordinates within range. North must not be below South.
                </Typography>
            )}
            <Box sx={{ display: 'grid', gap: 2 }}>
                <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
                    Coverage
                </Typography>
                {coverageAxes.map(({ label, edges }) => (
                    <CoverageSlider
                        key={label}
                        label={label}
                        edges={edges}
                        bounds={sliderBounds}
                        onChange={(edge, value) => changeBound(edge, value, true, true)}
                    />
                ))}
            </Box>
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
