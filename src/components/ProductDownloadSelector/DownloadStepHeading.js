import React from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

export default function DownloadStepHeading({ number, children }) {
    return (
        <Typography component="h4" sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3, fontSize: 16, lineHeight: 1.35, fontWeight: 700 }}>
            <Box component="span" aria-hidden="true" sx={{
                display: 'grid', placeItems: 'center', flex: '0 0 24px', height: 24, borderRadius: '50%',
                bgcolor: 'swatches.grey.grey700', color: 'common.white', fontSize: 12,
            }}>
                {number}
            </Box>
            {children}
        </Typography>
    )
}

DownloadStepHeading.propTypes = { number: PropTypes.number.isRequired, children: PropTypes.node.isRequired }
