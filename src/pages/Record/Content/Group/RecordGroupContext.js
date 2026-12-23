import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import PropTypes from 'prop-types'
import axios from 'axios'

import { ES_PATHS, HASH_PATHS, domain, endpoints } from '../../../../core/constants'
import { getHeader, getIn } from '../../../../core/utils'
import {
    addToCart,
    setRecordViewTab,
    setSnackBarText,
} from '../../../../core/redux/actions/actions'
import {
    buildCartPayload,
    getAvailableEyes,
    getAvailableGeometries,
    getGroupQuery,
    getRecordGroupId,
    normalizeGroupHits,
    normalizeGroupSource,
} from '../../../../core/recordGroups'

const RecordGroupContext = createContext(null)

export const useRecordGroup = () => useContext(RecordGroupContext)

export const RecordGroupProvider = ({ recordData, children }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const location = useLocation()

    const groupId = getRecordGroupId(recordData)
    const currentUri = getIn(recordData, ES_PATHS.uri) || null

    const [groupCache, setGroupCache] = useState({})
    const cachedEntry = groupId ? groupCache[groupId] || null : null

    useEffect(() => {
        if (!groupId || cachedEntry) {
            return undefined
        }

        const controller = new AbortController()
        const dsl = getGroupQuery(groupId)
        axios
            .post(`${domain}${endpoints.search}`, dsl, {
                ...getHeader(),
                signal: controller.signal,
            })
            .then((response) => {
                if (controller.signal.aborted) {
                    return
                }
                const hits = response?.data?.hits?.hits || []
                const rawTotal = response?.data?.hits?.total
                const totalHits =
                    typeof rawTotal === 'number'
                        ? rawTotal
                        : typeof rawTotal?.value === 'number'
                          ? rawTotal.value
                          : hits.length
                const items = normalizeGroupHits(hits)
                setGroupCache((prev) => ({
                    ...prev,
                    [groupId]: {
                        items,
                        totalHits: Math.max(totalHits, items.length),
                        error: null,
                    },
                }))
            })
            .catch((err) => {
                if (
                    controller.signal.aborted ||
                    axios.isCancel?.(err) ||
                    err?.name === 'CanceledError'
                ) {
                    return
                }
                setGroupCache((prev) => ({
                    ...prev,
                    [groupId]: {
                        items: [],
                        totalHits: 0,
                        error: 'Could not load related group products.',
                    },
                }))
            })

        return () => {
            controller.abort()
        }
    }, [groupId, cachedEntry])

    const loading = Boolean(groupId && !cachedEntry)
    const error = cachedEntry?.error || null

    const items = useMemo(() => {
        const base = cachedEntry?.items || []
        if (!groupId || !base.length) {
            return base
        }
        const current = normalizeGroupSource(recordData)
        if (current && !base.some((item) => item.uri === current.uri)) {
            return [current, ...base]
        }
        return base
    }, [cachedEntry, groupId, recordData])

    const totalHits = Math.max(cachedEntry?.totalHits || 0, items.length)

    const cartIm = useSelector((s) => s.get('cart'))
    const cartUris = useMemo(() => {
        const set = new Set()
        const list = cartIm?.toJS ? cartIm.toJS() : cartIm
        if (Array.isArray(list)) {
            for (const entry of list) {
                if (entry?.type === 'image' && entry?.item?.uri) {
                    set.add(entry.item.uri)
                }
            }
        }
        return set
    }, [cartIm])

    const currentItem = useMemo(() => {
        if (currentUri) {
            const match = items.find((item) => item.uri === currentUri)
            if (match) {
                return match
            }
        }
        return normalizeGroupSource(recordData)
    }, [items, currentUri, recordData])

    const availableEyes = useMemo(() => getAvailableEyes(items), [items])
    const availableGeometries = useMemo(() => getAvailableGeometries(items), [items])

    const hasGroup = Boolean(groupId) && (loading || items.length > 1)

    const switchProduct = useCallback(
        (targetUri) => {
            if (!targetUri || targetUri === currentUri) {
                return
            }
            const nextState = {
                ...(location.state || {}),
                searchHitUri: location.state?.searchHitUri || currentUri,
            }
            navigate(`${HASH_PATHS.record}?uri=${encodeURIComponent(targetUri)}`, {
                replace: true,
                state: nextState,
            })
        },
        [currentUri, location.state, navigate]
    )

    const openGroupTab = useCallback(() => {
        dispatch(setRecordViewTab('product group'))
    }, [dispatch])

    const addItemsToCart = useCallback(
        (targetItems) => {
            const list = Array.isArray(targetItems) ? targetItems : [targetItems]
            const fresh = list.filter((item) => item?.uri && !cartUris.has(item.uri))
            if (fresh.length === 0) {
                dispatch(setSnackBarText('Already in Cart!', 'info'))
                return 0
            }
            fresh.forEach((item) => {
                dispatch(addToCart('image', buildCartPayload(item)))
            })
            dispatch(
                setSnackBarText(
                    fresh.length === 1
                        ? 'Added to Cart!'
                        : `Added ${fresh.length} products to Cart!`,
                    'success'
                )
            )
            return fresh.length
        },
        [cartUris, dispatch]
    )

    const value = useMemo(
        () => ({
            groupId,
            items,
            totalHits,
            loading,
            error,
            hasGroup,
            currentUri,
            currentItem,
            availableEyes,
            availableGeometries,
            cartUris,
            switchProduct,
            openGroupTab,
            addItemsToCart,
        }),
        [
            groupId,
            items,
            totalHits,
            loading,
            error,
            hasGroup,
            currentUri,
            currentItem,
            availableEyes,
            availableGeometries,
            cartUris,
            switchProduct,
            openGroupTab,
            addItemsToCart,
        ]
    )

    return <RecordGroupContext.Provider value={value}>{children}</RecordGroupContext.Provider>
}

RecordGroupProvider.propTypes = {
    recordData: PropTypes.object.isRequired,
    children: PropTypes.node.isRequired,
}

export default RecordGroupContext
