import React, { useCallback, useEffect, useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'

import { setRecordViewTab, setRecordFilenamePart } from '../../../core/redux/actions/actions.js'
import { VIEW_TABS, getVisibleViewTabs } from '../viewTabs'

// View components
import Overview from './Views/Overview/Overview'
import ProductGroup from './Views/ProductGroup/ProductGroup'
import ProductLabel from './Views/ProductLabel/ProductLabel'
import AtlasMetadata from './Views/AtlasMetadata/AtlasMetadata'
import MLClassification from './Views/MLClassification/MLClassification'
import RecordViewer, { RecordViewerOverlayProvider } from './Viewer/RecordViewer'
import { useRecordGroup } from './Group/RecordGroupContext'

const VIEW_COMPONENTS = {
    'overview': Overview,
    'product group': ProductGroup,
    'product label': ProductLabel,
    'atlas metadata': AtlasMetadata,
    'ml classification': MLClassification,
}

// Each tab's panel width, so switching tabs animates the panel instead of
// snapping to its new size.
const PANEL_WIDTHS = {
    'overview': { md: 770, lg: 770 },
    'product group': { md: 770, lg: 770 },
    'product label': { md: 770, lg: 770 },
    'atlas metadata': { md: 770, lg: 770 },
    'ml classification': { md: 600, lg: 600 },
}

const useStyles = makeStyles((theme) => ({
    Content: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexFlow: 'column',
        transition: '--record-panel-width 240ms ease-in-out',
    },
    component: {
        flex: 1,
        minHeight: 0,
        overflowY: 'hidden',
    },
    // The panel and the viewer sit side by side, so the viewer survives a tab
    // switch instead of reloading the image.
    body: {
        width: '100%',
        height: '100%',
        display: 'flex',
        [theme.breakpoints.down('lg')]: {
            flexFlow: 'column',
            overflowY: 'auto',
            background: theme.palette.swatches.grey.grey100,
        },
    },
}))

const Content = (props) => {
    const { recordData, versions, activeVersion, loading, transitioning, notice } = props
    const c = useStyles()

    const dispatch = useDispatch()

    const recordViewTab = useSelector((state) => {
        return state.get('recordViewTab')
    })

    // When navigating away, reset the view tab to the overview tab
    useEffect(() => {
        return () => {
            // eslint-disable-next-line security/detect-object-injection
            dispatch(setRecordViewTab(VIEW_TABS[0].id))
            dispatch(setRecordFilenamePart(null, false))
        }
    }, [])

    const recordGroup = useRecordGroup()
    const hasGroup = Boolean(recordGroup?.hasGroup)
    const groupLoading = Boolean(recordGroup?.loading)

    // A record may not carry every tab's data, so fall back to the overview.
    const visibleTabs = getVisibleViewTabs(recordData, { hasGroup })
    useEffect(() => {
        if (!loading && !groupLoading && !visibleTabs.includes(recordViewTab))
            dispatch(setRecordViewTab(VIEW_TABS[0].id))
    }, [loading, groupLoading, recordViewTab, visibleTabs.join('|')])

    const ViewComponent = VIEW_COMPONENTS[recordViewTab] || null

    const theme = useTheme()
    const isLarge = useMediaQuery(theme.breakpoints.up('lg'))
    const isNarrow = useMediaQuery(theme.breakpoints.down('md'))
    const widths = PANEL_WIDTHS[recordViewTab] || PANEL_WIDTHS.overview
    const panelWidth = `${isLarge ? widths.lg : widths.md}px`

    // A tab can hand overlay features and a layers control to the shared viewer.
    const [overlay, setOverlay] = useState({})
    const registerOverlay = useCallback((next) => setOverlay(next || {}), [])

    // The label and metadata trees take the whole width on a phone.
    const showViewer =
        notice != null ||
        !(isNarrow && (recordViewTab === 'product label' || recordViewTab === 'atlas metadata'))

    return (
        <div
            className={c.Content}
            style={{
                'height': `calc(100% - ${
                    activeVersion != 0 && activeVersion != null && versions.length > 0 ? 29.5 : 0
                }px)`,
                '--record-panel-width': panelWidth,
            }}
        >
            <div className={c.component}>
                <div className={c.body}>
                    <RecordViewerOverlayProvider value={registerOverlay}>
                        <ViewComponent
                            recordData={recordData}
                            versions={versions}
                            activeVersion={activeVersion}
                            loading={loading}
                        />
                    </RecordViewerOverlayProvider>
                    {showViewer && (
                        <RecordViewer
                            recordData={recordData}
                            loading={loading}
                            transitioning={transitioning}
                            overlay={overlay}
                            notice={notice}
                        />
                    )}
                </div>
            </div>
        </div>
    )
}

Content.propTypes = {
    recordData: PropTypes.object.isRequired,
    loading: PropTypes.bool,
    transitioning: PropTypes.bool,
    notice: PropTypes.object,
}

export default Content
