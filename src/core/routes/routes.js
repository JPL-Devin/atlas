import React, { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'

import Topbar from '../../components/Topbar'
import SnackBar from '../../components/SnackBar/SnackBar'

import Search from '../../pages/Search/Search'
import Home from '../../pages/Home/Home'
import Record from '../../pages/Record/Record'
import FileExplorer from '../../pages/FileExplorer/FileExplorer'
import RegexSearch from '../../pages/RegexSearch/RegexSearch'
import Cart from '../../pages/Cart/Cart'
import Error404 from '../../components/Error404/Error404'

import InformationModal from '../../pages/Search/Modals/InformationModal/InformationModal'

import { getPublicUrl } from '../runtimeConfig'
import { HASH_PATHS } from '../constants'
import { getAppConfig } from '../appConfig'
import { loadMappings } from '../redux/actions/actions.js'

import './routes.css'

export const AppRoutes = () => {
    const dispatch = useDispatch()
    const publicUrl = getPublicUrl()

    // On first load, grab all the atlas index mappings
    useEffect(() => {
        dispatch(loadMappings('atlas'))
    }, [])

    return (
        <div className="Routes">
            <Router
                basename={publicUrl}
                future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            >
                <div className="routeMain">
                    <a className="routeSkipLink" href="#atlas-main">Skip to main content</a>
                    <Topbar />
                    <main className="routeContent" id="atlas-main" tabIndex={-1}>
                        <Routes>
                            <Route path="/" element={<Home />} />
                            <Route path="/search" element={<Search />} />
                            <Route path="/record" element={<Record />} />
                            {getAppConfig().enableCart && (
                                <Route path="/cart" element={<Cart />} />
                            )}
                            {getAppConfig().enableArchiveExplorer && (
                                <>
                                    <Route path="/archive-explorer" element={<FileExplorer />} />
                                    <Route path={HASH_PATHS.regex} element={<RegexSearch />} />
                                </>
                            )}
                            <Route path="*" element={<Error404 />} />
                        </Routes>
                    </main>
                </div>
            </Router>
            <InformationModal />
            <SnackBar />
        </div>
    )
}
