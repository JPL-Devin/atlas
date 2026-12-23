import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import PropTypes from 'prop-types'

import { HASH_PATHS } from '../../../../core/constants'
import { prefetchRecord } from '../../../../core/recordCache'
import {
    search,
    setLastViewedRecordUri,
    setResultViewIndex,
    setSnackBarText,
} from '../../../../core/redux/actions/actions'
import {
    openRecordInNewTab,
    recordPageUrl,
} from '../../../../components/ContextMenu/ContextMenu'
import {
    RECORD_SOURCES,
    computeResultNavState,
    getResultHitUri,
    resolveRecordSource,
    shouldIgnoreArrowKey,
} from '../../../../core/recordResultNav'

const ResultNavContext = createContext(null)

export const useRecordResultNav = () => useContext(ResultNavContext)

export const RecordResultNavProvider = ({ children }) => {
    const location = useLocation()
    const navigate = useNavigate()
    const dispatch = useDispatch()

    const results = useSelector((state) => state.get('results'))
    const pagingIm = useSelector((state) => state.get('resultsPaging'))
    const resultsStatus = useSelector((state) => state.getIn(['resultsStatus', 'status']))

    const paging = useMemo(() => (pagingIm?.toJS ? pagingIm.toJS() : pagingIm), [pagingIm])

    const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search])
    const uri = searchParams.get('uri')
    const searchHitUri = location.state?.searchHitUri || null
    const navUri = useMemo(() => {
        if (!uri || !Array.isArray(results)) {
            return uri
        }
        if (results.some((hit) => getResultHitUri(hit) === uri)) {
            return uri
        }
        return searchHitUri || uri
    }, [uri, searchHitUri, results])

    const source = resolveRecordSource({
        locationState: location.state,
        searchParams,
        historyIdx: window.history.state?.idx ?? 0,
    })

    const [pendingStep, setPendingStep] = useState(null)
    const pendingStepRef = useRef(null)
    pendingStepRef.current = pendingStep
    const navSeqRef = useRef(0)
    const handledStepRef = useRef(null)
    const pendingFetchStartedRef = useRef(false)

    useEffect(() => {
        return () => {
            const popup = pendingStepRef.current?.popup
            if (popup && !popup.closed) {
                popup.close()
            }
        }
    }, [])

    const isPendingForUri = pendingStep != null && pendingStep.fromUri === uri
    const isResultsFetching = resultsStatus === 'loading' || resultsStatus === 'searching'
    const targetHit = useMemo(() => {
        if (!isPendingForUri || !Array.isArray(results)) {
            return null
        }
        return results.find((hit) => hit?.result_key === pendingStep.targetGlobalIndex) || null
    }, [isPendingForUri, results, pendingStep])

    const isPendingActive = isPendingForUri && !targetHit && isResultsFetching

    const navState = useMemo(
        () =>
            computeResultNavState({
                source,
                uri: navUri,
                results,
                paging,
                pendingDirection: isPendingActive ? pendingStep.direction : null,
            }),
        [source, navUri, results, paging, isPendingActive, pendingStep]
    )

    // Keep Search's scroll-restore index and last-viewed highlight synced with the active record.
    useEffect(() => {
        if (source === RECORD_SOURCES.SEARCH && navUri && navState.index >= 0) {
            dispatch(setLastViewedRecordUri(navUri))
            setResultViewIndex(navState.index)
        }
    }, [dispatch, source, navUri, navState.index])

    // Quietly prefetch adjacent search results + browse images after the active record settles.
    const nextUri = navState.next?.uri || null
    const prevUri = navState.prev?.uri || null
    useEffect(() => {
        if (source !== RECORD_SOURCES.SEARCH || !uri) {
            return
        }
        let aborts = []
        const timer = setTimeout(() => {
            if (nextUri) {
                aborts.push(prefetchRecord(nextUri))
            }
            if (prevUri) {
                aborts.push(prefetchRecord(prevUri))
            }
        }, 250)
        return () => {
            clearTimeout(timer)
            aborts.forEach((abort) => abort())
        }
    }, [source, uri, nextUri, prevUri])

    // Advance once a page-boundary search fetch lands (or notify on error).
    useEffect(() => {
        if (!pendingStep) {
            pendingFetchStartedRef.current = false
            return
        }
        if (!isPendingForUri) {
            if (pendingStep.popup && !pendingStep.popup.closed) {
                pendingStep.popup.close()
            }
            setPendingStep(null)
            return
        }
        if (handledStepRef.current === pendingStep) {
            return
        }
        if (isResultsFetching) {
            pendingFetchStartedRef.current = true
        }
        if (targetHit) {
            handledStepRef.current = pendingStep
            const targetUri = getResultHitUri(targetHit)
            if (targetUri) {
                if (pendingStep.newTab) {
                    if (pendingStep.popup && !pendingStep.popup.closed) {
                        pendingStep.popup.location.replace(recordPageUrl(targetUri))
                    } else {
                        openRecordInNewTab(targetUri)
                    }
                    setPendingStep(null)
                    return
                }
                navSeqRef.current += 1
                navigate(`${HASH_PATHS.record}?uri=${targetUri}`, {
                    replace: true,
                    state: {
                        recordSource: RECORD_SOURCES.SEARCH,
                        navDirection: pendingStep.direction,
                        navSeq: navSeqRef.current,
                    },
                })
            } else if (pendingStep.popup && !pendingStep.popup.closed) {
                pendingStep.popup.close()
                setPendingStep(null)
            }
            return
        }
        if (resultsStatus === 'error') {
            handledStepRef.current = pendingStep
            if (pendingStep.popup && !pendingStep.popup.closed) {
                pendingStep.popup.close()
            }
            setPendingStep(null)
            dispatch(setSnackBarText('Could not load additional search results.', 'error'))
            return
        }
        if (pendingFetchStartedRef.current && !isResultsFetching) {
            handledStepRef.current = pendingStep
            if (pendingStep.popup && !pendingStep.popup.closed) {
                pendingStep.popup.close()
            }
            setPendingStep(null)
        }
    }, [isPendingForUri, isResultsFetching, targetHit, resultsStatus, pendingStep, navigate, dispatch])

    const stepTo = useCallback(
        (direction, state, { newTab = false } = {}) => {
            const openPendingPopup = () => {
                if (!newTab) {
                    return null
                }
                const popup = window.open('', '_blank')
                if (popup) {
                    popup.opener = null
                }
                return popup
            }

            if (direction === 'prev') {
                if (!state.canPrev) {
                    return
                }
                if (state.prev?.uri) {
                    if (newTab) {
                        openRecordInNewTab(state.prev.uri)
                        return
                    }
                    navSeqRef.current += 1
                    navigate(`${HASH_PATHS.record}?uri=${state.prev.uri}`, {
                        replace: true,
                        state: {
                            recordSource: RECORD_SOURCES.SEARCH,
                            navDirection: 'prev',
                            navSeq: navSeqRef.current,
                        },
                    })
                    return
                }
                if (state.needsPrevPage && state.prevPage != null) {
                    setPendingStep({
                        direction: 'prev',
                        targetGlobalIndex: state.globalIndex - 1,
                        fromUri: new URLSearchParams(window.location.search).get('uri'),
                        newTab,
                        popup: openPendingPopup(),
                    })
                    if (resultsStatus !== 'loading' && resultsStatus !== 'searching') {
                        dispatch(search(state.prevPage))
                    }
                }
                return
            }

            if (!state.canNext) {
                return
            }
            if (state.next?.uri) {
                if (newTab) {
                    openRecordInNewTab(state.next.uri)
                    return
                }
                navSeqRef.current += 1
                navigate(`${HASH_PATHS.record}?uri=${state.next.uri}`, {
                    replace: true,
                    state: {
                        recordSource: RECORD_SOURCES.SEARCH,
                        navDirection: 'next',
                        navSeq: navSeqRef.current,
                    },
                })
                return
            }
            if (state.needsNextPage && state.nextPage != null) {
                setPendingStep({
                    direction: 'next',
                    targetGlobalIndex: state.globalIndex + 1,
                    fromUri: new URLSearchParams(window.location.search).get('uri'),
                    newTab,
                    popup: openPendingPopup(),
                })
                if (resultsStatus !== 'loading' && resultsStatus !== 'searching') {
                    dispatch(search(state.nextPage))
                }
            }
        },
        [navigate, dispatch, resultsStatus]
    )

    const goPrev = useCallback(
        (options) => {
            stepTo('prev', navState, options)
        },
        [stepTo, navState]
    )

    const goNext = useCallback(
        (options) => {
            stepTo('next', navState, options)
        },
        [stepTo, navState]
    )

    const goBack = useCallback(() => {
        if (!navState.backLink) {
            return
        }
        if (navState.backLink.target === 'history') {
            navigate(-1)
            return
        }
        if ((window.history.state?.idx ?? 0) > 0) {
            navigate(-1)
        } else {
            navigate(HASH_PATHS.search)
        }
    }, [navState.backLink, navigate])

    // Read live window.location.search on keydown so rapid ArrowLeft/ArrowRight presses
    // never act on a pre-commit URI before React finishes re-rendering.
    const liveContextRef = useRef({
        source,
        results,
        paging,
        searchHitUri,
        pendingDirection: null,
        stepTo,
    })
    useLayoutEffect(() => {
        liveContextRef.current = {
            source,
            results,
            paging,
            searchHitUri,
            pendingDirection: isPendingActive ? pendingStep.direction : null,
            stepTo,
        }
    })

    // Left / Right arrow keys step through results (capture phase so focused viewer doesn't swallow them).
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') {
                return
            }
            if (shouldIgnoreArrowKey(e)) {
                return
            }
            const ctx = liveContextRef.current
            const liveUrlUri = new URLSearchParams(window.location.search).get('uri')
            const liveUri =
                Array.isArray(ctx.results) &&
                ctx.results.some((hit) => getResultHitUri(hit) === liveUrlUri)
                    ? liveUrlUri
                    : ctx.searchHitUri || liveUrlUri
            const liveNav = computeResultNavState({
                source: ctx.source,
                uri: liveUri,
                results: ctx.results,
                paging: ctx.paging,
                pendingDirection: ctx.pendingDirection,
            })
            if (e.key === 'ArrowLeft' && liveNav.canPrev) {
                e.preventDefault()
                e.stopPropagation()
                ctx.stepTo('prev', liveNav)
            } else if (e.key === 'ArrowRight' && liveNav.canNext) {
                e.preventDefault()
                e.stopPropagation()
                ctx.stepTo('next', liveNav)
            }
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => {
            window.removeEventListener('keydown', onKeyDown, true)
        }
    }, [])

    const lastDirection = location.state?.navDirection || null
    const navSeq = location.state?.navSeq || 0

    const value = useMemo(
        () => ({
            ...navState,
            lastDirection,
            navSeq,
            goPrev,
            goNext,
            goBack,
        }),
        [navState, lastDirection, navSeq, goPrev, goNext, goBack]
    )

    return <ResultNavContext.Provider value={value}>{children}</ResultNavContext.Provider>
}

RecordResultNavProvider.propTypes = {
    children: PropTypes.node,
}

export default RecordResultNavProvider
