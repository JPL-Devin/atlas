import React, { useState, useEffect, useMemo } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { useLocation } from 'react-router-dom'
import axios from 'axios'

import { makeStyles } from '@mui/styles'

import { searchRecordByURI, setRecordData } from '../../core/redux/actions/actions'
import { ES_PATHS, domain, endpoints } from '../../core/constants'
import { getIn, getHeader } from '../../core/utils'
import { getAppConfig } from '../../core/appConfig'
import { getVersionQuery, getVersionOptions } from '../../core/recordVersions'
import { getResultHitUri } from '../../core/recordResultNav'

import Content from './Content/Content'
import { RecordResultNavProvider } from './Content/ResultNav/ResultNavContext'
import { RecordGroupProvider } from './Content/Group/RecordGroupContext'

const useStyles = makeStyles((theme) => ({
    Record: {
        width: '100%',
        height: '100%',
        color: theme.palette.text.primary,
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
    const [loadFailed, setLoadFailed] = useState(false)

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

    const recordMatchesUri =
        !uri ||
        getIn(recordData, ES_PATHS.source) === uri ||
        getIn(recordData, ES_PATHS.uri) === uri
    const transitioning = loading && !recordMatchesUri
    // A failed load leaves the previous record in the store; it must not be shown or acted on.
    const failed = !loading && loadFailed
    const effectiveRecordData = transitioning ? previewRecord || {} : failed ? {} : recordData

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
        setLoadFailed(false)
        Promise.resolve(dispatch(searchRecordByURI(uri))).then((result) => {
            if (!cancelled) {
                setLoadFailed(result?.error === true)
                setLoading(false)
            }
        })
        return () => {
            cancelled = true
        }
    }, [uri])

    // Query for different product versions
    useEffect(() => {
        const controller = new AbortController()
        setVersions([])
        setActiveVersion(null)
        const pds_standard = getIn(recordData, ES_PATHS.pds_standard)

        // Query Versions (Current PDS4 specific)
        if (pds_standard === 'pds4') {
            const lidvid = getIn(recordData, ES_PATHS.pds4_label.lidvid)
            const dsl = getVersionQuery(lidvid, recordData.uri)
            if (dsl) {
                axios
                    .post(`${domain}${endpoints.search}`, dsl, {
                        ...getHeader(),
                        signal: controller.signal,
                    })
                    .then((response) => {
                        if (controller.signal.aborted) {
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
                    .catch((err) => {
                        if (
                            controller.signal.aborted ||
                            axios.isCancel?.(err) ||
                            err?.name === 'CanceledError'
                        ) {
                            return
                        }
                        setVersions([])
                        setActiveVersion(null)
                    })
            }
        }
        return () => {
            controller.abort()
        }
    }, [JSON.stringify(recordData)])

    // Without a record the viewer explains why instead of showing an empty state.
    let notice = null
    if (!loading && loadFailed) {
        notice = {
            title: 'Record Error',
            severity: 'error',
            body: 'We encountered an error while trying to load this record, please try again. If the issue persists, please contact a site administrator.',
        }
    } else if (!loading && Object.keys(recordData).length === 0) {
        notice = {
            title: 'Record Not Found',
            severity: 'warning',
            body: 'No record matches this address. Check the link, or search for the product instead.',
        }
    }

    return (
        <div className={c.Record}>
            <RecordResultNavProvider>
                <RecordGroupProvider recordData={effectiveRecordData}>
                    <Content
                        recordData={effectiveRecordData}
                        versions={versions}
                        activeVersion={activeVersion}
                        loading={loading}
                        transitioning={transitioning}
                        notice={notice}
                    />
                </RecordGroupProvider>
            </RecordResultNavProvider>
        </div>
    )
}

Record.propTypes = {}

export default Record
