import React from 'react'
import useMediaQuery from '@mui/material/useMediaQuery'
import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'

import Content from './Content/Content'

const useStyles = makeStyles((theme) => ({
    Cart: {
        'width': '100%',
        'height': '100%',
        'color': theme.palette.text.primary,
        'background': theme.palette.swatches.grey.grey100,
        'overflow': 'hidden',
        '& .MuiButton-root, & .MuiToggleButton-root': { textTransform: 'none' },
    },
}))

const Cart = () => {
    const c = useStyles()

    const theme = useTheme()
    const isMobile = useMediaQuery(theme.breakpoints.down('lg'))

    return (
        <div className={c.Cart}>
            <Content isMobile={isMobile} />
        </div>
    )
}

Cart.propTypes = {}

export default Cart
