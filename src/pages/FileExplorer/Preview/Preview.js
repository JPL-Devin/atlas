import React, { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

import ArchivePreview from '../../../components/ArchivePreview/ArchivePreview'
import useArchiveRelated from '../../../components/ArchivePreview/useArchiveRelated'
import {
    archiveExplorerUrl,
    buildRecordMenuItems,
    openUrlInNewTab,
    recordClickHandlers,
    useCartIndex,
} from '../../../components/ContextMenu/ContextMenu'
import { domain, endpoints, ES_PATHS } from '../../../core/constants'
import { streamDownloadFile } from '../../../core/downloaders/ZipStream.js'
import { getVersionOptions, getVersionQuery } from '../../../core/recordVersions'
import {
    addToCart,
    goToFilexURI,
    setSnackBarText,
    updateFilexColumn,
} from '../../../core/redux/actions/actions'
import { getBundleVolumeUri, getFilename, getHeader, getIn, getPDSUrl } from '../../../core/utils'

const emptyPreview = {}

const Preview = ({ isMobile, showMobilePreview, setShowMobilePreview, forcedPreview }) => {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const filexPreview = useSelector((state) => state.get('filexPreview'))
    const preview = forcedPreview || (filexPreview.toJS ? emptyPreview : filexPreview)
    const cartIndex = useCartIndex(preview.uri)
    const columns = useSelector((state) => state.get('columns'))
    const activeColumns = Array.isArray(columns) ? columns : []
    const mission = activeColumns.find(
        (col) => col.type === 'filter' &&
            String(col.value).split('.').pop() === 'mission' && col.active != null
    )?.active.key
    const volumeColumn = activeColumns.findIndex(
        (col) => preview.uniqueKey != null && col.type === 'volume' &&
            col.active?.uniqueKey === preview.uniqueKey
    )
    const bundleVolumeUri = volumeColumn < 0 ? null :
        getBundleVolumeUri(columns, volumeColumn, preview.key, preview.type || 'volume')
    const isFile = preview.fs_type === 'file'
    const uri = isFile ? preview.uri : null
    const release = getIn(preview, ES_PATHS.release_id)
    const related = useArchiveRelated(uri, release)
    const { lidvid } = preview
    const [versionResult, setVersionResult] = useState(null)
    const versions = versionResult?.preview === preview ? versionResult.versions : []
    const activeVersion = versions.length ? versions.findIndex((v) => v.versionRaw === lidvid.split('::')[1]) : null

    useEffect(() => {
        const dsl = uri && lidvid && getVersionQuery(lidvid, uri)
        if (!dsl) return undefined
        const controller = new AbortController()
        axios.post(`${domain}${endpoints.search}`, dsl, { ...getHeader(), signal: controller.signal })
            .then(({ data }) => {
                if (!controller.signal.aborted) {
                    setVersionResult({ preview, versions: getVersionOptions(data?.hits?.hits, lidvid, uri) })
                }
            })
            .catch(() => {})
        return () => controller.abort()
    }, [preview, uri, lidvid])

    if (isMobile && !showMobilePreview && !isFile) return null

    const item = { uri: preview.uri, related, size: preview.size, release_id: release }
    const add = () => {
        if (bundleVolumeUri != null) {
            dispatch(addToCart('directory', {
                uri: bundleVolumeUri, related: { src: { uri: bundleVolumeUri } }, size: 0,
            }))
        } else {
            dispatch(addToCart(isFile ? 'file' : 'directory', item))
        }
        dispatch(setSnackBarText('Added to Cart!', 'success'))
    }
    const back = () => {
        if (showMobilePreview) setShowMobilePreview(false)
        else dispatch(updateFilexColumn(null, { removePreview: true, active: null }))
    }

    return (
        <ArchivePreview
            key={JSON.stringify(preview)}
            preview={preview}
            related={related}
            mission={mission}
            versions={versions}
            activeVersion={activeVersion}
            onVersionChange={(nextUri) => dispatch(goToFilexURI(nextUri))}
            onOpenVersionInNewTab={(nextUri) => openUrlInNewTab(archiveExplorerUrl(nextUri))}
            isMobile={isMobile}
            onClose={isMobile ? back : undefined}
            viewProps={isFile && related?.uri ? recordClickHandlers(related.uri, navigate, 'back=page', {
                state: { recordSource: 'archive-explorer' },
            }) : undefined}
            onDownload={uri ? () => streamDownloadFile(getPDSUrl(uri, release), getFilename(uri)) : undefined}
            onAdd={bundleVolumeUri != null || isFile || preview.fs_type === 'directory' ? add : undefined}
            showUnavailableActions
            menuItems={isFile ? buildRecordMenuItems({
                sourceUri: uri,
                sourceReleaseId: release,
                recordUri: related?.uri || null,
                labelUri: getIn(related, [...ES_PATHS.related, 'label', 'uri']),
                browseUri: getIn(related, [...ES_PATHS.related, 'browse', 'uri']),
                releaseId: getIn(related, ES_PATHS.release_id) ?? release,
                dispatch,
                cartIndex,
                cartItem: { type: 'file', item },
            }) : undefined}
        />
    )
}

export default Preview
