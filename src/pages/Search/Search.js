import React, { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'

import useMediaQuery from '@mui/material/useMediaQuery'
import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'

import FiltersPanel from './Panels/FiltersPanel/FiltersPanel'
import ResultsPanel from './Panels/ResultsPanel/ResultsPanel'

import AddFilterModal from './Modals/AddFilterModal/AddFilterModal'
import FilterHelpModal from './Modals/FilterHelpModal/FilterHelpModal'
import EditColumnsModal from './Modals/EditColumnsModal/EditColumnsModal'
import AdvancedFilterModal from './Modals/AdvancedFilterModal/AdvancedFilterModal'
import AdvancedFilterReturnModal from './Modals/AdvancedFilterReturnModal/AdvancedFilterReturnModal'

import { getAppConfig } from '../../core/appConfig'
import { initializeSearchEntry } from '../../core/redux/actions/actions'
import { getSortURLParams, removeComments } from '../../core/utils'
import { PRESET_PARAM } from '../../config/filterPresets'
import { getSearchURL } from './Panels/FiltersPanel/subcomponents/FilterList/FilterList'

const useStyles = makeStyles((theme) => ({
    Search: {
        width: '100%',
        height: '100%',
        display: 'flex',
        minWidth: 0,
        overflow: 'hidden',
        color: theme.palette.text.primary,
    },
    mainWorkspace: {
        padding: 0,
        height: '100%',
        position: 'relative',
    },
    workspace: {
        display: 'flex',
        flex: 1,
        minWidth: 0,
        overflow: 'hidden',
    },
}))

const Search = () => {
    const location = useLocation()
    const navigate = useNavigate()
    const dispatch = useDispatch()
    const mappingReady = useSelector((state) => Boolean(state.getIn(['mappings', 'atlas'])?.groups))
    const initializedEntry = useSelector((state) => state.get('initializedSearchEntry'))
    const presetId = useSelector((state) => state.get('searchPresetId'))
    const filterType = useSelector((state) => state.getIn(['filterType']))
    const activeFilters = useSelector((state) => state.getIn(['activeFilters'])).toJS()
    const advancedFilters = useSelector((state) => state.getIn(['advancedFilters']))
    const resultSorting = useSelector((state) => state.getIn(['resultSorting'])).toJS()
    const isInitialSortSync = useRef(true)
    const [entry] = useState(() => ({
        key: location.state?.searchEntryKey ?? location.key,
        query: Object.fromEntries(new URLSearchParams(location.search)),
        fromHome: location.state?.fromHome === true,
        cartSearch: location.state?.cartSearch,
    }))
    const ready = initializedEntry != null && (!(entry.fromHome || entry.cartSearch) || initializedEntry === entry.key)

    useEffect(() => {
        if (mappingReady && !ready) {
            dispatch(initializeSearchEntry(entry))
        }
    }, [dispatch, entry, mappingReady, ready])

    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - Search | PDS-IMG`
    }, [])

    // Keep sort params in sync even when FiltersPanel is unmounted (e.g. mobile results view)
    useEffect(() => {
        if (isInitialSortSync.current) {
            isInitialSortSync.current = false
            return
        }
        if (!ready) {
            return
        }
        const desiredSearchUrl =
            filterType === 'advanced'
                ? `?${[`_adv=${encodeURIComponent(removeComments(advancedFilters))}`]
                      .concat(presetId ? [`${PRESET_PARAM}=${encodeURIComponent(presetId)}`] : [])
                      .concat(getSortURLParams(resultSorting))
                      .join('&')}`
                : getSearchURL(activeFilters, presetId, resultSorting)
        const search = new URL(desiredSearchUrl, window.location.href).search
        if (location.search !== search) {
            const state = location.state?.fromHome
                ? { ...location.state, searchEntryKey: location.state.searchEntryKey ?? location.key }
                : location.state
            navigate({ search }, { replace: true, state })
        }
    }, [resultSorting.field, resultSorting.direction])

    const c = useStyles()

    const theme = useTheme()
    const isMobile = useMediaQuery(theme.breakpoints.down('md'))

    return (
        <div className={c.Search}>
            <div className={`${c.mainWorkspace} ${c.workspace}`}>
                <FiltersPanel mobile={isMobile} ready={ready} />
                <ResultsPanel mobile={isMobile} />
            </div>
            <AddFilterModal />
            <FilterHelpModal />
            <EditColumnsModal />
            <AdvancedFilterModal />
            <AdvancedFilterReturnModal />
        </div>
    )
}

Search.propTypes = {}

export default Search
