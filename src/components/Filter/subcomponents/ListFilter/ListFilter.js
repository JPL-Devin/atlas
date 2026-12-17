import React from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { makeStyles } from '@mui/styles'
import PropTypes from 'prop-types'

import clsx from 'clsx'

import Checkbox from '@mui/material/Checkbox'
import Skeleton from '@mui/material/Skeleton'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'

import { setFieldState } from '../../../../core/redux/actions/actions.js'
import { getDisplayName, getShortDisplayName, facetsStatuses } from '../../../../core/constants.js'
import { getIn } from '../../../../core/utils.js'
import { getAppInstanceKey } from '../../../../core/appConfig.js'
import { getSharedMissionKey } from '../../../../config/recordDetail'
import { getInstrumentInfos } from '../../../../core/instruments.js'
import { InstrumentTooltip } from '../../../InstrumentBlurb/InstrumentBlurb.js'

const useStyles = makeStyles((theme) => ({
    ListFilter: {
        flex: '1',
    },
    list: {
        padding: 0, //Since the parent is already padded
        margin: 0,
        listStyleType: 'none',
    },
    listItem: {
        'padding': `0px ${theme.spacing(2)}`,
        'display': 'flex',
        'alignItems': 'center',
        'height': '24px',
        'lineHeight': '24px',
        'cursor': 'pointer',
        'transition': 'background 0.2s ease-out, opacity 0.4s ease-out',
        'textOverflow': 'ellipsis',
        'whiteSpace': 'nowrap',
        'overflow': 'hidden',
        '&:hover': {
            background: theme.palette.swatches.grey.grey150,
        },
        '&:hover $infoButton, &:focus-within $infoButton': {
            opacity: 1,
        },
    },
    infoButton: {
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '20px',
        height: '20px',
        marginLeft: '2px',
        padding: 0,
        border: 'none',
        background: 'transparent',
        borderRadius: '50%',
        color: theme.palette.swatches.grey.grey400,
        cursor: 'help',
        opacity: 0,
        transition: 'opacity 0.15s ease, color 0.15s ease',
        '&:hover, &:focus-visible': {
            opacity: 1,
            color: theme.palette.swatches.blue.blue700,
            outline: 'none',
        },
        '@media (hover: none)': {
            opacity: 0.65,
        },
    },
    listStale: {
        opacity: 0.5,
        transition: 'opacity 0.2s ease-out',
    },
    placeholderItem: {
        padding: `0px ${theme.spacing(2)}`,
        display: 'flex',
        alignItems: 'center',
        gap: theme.spacing(1),
        height: '24px',
    },
    placeholderText: {
        flex: 1,
    },
    listItemZero: {
        opacity: 0.4,
    },
    checkbox: {
        borderRadius: 0,
    },
    label: {
        display: 'flex',
        flex: 1,
        minWidth: 0,
        lineHeight: '26px',
        marginLeft: '8px',
    },
    name: {
        flex: 1,
        minWidth: 0,
        overflow: 'hidden',
        padding: '0px 2px',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
    },
    count: {
        flexShrink: 0,
        padding: '0px 2px',
        fontSize: 12,
        color: theme.palette.swatches.grey.grey400,
    },
    noData: {
        width: '100%',
        padding: '4px 0px',
        fontSize: '13px',
        color: theme.palette.swatches.grey.grey600,
        textAlign: 'center',
    },
    moreResults: {
        textAlign: 'center',
        background: theme.palette.swatches.red.red500,
        color: theme.palette.swatches.grey.grey100,
        padding: '4px 0px',
    },
}))

// Shown while a filter's first values load
const PLACEHOLDER_WIDTHS = ['60%', '45%', '70%', '50%', '40%']

