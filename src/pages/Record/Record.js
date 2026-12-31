import React, { useState, useEffect, useMemo } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { useLocation } from 'react-router-dom'
import axios from 'axios'

import { makeStyles } from '@mui/styles'
import Paper from '@mui/material/Paper'
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined'
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined'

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
    // Matches the Search page's "No Records Found" and "Search Error" boxes.
    notice: {
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: theme.spacing(2),
        boxSizing: 'border-box',
    },
    noticePaper: {
        padding: `${theme.spacing(4)} ${theme.spacing(6)}`,
        fontSize: '16px',
        textAlign: 'center',
        color: theme.palette.text.primary,
    },
    noticeNotFound: {
        background: theme.palette.swatches.yellow.yellow700,
    },
    noticeError: {
        background: theme.palette.swatches.red.red500,
    },
    noticeTitle: {
        'display': 'flex',
        'justifyContent': 'center',
        'fontSize': '24px',
        'fontWeight': 'bold',
        'margin': `0 0 ${theme.spacing(1.5)}`,
        '& > span': {
            marginLeft: theme.spacing(1.5),
        },
    },
    noticeMessage: {
        margin: '0 auto',
        maxWidth: '500px',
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

    // Without a record there is nothing to show, download or add to the cart.
    if (!loading && (loadFailed || Object.keys(recordData).length === 0)) {
        return (
            <div className={c.Record}>
                <div className={c.notice}>
                    <Paper
                        className={`${c.noticePaper} ${
                            loadFailed ? c.noticeError : c.noticeNotFound
                        }`}
                        elevation={2}
                        role="alert"
                    >
                        <h1 className={c.noticeTitle}>
                            {loadFailed ? (
                                <ErrorOutlineOutlinedIcon fontSize="large" />
                            ) : (
                                <ReportProblemOutlinedIcon fontSize="large" />
                            )}
                            <span>{loadFailed ? 'Record Error' : 'Record Not Found'}</span>
                        </h1>
                        <p className={c.noticeMessage}>
                            {loadFailed
                                ? 'We encountered an error while trying to load this record, please try again. If the issue persists, please contact a site administrator.'
                                : 'No record matches this address. Check the link, or search for the product instead.'}
                        </p>
                    </Paper>
                </div>
            </div>
        )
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
                    />
                </RecordGroupProvider>
            </RecordResultNavProvider>
        </div>
    )
}

Record.propTypes = {}

export default Record
