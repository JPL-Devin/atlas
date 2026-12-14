import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export const useSearchUrl = (desiredUrl) => {
    const location = useLocation()
    const navigate = useNavigate()
    const search = new URL(desiredUrl, window.location.href).search

    useEffect(() => {
        if (location.search !== search) {
            const state = location.state?.fromHome || location.state?.cartSearch
                ? { ...location.state, searchEntryKey: location.state.searchEntryKey ?? location.key }
                : location.state
            navigate({ search }, { replace: true, state })
        }
    }, [location.key, location.search, location.state, navigate, search])
}
