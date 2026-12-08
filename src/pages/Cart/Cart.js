import React, { useEffect, useState } from 'react'
import useMediaQuery from '@mui/material/useMediaQuery'
import { makeStyles } from '@mui/styles'
import { useTheme } from '@mui/material/styles'

import { getAppConfig } from '../../core/appConfig'
import Title from './Title/Title'
import Content from './Content/Content'

const useStyles = makeStyles((theme) => ({
    Cart: {
        'width': '100%',
        'height': '100%',
        'color': theme.palette.text.primary,
        'background': theme.palette.swatches.grey.grey100,
        'overflow': 'hidden',
        '& .MuiButton-root, & .MuiTab-root, & .MuiToggleButton-root': { textTransform: 'none' },
    },
}))

const Cart = (props) => {
    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - Cart | PDS-IMG`
    }, [])

    const c = useStyles()
    const [tab, setTab] = useState('cart')

    const theme = useTheme()
    const isMobile = useMediaQuery(theme.breakpoints.down('lg'))

    return (
        <div className={c.Cart}>
            <Title historyActive={tab === 'history'} />
            <Content isMobile={isMobile} tab={tab} setTab={setTab} />
        </div>
    )
}

Cart.propTypes = {}

export default Cart
