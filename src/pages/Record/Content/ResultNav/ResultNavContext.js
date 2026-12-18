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

    const source = resolveRecordSource({
        locationState: location.state,
        searchParams,
        historyIdx: window.history.state?.idx ?? 0,
    })

    const [pendingStep, setPendingStep] = useState(null)
    const navSeqRef = useRef(0)
    const reportedErrorStepRef = useRef(null)

    const isPendingForUri = pendingStep != null && pendingStep.fromUri === uri
    const targetHit = useMemo(() => {
        if (!isPendingForUri || !Array.isArray(results)) {
            return null
        }
        return results.find((hit) => hit?.result_key === pendingStep.targetGlobalIndex) || null
    }, [isPendingForUri, results, pendingStep])

    const isPendingActive =
        isPendingForUri &&
        !targetHit &&
        resultsStatus !== 'error' &&
        resultsStatus !== 'none'

    const navState = useMemo(
        () =>
            computeResultNavState({
                source,
                uri,
                results,
                paging,
                pendingDirection: isPendingActive ? pendingStep.direction : null,
            }),
        [source, uri, results, paging, isPendingActive, pendingStep]
    )

    // Keep Search's scroll-restore index and last-viewed highlight synced with the active record.
    useEffect(() => {
        if (source === RECORD_SOURCES.SEARCH && uri) {
            dispatch(setLastViewedRecordUri(uri))
            if (navState.index >= 0) {
                setResultViewIndex(navState.index)
            }
        }
    }, [dispatch, source, uri, navState.index])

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
        if (!isPendingForUri) {
            return
        }
        if (targetHit) {
            const targetUri = getResultHitUri(targetHit)
            setPendingStep(null)
            if (targetUri) {
                navSeqRef.current += 1
                navigate(`${HASH_PATHS.record}?uri=${targetUri}`, {
                    replace: true,
                    state: {
                        recordSource: RECORD_SOURCES.SEARCH,
                        navDirection: pendingStep.direction,
                        navSeq: navSeqRef.current,
                    },
                })
            }
            return
        }
        if (resultsStatus === 'error' && reportedErrorStepRef.current !== pendingStep) {
            reportedErrorStepRef.current = pendingStep
            setPendingStep(null)
            dispatch(setSnackBarText('Could not load additional search results.', 'error'))
        }
    }, [isPendingForUri, targetHit, resultsStatus, pendingStep, navigate, dispatch])

    const stepTo = useCallback(
        (direction, state) => {
            if (direction === 'prev') {
                if (!state.canPrev) {
                    return
                }
                if (state.prev?.uri) {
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
                })
                if (resultsStatus !== 'loading' && resultsStatus !== 'searching') {
                    dispatch(search(state.nextPage))
                }
            }
        },
        [navigate, dispatch, resultsStatus]
    )

    const goPrev = useCallback(() => {
        stepTo('prev', navState)
    }, [stepTo, navState])

    const goNext = useCallback(() => {
        stepTo('next', navState)
    }, [stepTo, navState])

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
        pendingDirection: null,
        stepTo,
    })
    useLayoutEffect(() => {
        liveContextRef.current = {
            source,
            results,
            paging,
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
            const liveUri = new URLSearchParams(window.location.search).get('uri')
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
