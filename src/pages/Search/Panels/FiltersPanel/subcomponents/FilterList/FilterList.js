import React from 'react'
import { useSelector, useDispatch } from 'react-redux'

import Filter from '../../../../../../components/Filter/Filter'
import { HASH_PATHS } from '../../../../../../core/constants'
import { getSortURLParams } from '../../../../../../core/utils'
import { encodeGeoState } from '../../../../../../core/geoFilters'
import { FILENAME_REGEX_PARAM_SUFFIX } from '../../../../../../core/filenameSearch'
import { setExpandedFilter } from '../../../../../../core/redux/actions/actions'
import { getFilterPreset, PRESET_PARAM } from '../../../../../../config/filterPresets'
import { getFilterDisplayGroups } from '../../../../../../facets/filterDisplayOrder'
import { useSearchUrl } from '../../../../useSearchUrl'
import { makeStyles } from '@mui/styles'

const useStyles = makeStyles((theme) => ({
    FilterList: {
        height: '100%',
        transition: 'width 0.4s ease-out',
    },
    groupHeader: {
        padding: '5px 16px 5px',
        fontSize: '11px',
        fontWeight: 700,
        lineHeight: '13px',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey300}`,
        color: theme.palette.swatches.blue.blue900,
        background: theme.palette.swatches.grey.grey150,
    },
}))

const GROUP_DISPLAY_NAMES = {
    common: 'Common',
    archive: 'Archive',
    machine_learning: 'Machine Learning',
    ancillary: 'Ancillary',
    time: 'Time',
    flyby_missions: 'Flyby Missions',
    pds_archive: 'PDS Archive',
    pds4_label: 'PDS4 Label',
    pds3_label: 'PDS3 Label',
}

export const getSearchURL = (activeFilters, presetId, resultSorting) => {
    const params = presetId ? [`${PRESET_PARAM}=${encodeURIComponent(presetId)}`] : []
    Object.keys(activeFilters).forEach((filter) => {
        let values = []
        let extraParams = []
        if (activeFilters[filter].facets) {
            activeFilters[filter].facets.forEach((f, idx) => {
                switch (f.type) {
                    case 'geo_bounds': {
                        const value = encodeGeoState(f.state)
                        if (value) {
                            values.push(value)
                        }
                        break
                    }
                    case 'query_string':
                        if (f.state && f.state.input) {
                            values.push(encodeURIComponent(f.state.input))
                            if (f.state.regex) {
                                extraParams.push(`${filter}${FILENAME_REGEX_PARAM_SUFFIX}=true`)
                            }
                        }
                        break
                    case 'text':
                        if (f.state && (f.state.input || f.state.text))
                            values.push(encodeURIComponent(f.state.input || f.state.text))
                        break
                    case 'keyword':
                        if (f.state) {
                            Object.keys(f.state).forEach((s) => {
                                if (f.state[s] === true) values.push(encodeURIComponent(s))
                            })
                            if (f.state.__filter) {
                                params.push(
                                    `${filter}__filter=${encodeURIComponent(f.state.__filter)}`
                                )
                            }
                        }
                        break
                    case 'input_range':
                    case 'slider_range':
                        if (
                            f.state &&
                            f.state.range &&
                            Array.isArray(f.state.range) &&
                            (f.state.range[0] != null || f.state.range[1] != null)
                        ) {
                            const min = f.state.range[0] != null ? f.state.range[0] : ''
                            const max = f.state.range[1] != null ? f.state.range[1] : ''
                            values.push(`${encodeURIComponent(min)}_to_${encodeURIComponent(max)}`)
                        }
                        break
                    case 'date_range':
                        if (
                            f.state &&
                            f.state.daterange &&
                            (f.state.daterange.start || f.state.daterange.end)
                        ) {
                            const start = f.state.daterange.start || ''
                            const end = f.state.daterange.end || ''
                            values.push(`${encodeURIComponent(start)}_to_${encodeURIComponent(end)}`)
                        }
                        break
                    default:
                        break
                }
            })
        }
        if (values.length > 0) {
            params.push(`${filter}=${values.join(',')}`)
        }
        if (extraParams.length > 0) {
            params.push(...extraParams)
        }
    })
    params.push(...getSortURLParams(resultSorting))
    let paramString = ''
    if (params.length > 0) {
        paramString = `?${params.join('&')}`
    }
    return HASH_PATHS.search + paramString
}

const FilterList = (props) => {
    const c = useStyles()

    const dispatch = useDispatch()
    const presetId = useSelector((state) => state.get('searchPresetId'))
    const expandedFilter = useSelector((state) => state.get('expandedFilter'))
    const activeFilters = useSelector((state) => {
        return state.getIn(['activeFilters'])
    }).toJS()
    const resultSorting = useSelector((state) => {
        return state.getIn(['resultSorting'])
    }).toJS()
    useSearchUrl(getSearchURL(activeFilters, presetId, resultSorting))

    const fixedQuery = getFilterPreset(presetId)?.query || {}
    const visibleKeys = Object.keys(activeFilters).filter((key) => !Object.hasOwn(fixedQuery, key))
    const groups = getFilterDisplayGroups(visibleKeys, (key) => activeFilters[key].order)

    const renderFilter = (filterKey, idx) => (
        <Filter
            key={filterKey}
            filterKey={filterKey}
            filter={activeFilters[filterKey]}
            expanded={expandedFilter === filterKey}
            onExpand={() => {
                dispatch(setExpandedFilter(expandedFilter === filterKey ? null : filterKey))
            }}
        />
    )

    return (
        <div className={c.FilterList}>
            {groups.map(([group, keys]) => group === null ? renderFilter('_text') : (
                <div key={group}>
                    <div className={c.groupHeader}>
                        {GROUP_DISPLAY_NAMES[group] ?? group.replace(/_/g, ' ')}
                    </div>
                    {keys.map(renderFilter)}
                </div>
            ))}
        </div>
    )
}

FilterList.propTypes = {}

export default FilterList
