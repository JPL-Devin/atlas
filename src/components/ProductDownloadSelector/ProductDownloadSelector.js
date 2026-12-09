import React, { useState, useEffect, useId, useMemo, forwardRef, useImperativeHandle } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import PropTypes from 'prop-types'
import { makeStyles, withStyles } from '@mui/styles'

import {
    domain,
    endpoints,
    ES_PATHS,
    MAX_BULK_DOWNLOAD_COUNT,
    EMAIL_CONTACT,
} from '../../core/constants'
import { getIn, getHeader, getFilename, humanFileSize, setIn } from '../../core/utils'

import clsx from 'clsx'
import Alert from '@mui/material/Alert'
import Checkbox from '@mui/material/Checkbox'
import Typography from '@mui/material/Typography'
import DownloadStepHeading from './DownloadStepHeading'

const useStyles = makeStyles((theme) => ({
    root: {
        padding: theme.spacing(4),
        background: 'white',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey150}`,
    },
    header: {
        fontSize: 12,
        fontWeight: 700,
        marginTop: 12,
        color: theme.palette.swatches.grey.grey600,
    },
    item: {
        'display': 'flex',
        'justifyContent': 'space-between',
        'alignItems': 'center',
        'gap': 8,
        'marginTop': 6,
        'padding': '0 12px 0 2px',
        'minHeight': 44,
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'borderRadius': 8,
        'cursor': 'pointer',
        '&:has(input:checked)': { background: theme.palette.swatches.blue.blue50, borderColor: theme.palette.swatches.blue.blue200 },
        '&:hover': { borderColor: theme.palette.accent.main },
        '&:focus-within': { outline: `2px solid ${theme.palette.accent.secondary}`, outlineOffset: 1 },
        '& > span': {
            display: 'flex',
            alignItems: 'center',
        },
        '& > span:last-child': { flexShrink: 0, fontSize: 12, fontVariantNumeric: 'tabular-nums' },
        'lineHeight': '1.4',
    },
    checkbox: {
        color: theme.palette.swatches.grey.grey600,
        '&.Mui-checked, &.MuiCheckbox-indeterminate': { color: theme.palette.accent.main },
    },
    label: {
        fontSize: 14,
        fontWeight: 600,
    },
    total: {
        color: theme.palette.swatches.grey.grey600,
    },
    totalTitle: {
        fontWeight: 'bold',
    },
    size: {
        fontWeight: 'bold',
    },
    summary: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 12,
        borderRadius: 8,
        padding: '8px 12px',
        background: theme.palette.swatches.grey.grey100,
        fontSize: 13,
        fontVariantNumeric: 'tabular-nums',
    },
    hidden: {
        display: 'none',
    },
}))

const ProductDownloadSelector = forwardRef((props, ref) => {
    const { hidden, forceAllSelected, onSummaryReady, onSelection, initialProductKeys } = props
    const selectorId = useId()

    const dispatch = useDispatch()

    const c = useStyles()

    const cart = useSelector((state) => state.get('cart'))

    const checked = (key, defaultOn = false) => Boolean(initialProductKeys?.includes(key) || (forceAllSelected && defaultOn))
    const [selection, setSelection] = useState({
        'Source Products': {
            src: {
                name: 'Primary Product / File',
                size: 0,
                sizeComplete: false,
                total: 0,
                checked: checked('src', true),
            },
        },
        'Metadata Products': {
            label: {
                name: 'PDS Label',
                size: 0,
                sizeComplete: false,
                total: 0,
                checked: checked('label', true),
            },
        },
        'Browse Products': {
            browse: {
                name: 'Browse Image',
                size: 0,
                sizeComplete: false,
                total: 0,
                checked: checked('browse', true),
            },
            full: {
                name: 'Full-sized Image',
                size: 0,
                sizeComplete: false,
                total: 0,
                checked: checked('full', true),
            },
            lg: { name: 'Large Image', size: 0, sizeComplete: false, total: 0, checked: checked('lg') },
            md: { name: 'Medium Image', size: 0, sizeComplete: false, total: 0, checked: checked('md') },
            sm: { name: 'Small Image', size: 0, sizeComplete: false, total: 0, checked: checked('sm') },
            xs: { name: 'Tiny Image', size: 0, sizeComplete: false, total: 0, checked: checked('xs') },
            tile: { name: 'DZI Tileset', size: 0, sizeComplete: false, total: 0, checked: checked('tile') },
        },
    })

    const listState = useMemo(() => {
        const nextListState = JSON.parse(JSON.stringify(selection))
        const checkedCart = cart.toJS().filter((entry) => entry.checked)

        Object.keys(nextListState).forEach((groupName) => {
            Object.keys(nextListState[groupName]).forEach((productType) => {
                let size = 0
                let sizeComplete = true
                let unknownSize = 0
                let total = 0
                checkedCart.forEach((c) => {
                    const related = c.item?.related || {}
                    const product = related[productType]
                    const source = productType === 'src'
                    if (product || (source && (c.item?.uri || c.item?.total))) {
                        const productSize = product?.value ?? product?.size ?? (source ? c.item?.size : undefined)
                        if (productSize != null) {
                            size += productSize
                        } else {
                            sizeComplete = false
                            unknownSize += c.type === 'image' || c.type === 'file'
                                ? 1 : (product?.count ?? (source ? c.item?.total : 0) ?? 0)
                        }

                        if (c.type === 'image' || c.type === 'file') {
                            total++
                        } else {
                            total += product?.count ?? (source ? c.item?.total : 0) ?? 0
                        }
                    }
                })
                nextListState[groupName][productType].size = size
                nextListState[groupName][productType].sizeComplete = sizeComplete
                nextListState[groupName][productType].unknownSize = unknownSize
                nextListState[groupName][productType].total = total
            })
        })
        return nextListState
    }, [cart, selection])
    const summary = useMemo(() => getSummary(listState), [listState])
    useEffect(() => {
        onSummaryReady?.(summary)
    }, [onSummaryReady, summary])
    useImperativeHandle(ref, () => ({
        getSelected: () => getSelected(listState),
        getSummary: () => summary,
    }))

    const onCheck = (group, name) => {
        const nextListState = JSON.parse(JSON.stringify(selection))
        setIn(
            nextListState,
            [group, name, 'checked'],
            !getIn(selection, [group, name, 'checked'], false)
        )
        setSelection(nextListState)
        onSelection?.(getSelected(nextListState, false))
    }

    return (
        <div className={clsx(c.root, { [c.hidden]: hidden })}>
            <DownloadStepHeading number={1}>Select the products to include in your download:</DownloadStepHeading>
            <div className={c.list}>{makeSelectors(listState, onCheck, selectorId)}</div>
            <div className={c.summary}>
                <div className={c.totalTitle}>Total selected</div>
                <div><span className={c.total}>{summary.total.toLocaleString()} items</span>{' · '}<span className={c.size}>{formatDownloadSize(summary)}</span></div>
            </div>
            {summary.total > MAX_BULK_DOWNLOAD_COUNT && (
                <Alert severity="warning" sx={{ mt: 3, borderRadius: '8px', alignItems: 'flex-start', overflowWrap: 'anywhere', '& a': { fontWeight: 700 } }}>
                    Your download exceeds {MAX_BULK_DOWNLOAD_COUNT} items and may be throttled.
                    If you need to perform a large download within a reasonable time, please
                    reach out to the PDS-IMG node at{' '}
                    <a href={`mailto:${EMAIL_CONTACT}?subject=Bulk%20Download%20Request`}>
                        {EMAIL_CONTACT}
                    </a>
                </Alert>
            )}
        </div>
    )
})

function makeSelectors(state, onCheck, selectorId) {
    const c = useStyles()

    let list = []
    Object.keys(state).forEach((groupName, idx) => {
        const sublist = []
        Object.keys(state[groupName]).forEach((productType, idx2) => {
            const p = state[groupName][productType]
            const id = `${selectorId}-${productType}`
            if (p.total > 0)
                sublist.push(
                    <label
                        className={c.item}
                        htmlFor={id}
                        key={`${idx}.${idx2}`}
                    >
                        <span>
                            <Checkbox
                                id={id}
                                className={c.checkbox}
                                checked={p.checked}
                                size="small"
                                inputProps={{ 'aria-labelledby': `${id}-name`, 'aria-describedby': `${id}-estimate` }}
                                onChange={() => onCheck(groupName, productType)}
                            />
                            <span id={`${id}-name`} className={c.label}>{p.name}</span>
                        </span>
                        <span id={`${id}-estimate`}>
                            <span className={c.total}>{p.total.toLocaleString()} items</span>
                            <span>&nbsp;·&nbsp;</span>
                            <span className={c.size}>{formatDownloadSize(p)}</span>
                        </span>
                    </label>
                )
        })
        if (sublist.length > 0) {
            sublist.unshift(
                <Typography className={c.header} key={idx}>
                    {groupName}
                </Typography>
            )
            list = list.concat(sublist)
        }
    })

    return list
}

function getSelected(listState, availableOnly = true) {
    const selected = []
    Object.keys(listState).forEach((groupName) => {
        Object.keys(listState[groupName]).forEach((productType) => {
            const p = listState[groupName][productType]
            if (p.checked && (!availableOnly || p.total > 0)) {
                selected.push(productType)
            }
        })
    })
    return selected
}

export function formatDownloadSize({ size, unknownSize }) {
    if (!unknownSize) {return humanFileSize(size)}
    return size > 0 ? `At least ${humanFileSize(size)}` : 'Size unknown'
}

function getSummary(state) {
    const summary = { total: 0, size: 0, unknownSize: 0, productKeys: getSelected(state) }
    Object.keys(state).forEach((groupName) => {
        Object.keys(state[groupName]).forEach((productType) => {
            const p = state[groupName][productType]
            if (p.checked && p.total > 0) {
                summary.total += p.total
                summary.size += p.size
                summary.unknownSize += p.unknownSize
            }
        })
    })
    return summary
}

ProductDownloadSelector.propTypes = { initialProductKeys: PropTypes.arrayOf(PropTypes.string), }

export default ProductDownloadSelector
