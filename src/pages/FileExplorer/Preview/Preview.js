import React, { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

import ArchivePreview from '../../../components/ArchivePreview/ArchivePreview'
import useArchiveRelated from '../../../components/ArchivePreview/useArchiveRelated'
import HybridCartMenu, { useHybridCopyCounts } from '../HybridCartMenu'
import { hybridStandards as getHybridStandards } from '../hybrid'
import {
    archiveExplorerUrl,
    buildRecordMenuItems,
    cartIndexOf,
    cartMenuItem,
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
    const cart = useSelector((state) => state.get('cart').toJS() || [])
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
    const copySources = preview.hybridCopies || {}
    const hybridCopyFields = preview.hybridCopyFields || {}
    const availableStandards =
        getHybridStandards(preview) ||
        (preview.type === 'hybrid'
            ? ['pds3', 'pds4']
            : Object.keys(preview.hybridUris || {}).filter((standard) =>
                  ['pds3', 'pds4'].includes(standard)
              ))
    const activeCopy = availableStandards
        .map((standard) => copySources[standard])
        .find((source) => source?.uri === preview.uri)
    const otherCopy = availableStandards
        .map((standard) => copySources[standard])
        .find((source) => source && source !== activeCopy)
    const otherCopyUri = otherCopy?.uri
    const otherCopyRelease =
        getIn(otherCopy, ES_PATHS.release_id) ?? otherCopy?.archive?.release_id ?? release
    const otherIndexedRelated =
        otherCopy?.gather?.pds_archive?.related ?? otherCopy?.related
    const otherRelated = useArchiveRelated(
        otherCopyUri,
        otherCopyRelease,
        otherIndexedRelated
    )
    const hybridUris =
        preview.hybridUris ||
        (preview.type === 'hybrid' && volumeColumn >= 0
            ? {
                  pds3: getBundleVolumeUri(columns, volumeColumn, preview.key, 'hybrid', 'pds3'),
                  pds4: getBundleVolumeUri(columns, volumeColumn, preview.key, 'hybrid', 'pds4'),
              }
            : availableStandards.length === 2
              ? {
                    pds3: copySources.pds3?.uri,
                    pds4: copySources.pds4?.uri,
                }
              : null)
    const hasBothHybridCopies = Boolean(hybridUris?.pds3 && hybridUris?.pds4)
    const isHybridVolume = preview.type === 'hybrid'
    const hybridCopyCounts = useHybridCopyCounts(hybridUris, isHybridVolume)
    const [hybridMenuAnchor, setHybridMenuAnchor] = useState(null)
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

    // The newer-version banner goes away with its preview, so focus follows to the new one's title.
    // Loading the new preview can replace it more than once; stop once focus is anywhere else.
    const titleRef = useRef(null)
    const focusUriRef = useRef(null)
    useEffect(() => {
        if (document.activeElement !== document.body) {
            focusUriRef.current = null
        } else if (focusUriRef.current != null && preview.uri === focusUriRef.current) {
            titleRef.current?.focus()
        }
    }, [preview])

    if (isMobile && !showMobilePreview && !isFile) return null

    const item = { uri: preview.uri, related, size: preview.size, release_id: release }
    const add = (event) => {
        if (hasBothHybridCopies) {
            setHybridMenuAnchor(event.currentTarget)
            return
        }
        if (bundleVolumeUri != null) {
            dispatch(addToCart('directory', {
                uri: bundleVolumeUri, related: { src: { uri: bundleVolumeUri } }, size: 0,
            }))
        } else {
            dispatch(addToCart(isFile ? 'file' : 'directory', item))
        }
        dispatch(setSnackBarText('Added to Cart!', 'success'))
    }
    const addHybridCopy = (standard) => {
        const selectedUri = hybridUris?.[standard]
        if (!selectedUri) {
            return
        }
        const copyFields = hybridCopyFields[standard] || {}
        const selectedRelated =
            standard === 'pds4' && related
                ? { ...related, uri: selectedUri }
                : standard === 'pds3' && otherRelated
                  ? { ...otherRelated, uri: selectedUri }
                  : { src: { uri: selectedUri } }
        dispatch(
            addToCart(isFile ? 'file' : 'directory', {
                ...item,
                ...copyFields,
                uri: selectedUri,
                related: selectedRelated,
            })
        )
        dispatch(setSnackBarText(`Added to Cart as ${standard.toUpperCase()} copy!`, 'success'))
    }
    const basePreviewMenuItems = isFile
        ? buildRecordMenuItems({
              sourceUri: uri,
              sourceReleaseId: release,
              recordUri: related?.uri || null,
              labelUri: getIn(related, [...ES_PATHS.related, 'label', 'uri']),
              browseUri: getIn(related, [...ES_PATHS.related, 'browse', 'uri']),
              releaseId: getIn(related, ES_PATHS.release_id) ?? release,
              dispatch,
              cartIndex,
              cartItem: hasBothHybridCopies ? null : { type: 'file', item },
              archiveExplorerPds:
                  availableStandards.length > 0 ? 'hybrid' : undefined,
          })
        : undefined
    const previewMenuItems =
        basePreviewMenuItems && hasBothHybridCopies
            ? [
                  ...basePreviewMenuItems,
                  '-',
                  ...['pds4', 'pds3'].map((standard) => {
                      const selectedUri = hybridUris[standard]
                      const copyFields = hybridCopyFields[standard] || {}
                      const selectedRelated =
                          standard === 'pds4' && related
                              ? { ...related, uri: selectedUri }
                              : standard === 'pds3' && otherRelated
                                ? { ...otherRelated, uri: selectedUri }
                                : { src: { uri: selectedUri } }
                      const selectedItem = {
                          ...item,
                          ...copyFields,
                          uri: selectedUri,
                          related: selectedRelated,
                      }
                      const action = cartMenuItem(
                          dispatch,
                          'file',
                          selectedItem,
                          cartIndexOf(cart, selectedUri)
                      )
                      return {
                          ...action,
                          label: action.danger
                              ? `Remove ${standard.toUpperCase()} copy from Cart`
                              : `Add ${standard.toUpperCase()} copy to cart`,
                          ...(action.danger
                              ? {}
                              : {
                                    onClick: () => {
                                        dispatch(addToCart('file', selectedItem))
                                        dispatch(
                                            setSnackBarText(
                                                `Added to Cart as ${standard.toUpperCase()} copy!`,
                                                'success'
                                            )
                                        )
                                    },
                                }),
                      }
                  }),
              ]
            : basePreviewMenuItems
    const back = () => {
        if (showMobilePreview) setShowMobilePreview(false)
        else dispatch(updateFilexColumn(null, { removePreview: true, active: null }))
    }

    return (
        <>
            <ArchivePreview
                key={JSON.stringify(preview)}
                preview={preview}
                related={related}
                otherRelated={otherRelated}
                hybridStandards={availableStandards}
                hybridCopies={copySources}
                hybridCopyCounts={hybridCopyCounts}
                isHybridVolume={isHybridVolume}
                mission={mission}
                versions={versions}
                activeVersion={activeVersion}
                onVersionChange={(nextUri, { focusPreview = false } = {}) => {
                    focusUriRef.current = focusPreview ? nextUri : null
                    dispatch(goToFilexURI(nextUri))
                }}
                titleRef={titleRef}
                onOpenVersionInNewTab={(nextUri) =>
                    openUrlInNewTab(
                        archiveExplorerUrl(
                            nextUri,
                            availableStandards.length > 0 ? 'hybrid' : undefined
                        )
                    )
                }
                isMobile={isMobile}
                onClose={isMobile ? back : undefined}
                viewProps={
                    isFile && related?.uri
                        ? recordClickHandlers(related.uri, navigate, 'back=page', {
                              state: { recordSource: 'archive-explorer' },
                          })
                        : undefined
                }
                onDownload={
                    uri
                        ? () =>
                              streamDownloadFile(getPDSUrl(uri, release), getFilename(uri))
                        : undefined
                }
                onAdd={
                    bundleVolumeUri != null || isFile || preview.fs_type === 'directory'
                        ? add
                        : undefined
                }
                showUnavailableActions
                menuItems={previewMenuItems}
            />
            {hybridMenuAnchor && (
                <HybridCartMenu
                    anchorEl={hybridMenuAnchor}
                    open={Boolean(hybridMenuAnchor)}
                    onClose={() => setHybridMenuAnchor(null)}
                    name={preview.key || getFilename(preview.uri)}
                    hybridUris={hybridUris}
                    itemType={isFile ? 'file' : 'directory'}
                    onSelect={addHybridCopy}
                />
            )}
        </>
    )
}

Preview.propTypes = {
    isMobile: PropTypes.bool,
    showMobilePreview: PropTypes.bool,
    setShowMobilePreview: PropTypes.func,
    forcedPreview: PropTypes.object,
}

export default Preview
