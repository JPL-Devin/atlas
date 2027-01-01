import React from 'react'
import { useDispatch } from 'react-redux'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'

import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'

import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'

import { ES_PATHS } from '../../../../core/constants'
import { getIn, copyToClipboard, getPDSUrl } from '../../../../core/utils'
import { setSnackBarText } from '../../../../core/redux/actions/actions'
import {
    getRawLabel,
    withoutLabelBranches,
} from '../Views/ProductLabel/labelData'

const useStyles = makeStyles((theme) => ({
    button: {
        'flexShrink': 0,
        'color': theme.palette.swatches.grey.grey700,
        'background': theme.palette.swatches.grey.grey0,
        'borderColor': theme.palette.swatches.grey.grey300,
        '&:hover': {
            borderColor: theme.palette.swatches.grey.grey500,
            background: theme.palette.swatches.grey.grey150,
        },
    },
}))

// The label controls, shared by every panel header that has room for them.
const LabelActions = (props) => {
    const {
        recordData,
        copyData,
        copyMessage = 'Copied Label JSON to Clipboard!',
        copyTooltip = 'Copy the product metadata as JSON',
    } = props

    const c = useStyles()
    const dispatch = useDispatch()

    const rawLabel = getRawLabel(recordData)
    // Falls back to the record's other indexed metadata, matching the panel.
    const labelData =
        copyData !== undefined
            ? copyData
            : Object.keys(rawLabel).length > 0
            ? rawLabel
            : withoutLabelBranches(recordData)

    const labelFile = getIn(recordData, ES_PATHS.label)
    const labelURL = labelFile
        ? getPDSUrl(labelFile, getIn(recordData, ES_PATHS.release_id))
        : null

    return (
        <>
            {labelURL && (
                <Tooltip title="View Raw Label" arrow>
                    <Button
                        className={c.button}
                        variant="outlined"
                        aria-label="view raw label button"
                        size="small"
                        href={labelURL}
                        target="_blank"
                        startIcon={<OpenInNewIcon fontSize="small" />}
                    >
                        Raw Label
                    </Button>
                </Tooltip>
            )}
            <Tooltip title={copyTooltip} arrow>
                <Button
                    className={c.button}
                    variant="outlined"
                    aria-label="copy label json button"
                    size="small"
                    disabled={Object.keys(recordData || {}).length === 0}
                    startIcon={<ContentCopyIcon fontSize="small" />}
                    onClick={() => {
                        copyToClipboard(JSON.stringify(labelData, null, 2))
                        dispatch(setSnackBarText(copyMessage, 'success'))
                    }}
                >
                    Copy Metadata
                </Button>
            </Tooltip>
        </>
    )
}

LabelActions.propTypes = {
    recordData: PropTypes.object.isRequired,
    copyData: PropTypes.object,
    copyMessage: PropTypes.string,
    copyTooltip: PropTypes.string,
}

export default LabelActions
