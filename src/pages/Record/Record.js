import React, { useState, useEffect, useMemo } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { useLocation } from 'react-router-dom'
import axios from 'axios'

import LinearProgress from '@mui/material/LinearProgress'
import { makeStyles } from '@mui/styles'

import { searchRecordByURI, setRecordData } from '../../core/redux/actions/actions'
import { AVAILABLE_URI_SIZES, ES_PATHS, domain, endpoints } from '../../core/constants'
import { getIn, getHeader, getPDSUrl } from '../../core/utils'
import { getAppConfig } from '../../core/appConfig'
import { getVersionQuery, getVersionOptions } from '../../core/recordVersions'
import { getResultHitUri } from '../../core/recordResultNav'

import Content from './Content/Content'
import { RecordResultNavProvider } from './Content/ResultNav/ResultNavContext'

const useStyles = makeStyles((theme) => ({
    Record: {
        width: '100%',
        height: '100%',
        position: 'relative',
        color: theme.palette.text.primary,
    },
    loadingBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '3px',
        zIndex: 20,
        pointerEvents: 'none',
    },
}))

const Record = () => {
    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - Record | PDS-IMG`
    }, [])

    const c = useStyles()

    const location = useLocation()
    const dispatch = useDispatch()

    const [versions, setVersions] = useState([])
    const [activeVersion, setActiveVersion] = useState(null)
    const [loading, setLoading] = useState(true)

    const recordData = useSelector((state) => {
        return state.get('recordData')
    }).toJS()
    const results = useSelector((state) => state.get('results'))

    const uri = useMemo(() => new URLSearchParams(location.search).get('uri'), [location.search])

    const previewRecord = useMemo(() => {
        if (!uri || !Array.isArray(results)) {
            return null
        }
        const hit = results.find((h) => getResultHitUri(h) === uri)
        return hit?._source || null
    }, [uri, results])

    const previewThumbUrl = useMemo(() => {
        if (!previewRecord) {
            return null
        }
        const thumbUri = getIn(previewRecord, ES_PATHS.thumb)
        if (!thumbUri) {
            return null
        }
        const releaseId = getIn(previewRecord, ES_PATHS.release_id)
        return getPDSUrl(thumbUri, releaseId, AVAILABLE_URI_SIZES.sm)
    }, [previewRecord])

    const recordMatchesUri =
        !uri ||
        getIn(recordData, ES_PATHS.source) === uri ||
        getIn(recordData, ES_PATHS.uri) === uri
    const transitioning = loading && !recordMatchesUri
    const effectiveRecordData = transitioning ? previewRecord || {} : recordData

    useEffect(() => {
        // On unmount
        return () => {
            dispatch(setRecordData({}))
        }
    }, [])

    // `uri` lives in the query string, so the record refetches when it changes.
    useEffect(() => {
        let cancelled = false
        setLoading(true)
        Promise.resolve(dispatch(searchRecordByURI())).then(() => {
            if (!cancelled) {
                setLoading(false)
            }
        })
        return () => {
            cancelled = true
        }
    }, [location.search])

    // Query for different product versions
    useEffect(() => {
        let cancelled = false
        setVersions([])
        setActiveVersion(null)
        const pds_standard = getIn(recordData, ES_PATHS.pds_standard)

        // Query Versions (Current PDS4 specific)
        if (pds_standard === 'pds4') {
            const lidvid = getIn(recordData, ES_PATHS.pds4_label.lidvid)
            const dsl = getVersionQuery(lidvid, recordData.uri)
            if (dsl) {
                axios
                    .post(`${domain}${endpoints.search}`, dsl, getHeader())
                    .then((response) => {
                        if (cancelled) {
                            return
                        }
                        const nextVersions = getVersionOptions(
                            response?.data?.hits?.hits,
                            lidvid,
                            recordData.uri
                        )
                        const currentVersion = lidvid.split('::')[1]
                        setActiveVersion(
                            nextVersions.findIndex((v) => v.versionRaw === currentVersion)
                        )
                        setVersions(nextVersions)
                    })
                    .catch(() => {
                        if (!cancelled) {
                            setVersions([])
                            setActiveVersion(null)
                        }
                    })
            }
        }
        return () => {
            cancelled = true
        }
    }, [JSON.stringify(recordData)])

    return (
        <div className={c.Record}>
            {loading && (
                <LinearProgress
                    className={c.loadingBar}
                    aria-label="loading record"
                    color="secondary"
                />
            )}
            <RecordResultNavProvider>
                <Content
                    recordData={effectiveRecordData}
                    versions={versions}
                    activeVersion={activeVersion}
                    loading={loading}
                    transitioning={transitioning}
                    previewThumbUrl={previewThumbUrl}
                />
            </RecordResultNavProvider>
        </div>
    )
}

Record.propTypes = {}

export default Record
