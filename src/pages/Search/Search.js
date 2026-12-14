import React, { useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import Url from 'url-parse'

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
import { HASH_PATHS, URL_SORT_PARAMS } from '../../core/constants'
import { getSortURLParams } from '../../core/utils'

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
    const navigate = useNavigate()
    const resultSorting = useSelector((state) => state.getIn(['resultSorting'])).toJS()
    const isInitialSortSync = useRef(true)

    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - Search | PDS-IMG`
    }, [])

    // Keep sort params in sync even when FiltersPanel is unmounted (e.g. mobile results view)
    useEffect(() => {
        if (isInitialSortSync.current) {
            isInitialSortSync.current = false
            return
        }
        const currentURL = new Url(window.location)
        const existingParams = window.location.search
            ? window.location.search
                  .slice(1)
                  .split('&')
                  .filter(
                      (p) =>
                          p !== '' &&
                          !p.startsWith(`${URL_SORT_PARAMS.field}=`) &&
                          !p.startsWith(`${URL_SORT_PARAMS.direction}=`)
                  )
            : []
        const params = existingParams.concat(getSortURLParams(resultSorting))
        const desiredSearchUrl =
            HASH_PATHS.search + (params.length > 0 ? `?${params.join('&')}` : '')
        if (currentURL.pathname + currentURL.query !== desiredSearchUrl) {
            navigate(desiredSearchUrl, { replace: true })
        }
    }, [resultSorting.field, resultSorting.direction])

    const c = useStyles()

    const theme = useTheme()
    const isMobile = useMediaQuery(theme.breakpoints.down('md'))

    return (
        <div className={c.Search}>
            <div className={`${c.mainWorkspace} ${c.workspace}`}>
                <FiltersPanel mobile={isMobile} />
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
