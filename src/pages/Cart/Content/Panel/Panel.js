import React, { useState, useRef } from 'react'
import PropTypes from 'prop-types'
import { useSelector } from 'react-redux'

import { makeStyles } from '@mui/styles'

import Typography from '@mui/material/Typography'
import CheckBoxOutlinedIcon from '@mui/icons-material/CheckBoxOutlined'

import ProductDownloadSelector from '../../../../components/ProductDownloadSelector/ProductDownloadSelector'
import DownloadMethodTabs from './DownloadMethodTabs'

const useStyles = makeStyles((theme) => ({
    Panel: {
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexFlow: 'column',
        background: 'white',
        border: `1px solid ${theme.palette.swatches.grey.grey200}`,
        borderRadius: 8,
        overflow: 'hidden',
        boxShadow: theme.shadows[1],
    },
    embedded: { border: 0, borderRadius: 0, boxShadow: 'none' },
    header: {
        minHeight: 48,
        width: '100%',
        padding: `0px ${theme.spacing(4)}`,
        display: 'flex',
        alignItems: 'center',
        boxSizing: 'border-box',
        flexShrink: 0,
        background: theme.palette.swatches.grey.grey100,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey150}`,
    },
    scrollableContent: {
        flex: 1,
        overflowY: 'auto',
        overflowX: 'hidden',
    },
    panelTitle: {
        fontSize: '18px',
        fontWeight: 'bold',
        lineHeight: 1.3,
    },
    emptySelection: {
        display: 'flex', alignItems: 'flex-start', gap: 12, margin: 16, padding: 16, borderRadius: 8,
        background: theme.palette.swatches.grey.grey50, border: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    emptyIcon: {
        display: 'grid', placeItems: 'center', width: 40, height: 40, flexShrink: 0, borderRadius: 8,
        color: theme.palette.swatches.grey.grey600, background: theme.palette.swatches.grey.grey150,
    },
    emptyDescription: { color: theme.palette.swatches.grey.grey600 },
}))

const Panel = (props) => {
    const { union, setUnion, methodIndex, setMethodIndex, productKeys, setProductKeys, embedded, hiddenChecked } = props
    const c = useStyles()

    const [summary, setSummary] = useState({ total: 0, size: 0 })
    const activeProductKeys = summary.productKeys || []
    const selectionCount = activeProductKeys.length
    const selectorRef = useRef()

    const handleChange = (event, newDownloadMethodIndex) => {
        setMethodIndex(newDownloadMethodIndex)
    }

    const cart = useSelector((state) => {
        return state.get('cart').toJS() || []
    })
    const checkedCart = cart.filter((v) => v.checked === true)

    return (
        <div className={embedded ? `${c.Panel} ${c.embedded}` : c.Panel}>
            {!embedded && <div className={c.header}>
                <Typography className={c.panelTitle} component="h3">
                    Download Your Products
                </Typography>
            </div>}
            {checkedCart.length === 0 ? (
                <div className={c.emptySelection}>
                    <div className={c.emptyIcon}><CheckBoxOutlinedIcon /></div>
                    <div>
                        <Typography component="h4" sx={{ fontSize: 16, fontWeight: 700 }}>No items selected</Typography>
                        <Typography className={c.emptyDescription} component="p" sx={{ fontSize: 13, mt: 0.25 }}>
                            Select items in your cart to choose what to download.
                        </Typography>
                    </div>
                </div>
            ) : (
                <div className={c.scrollableContent}>
                    <ProductDownloadSelector
                        ref={selectorRef}
                        onSelection={setProductKeys}
                        onSummaryReady={setSummary}
                        productKeys={productKeys}
                    />
                    {selectionCount > 0 && (
                        <DownloadMethodTabs
                            selectedDownloadMethodIndex={methodIndex}
                            onChange={handleChange}
                            selectorRef={selectorRef}
                            selectionCount={selectionCount}
                            union={union}
                            setUnion={setUnion}
                            items={checkedCart}
                            productKeys={activeProductKeys}
                            summary={summary}
                            hiddenChecked={hiddenChecked}
                        />
                    )}
                </div>
            )}
        </div>
    )
}

Panel.propTypes = { union: PropTypes.bool, setUnion: PropTypes.func, embedded: PropTypes.bool, hiddenChecked: PropTypes.number, methodIndex: PropTypes.number, setMethodIndex: PropTypes.func, productKeys: PropTypes.arrayOf(PropTypes.string), setProductKeys: PropTypes.func, }

export default Panel
