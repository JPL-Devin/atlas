import React from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

export default function DownloadStepHeading({ number, children }) {
    return (
        <Typography component="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, fontSize: 16, fontWeight: 700 }}>
            <Box component="span" aria-hidden="true" sx={{
                display: 'grid', placeItems: 'center', flex: '0 0 23px', height: 23, borderRadius: '50%',
                bgcolor: 'swatches.grey.grey700', color: 'common.white', fontSize: 12,
            }}>
                {number}
            </Box>
            {children}
        </Typography>
    )
}

DownloadStepHeading.propTypes = { number: PropTypes.number.isRequired, children: PropTypes.node.isRequired }