const ListFilter = (props) => {
    const { filterKey, facetId } = props
    const c = useStyles()

    const dispatch = useDispatch()
    let facet = useSelector((state) => {
        return state.getIn(['activeFilters', filterKey, 'facets', facetId])
    })
    facet = facet ? facet.toJS() : {}
    const facetsStatus = useSelector((state) => state.getIn(['facetsStatus', filterKey]))

    const isInstrumentFilter = filterKey === 'gather.common.instrument'
    const missionFacets = useSelector((state) =>
        isInstrumentFilter ? state.getIn(['activeFilters', 'gather.common.mission', 'facets']) : null
    )
    const selectedMissions = React.useMemo(() => {
        if (!isInstrumentFilter || !missionFacets) {
            return []
        }
        const list = missionFacets.toJS ? missionFacets.toJS() : missionFacets
        const instanceKey = getAppInstanceKey()
        const active = []
        ;(Array.isArray(list) ? list : []).forEach((f) => {
            const stateObj = f?.state || {}
            Object.keys(stateObj).forEach((k) => {
                if (stateObj[k]) {
                    active.push(getSharedMissionKey(k, instanceKey))
                }
            })
        })
        return active
    }, [isInstrumentFilter, missionFacets])

    const visibleFields = facet.fields || []
    // Values from a previous search are shown dimmed until this search's counts arrive
    const isStale = facetsStatus == null || facetsStatus === facetsStatuses.LOADING

    let emptyMessage = null
    if (facetsStatus === facetsStatuses.LOADED || facetsStatus === facetsStatuses.TIMED_OUT) {
        emptyMessage = facet.fields?.length
            ? 'No values match the current search.'
            : 'No values available for this filter.'
    }

    return (
        <div className={c.ListFilter}>
            <ul className={clsx(c.list, { [c.listStale]: isStale && visibleFields.length > 0 })}>
                {visibleFields.length > 0
                    ? visibleFields.map((field, idx) => {
                          const long = getDisplayName(field.key)
                          const short = getShortDisplayName(field.key)
                          const instrumentInfos = isInstrumentFilter
                              ? getInstrumentInfos(
                                    field.key,
                                    selectedMissions.length ? selectedMissions : null
                                )
                              : []
                          return (
                              <li
                                  className={clsx(c.listItem, {
                                      [c.listItemZero]: field.doc_count === 0,
                                  })}
                                  key={idx}
                                  onClick={() => {
                                      dispatch(
                                          setFieldState(filterKey, facetId, {
                                              [field.key]: !getIn(
                                                  facet,
                                                  ['state', field.key],
                                                  false
                                              ),
                                          })
                                      )
                                  }}
                              >
                                  <Checkbox
                                      className={c.checkbox}
                                      color="default"
                                      checked={getIn(facet, ['state', field.key], false)}
                                      size="small"
                                      title="Select"
                                      aria-label="select"
                                  />
                                  <span className={c.label}>
                                      <div className={c.name} title={long}>
                                          {short}
                                      </div>
                                      <div className={c.count}>({field.doc_count})</div>
                                  </span>
                                  {instrumentInfos.length > 0 && (
                                      <InstrumentTooltip
                                          infos={instrumentInfos}
                                          showMission={selectedMissions.length === 0}
                                          placement="right"
                                          enterDelay={120}
                                      >
                                          <button
                                              type="button"
                                              className={c.infoButton}
                                              aria-label={`About ${short}`}
                                              onClick={(e) => e.stopPropagation()}
                                          >
                                              <InfoOutlinedIcon style={{ fontSize: 14 }} />
                                          </button>
                                      </InstrumentTooltip>
                                  )}
                              </li>
                          )
                      })
                    : facetsStatus === facetsStatuses.LOADING
                      ? PLACEHOLDER_WIDTHS.map((width, idx) => (
                            <li className={c.placeholderItem} key={idx} aria-hidden="true">
                                <Skeleton variant="rectangular" width={18} height={18} />
                                <Skeleton className={c.placeholderText} sx={{ maxWidth: width }} />
                                <Skeleton width={24} />
                            </li>
                        ))
                      : emptyMessage && <li className={c.noData}>{emptyMessage}</li>}
                {facet?.fields?.length >= 500 && (
                    <li className={c.moreResults}>Only showing the first 500 results.</li>
                )}
            </ul>
        </div>
    )
}

ListFilter.propTypes = {
    filterKey: PropTypes.string.isRequired,
    facetId: PropTypes.number.isRequired,
}

export default ListFilter
