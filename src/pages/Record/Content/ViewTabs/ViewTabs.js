import React, { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'
import { StyledTabs, StyledTab } from '../../../../components/ViewTabs'
import { prettify } from '../../../../core/utils.js'

import { setRecordViewTab } from '../../../../core/redux/actions/actions.js'

const useStyles = makeStyles((theme) => ({
    // Sits in the record title row, so it inherits that bar's surface.
    ViewTabs: {
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        color: theme.palette.text.main,
    },
    tabs: {
        'minHeight': 0,
        'height': '100%',
        'width': '100%',
        '& .MuiTabs-scroller, & .MuiTabs-flexContainer': {
            height: '100%',
            alignItems: 'stretch',
        },
        // The tabs share the panel width evenly.
        '& .MuiTabs-flexContainer': {
            justifyContent: 'stretch',
        },
        '& .MuiTab-root': {
            flex: 1,
            maxWidth: 'none',
        },
    },
}))

// HELPERS
function a11yProps(index) {
    return {
        'id': `record-view-tab-${index}`,
        'aria-controls': `record-view-tab-${index}`,
    }
}

const ViewTabs = (props) => {
    const { recordViewTab, VIEW_TABS, tabLabels } = props
    const c = useStyles()

    const dispatch = useDispatch()

    // Tabs place their indicator before the panel finishes resizing, so nudge
    // them to re-measure once the width transition ends.
    useEffect(() => {
        const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 300)
        return () => clearTimeout(t)
    }, [recordViewTab])

    const handleChange = (event, newTabIndex) => {
        // eslint-disable-next-line security/detect-object-injection
        dispatch(setRecordViewTab(VIEW_TABS[newTabIndex]))
    }

    const activeIndex = VIEW_TABS.indexOf(recordViewTab)

    return (
        <div className={c.ViewTabs}>
            <StyledTabs
                className={c.tabs}
                variant="fullWidth"
                value={activeIndex >= 0 ? activeIndex : false}
                onChange={handleChange}
                aria-label="record view tab"
            >
                {VIEW_TABS.map((v, i) => (
                    <StyledTab
                        label={tabLabels?.[v] || prettify(v)}
                        key={i}
                        {...a11yProps(i)}
                    />
                ))}
            </StyledTabs>
        </div>
    )
}

ViewTabs.propTypes = {
    recordViewTab: PropTypes.string.isRequired,
    VIEW_TABS: PropTypes.array.isRequired,
    tabLabels: PropTypes.object,
}

export default ViewTabs
