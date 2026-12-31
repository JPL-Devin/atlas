import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'

import { HASH_PATHS } from '../../core/constants'
import { getAppConfig } from '../../core/appConfig'

// Laid out like the empty cart.
const Error404 = () => {
    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - Page not found | PDS-IMG`
    }, [])

    return (
        <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography component="h1" sx={{ fontSize: 20, mb: 1 }}>
                Page not found
            </Typography>
            <p>There is no {getAppConfig().appTitle} page at this address.</p>
            <Box sx={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                <Button sx={{ height: 30 }} variant="contained" size="small" component={Link} to={HASH_PATHS.root}>
                    Home
                </Button>
                <Button sx={{ height: 30 }} variant="contained" size="small" component={Link} to={HASH_PATHS.search}>
                    Search Images
                </Button>
            </Box>
        </Box>
    )
}

export default Error404
