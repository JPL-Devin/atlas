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
import { Typography } from '@mui/material'
import Checkbox from '@mui/material/Checkbox'

import WarningIcon from '@mui/icons-material/Warning'

const useStyles = makeStyles((theme) => ({
    root: {
        padding: `${theme.spacing(2)} ${theme.spacing(3)}`,
        background: 'white',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    title: {
        fontSize: '16px',
        fontWeight: 'bold',
        marginBottom: theme.spacing(3),
    },
    header: {
        fontWeight: 'bold',
        marginTop: 8,
    },
    item: {
        'display': 'flex',
        'justifyContent': 'space-between',
        'alignItems': 'center',
        'gap': 8,
        'marginTop': 4,
        'padding': '2px 8px 2px 2px',
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'borderRadius': 5,
        'cursor': 'pointer',
        '&:has(input:checked)': { background: theme.palette.swatches.blue.blue50, borderColor: theme.palette.swatches.blue.blue200 },
        '&:focus-within': { outline: `2px solid ${theme.palette.accent.secondary}`, outlineOffset: 1 },
        '& > span': {
            display: 'flex',
            alignItems: 'center',
        },
        '& > span:last-child': { flexShrink: 0, fontSize: 12 },
        'lineHeight': '1.4',
    },
    checkbox: {},
    label: {
        lineHeight: '27px',
    },
    total: {
        fontStyle: 'italic',
    },
    totalTitle: {
        fontWeight: 'bold',
    },
    size: {
        fontWeight: 'bold',
    },
    summary: {
        display: 'flex',
        justifyContent: 'flex-end',
        marginTop: '21px',
    },
    hidden: {
        display: 'none',
    },
    sizeWarning: {
        display: 'flex',
        width: '100%',
        background: theme.palette.swatches.yellow.yellow700,
        padding: '16px 16px 16px 0px',
        boxSizing: 'border-box',
        marginTop: '16px',
        marginBottom: '8px',
        borderRadius: '3px',
        boxShadow: '0px 2px 2px 0px rgba(0, 0, 0, 0.1)',
    },
    sizeWarningIcon: {
        'width': '80px',
        'margin': 'auto',
        'textAlign': 'center',
        '& svg': {
            fontSize: '42px',
        },
    },
    sizeWarningMessage: {
        'flex': 1,
        'fontSize': '15px',
        'letterSpacing': '0.25px',
        '& a': {
            fontWeight: 'bold',
        },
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
                let total = 0
                checkedCart.forEach((c) => {
                    const related = c.item?.related || {}
                    if (related[productType]) {
                        if (related[productType].value != null) {
                            size += related[productType].value
                        } else if (related[productType].size != null) {
                            size += related[productType].size
                        } else {
                            sizeComplete = false
                        }

                        if (c.type === 'image' || c.type === 'file') {
                            total++
                        } else if (related[productType].count != null) {
                            total += related[productType].count
                        }
                    }
                })
                nextListState[groupName][productType].size = size
                nextListState[groupName][productType].sizeComplete = sizeComplete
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
        if (typeof onSelection === 'function')
            onSelection((getSelected(nextListState) || []).length)
    }

    return (
        <div className={clsx(c.root, { [c.hidden]: hidden })}>
            <Typography className={c.title}>
                1. Select the products to include in your download:
            </Typography>
            <div className={c.list}>{makeSelectors(listState, onCheck, selectorId)}</div>
            <div className={c.summary}>
                <div className={c.totalTitle}>Total:&nbsp;</div>
                <div className={c.total}>{summary.total} items</div>
                <div>&nbsp;|&nbsp;</div>
                <div className={c.size}>{humanFileSize(summary.size)}</div>
            </div>
            {summary.total > MAX_BULK_DOWNLOAD_COUNT && (
                <div className={c.sizeWarning}>
                    <div className={c.sizeWarningIcon}>
                        <WarningIcon />
                    </div>
                    <div className={c.sizeWarningMessage}>
                        Your download exceeds {MAX_BULK_DOWNLOAD_COUNT} items and may be throttled.
                        If you need to perform a large download within a reasonable time, please
                        reach out to the PDS-IMG node at{' '}
                        <a href={`mailto:${EMAIL_CONTACT}?subject=Bulk%20Download%20Request`}>
                            {EMAIL_CONTACT}
                        </a>
                    </div>
                </div>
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
                                onChange={() => onCheck(groupName, productType)}
                            />
                            <span className={c.label}>{p.name}</span>
                        </span>
                        <span aria-hidden="true">
                            <span className={c.total}>{p.total} items</span>
                            <span>&nbsp;|&nbsp;</span>
                            <span className={c.size}>{humanFileSize(p.size)}</span>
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

function getSelected(listState) {
    const selected = []
    Object.keys(listState).forEach((groupName) => {
        Object.keys(listState[groupName]).forEach((productType) => {
            const p = listState[groupName][productType]
            if (p.checked) {
                selected.push(productType)
            }
        })
    })
    return selected
}

function getSummary(state) {
    const summary = { total: 0, size: 0 }
    Object.keys(state).forEach((groupName) => {
        Object.keys(state[groupName]).forEach((productType) => {
            const p = state[groupName][productType]
            if (p.checked) {
                summary.total += p.total
                summary.size += p.size
            }
        })
    })
    return summary
}

ProductDownloadSelector.propTypes = { initialProductKeys: PropTypes.arrayOf(PropTypes.string), }

export default ProductDownloadSelector
