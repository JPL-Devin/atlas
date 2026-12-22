import React, { useMemo } from 'react'
import { useSelector } from 'react-redux'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'
import Button from '@mui/material/Button'
import FormControl from '@mui/material/FormControl'
import ListSubheader from '@mui/material/ListSubheader'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import Tooltip from '@mui/material/Tooltip'

import { useRecordGroup } from '../Group/RecordGroupContext'
import {
    SIS_CATEGORY_ORDER,
    findBestProductForEye,
    getGeometryLabel,
    groupAndDeduplicateProducts,
} from '../../../../core/recordGroups'

const useStyles = makeStyles((theme) => ({
    strip: {
        display: 'grid',
        gridTemplateColumns: '80px minmax(0, 1fr) 80px',
        alignItems: 'center',
        columnGap: '8px',
        minHeight: '36px',
        padding: '4px 10px',
        background: theme.palette.swatches.grey.grey50 || theme.palette.swatches.grey.grey100,
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        boxSizing: 'border-box',
    },
    leftSlot: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-start',
        minWidth: 0,
    },
    selectControl: {
        gridColumn: 2,
        justifySelf: 'center',
        width: '100%',
        minWidth: 0,
    },
    rightSlot: {
        gridColumn: 3,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        minWidth: 0,
    },
    select: {
        fontSize: '12px',
        background: theme.palette.swatches.grey.grey0,
        '& .MuiSelect-select': {
            padding: '4px 28px 4px 8px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
        },
    },
    code: {
        fontFamily: 'monospace',
        fontWeight: 700,
        fontSize: '12px',
        color: theme.palette.accent.main,
        flexShrink: 0,
    },
    desc: {
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey700,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
    },
    metaHint: {
        fontSize: '11px',
        color: theme.palette.swatches.grey.grey500,
        marginLeft: 'auto',
        paddingLeft: '8px',
        flexShrink: 0,
    },
    subheader: {
        fontSize: '11px',
        fontWeight: 700,
        lineHeight: '26px',
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        color: theme.palette.swatches.grey.grey600,
        background: theme.palette.swatches.grey.grey100,
    },
    eyeGroup: {
        display: 'inline-flex',
        borderRadius: '2px',
        overflow: 'hidden',
        border: `1px solid ${theme.palette.swatches.grey.grey300}`,
        background: theme.palette.swatches.grey.grey0,
        flexShrink: 0,
    },
    eyeBtn: {
        minWidth: '28px',
        height: '26px',
        padding: '0 7px',
        fontSize: '11px',
        fontWeight: 600,
        borderRadius: 0,
        textTransform: 'uppercase',
        color: theme.palette.swatches.grey.grey700,
        '&:not(:last-child)': {
            borderRight: `1px solid ${theme.palette.swatches.grey.grey300}`,
        },
    },
    eyeBtnActive: {
        background: `${theme.palette.accent.main} !important`,
        color: `${theme.palette.swatches.grey.grey0} !important`,
        '&:hover': {
            background: `${theme.palette.accent.secondary} !important`,
        },
    },
    allBtn: {
        flexShrink: 0,
        fontSize: '12px',
        lineHeight: '16px',
        minWidth: 0,
        padding: '3px 8px',
        borderRadius: '2px',
        textTransform: 'none',
        whiteSpace: 'nowrap',
        color: `${theme.palette.accent.main} !important`,
        borderColor: `${theme.palette.swatches.grey.grey300} !important`,
        background: theme.palette.swatches.grey.grey0,
        '&:hover': {
            borderColor: `${theme.palette.accent.main} !important`,
            background: theme.palette.swatches.blue.blue50,
        },
    },
}))

const EYE_SHORT = {
    left: 'L',
    right: 'R',
    anaglyph: 'Anaglyph',
    colorglyph: 'Color',
}

const GroupQuickSwitcher = () => {
    const c = useStyles()
    const recordGroup = useRecordGroup()
    const recordViewTab = useSelector((state) => state.get('recordViewTab'))

    const currentItem = recordGroup?.currentItem
    const currentUri = recordGroup?.currentUri
    const items = useMemo(() => recordGroup?.items || [], [recordGroup?.items])
    const availableEyes = recordGroup?.availableEyes || []
    const totalHits = recordGroup?.totalHits || items.length

    // Keep dropdown focused on the current eye (and thumbnail mode) so switching product types is 1-click.
    const options = useMemo(() => {
        if (!items.length) {
            return []
        }
        const eyeFilter =
            currentItem?.eye && currentItem.eye !== 'mono' && availableEyes.length > 1
                ? currentItem.eye
                : 'all'
        return groupAndDeduplicateProducts(items, {
            eye: eyeFilter,
            geometry: 'all',
            includeThumbnails: Boolean(currentItem?.isThumbnail),
            currentUri,
        })
    }, [items, currentItem, availableEyes.length, currentUri])

    const groupedOptions = useMemo(() => {
        const byCat = new Map()
        for (const opt of options) {
            if (!byCat.has(opt.category)) {
                byCat.set(opt.category, [])
            }
            byCat.get(opt.category).push(opt)
        }
        return SIS_CATEGORY_ORDER.filter((cat) => byCat.has(cat)).map((cat) => ({
            category: cat,
            items: byCat.get(cat),
        }))
    }, [options])

    if (!recordGroup?.hasGroup) {
        return null
    }

    const selectedValue = options.some((o) => o.uri === currentUri) ? currentUri : ''

    const menuItems = []
    for (const group of groupedOptions) {
        menuItems.push(
            <ListSubheader key={`cat-${group.category}`} className={c.subheader} disableSticky>
                {group.category}
            </ListSubheader>
        )
        for (const item of group.items) {
            const geomSuffix = item.geometry !== 'raw' ? getGeometryLabel(item.geometry) : null
            const countSuffix = item.instanceCount > 1 ? `×${item.instanceCount}` : null
            const hint = [geomSuffix, countSuffix].filter(Boolean).join(' · ')
            menuItems.push(
                <MenuItem key={item.uri} value={item.uri} dense>
                    <span className={c.code}>{item.productType}</span>
                    <span className={c.desc} style={{ marginLeft: 8 }}>
                        {item.shortName}
                    </span>
                    {hint && <span className={c.metaHint}>{hint}</span>}
                </MenuItem>
            )
        }
    }

    return (
        <div className={c.strip} aria-label="group product switcher">
            <div className={c.leftSlot}>
                {availableEyes.length > 1 && (
                    <div className={c.eyeGroup} role="group" aria-label="switch camera eye">
                        {availableEyes.map((eye) => {
                            const active = currentItem?.eye === eye
                            const target = active
                                ? null
                                : findBestProductForEye(items, currentItem, eye)
                            return (
                                <Tooltip key={eye} title={`Switch to ${eye} eye`} arrow>
                                    <span>
                                        <Button
                                            size="small"
                                            className={`${c.eyeBtn} ${
                                                active ? c.eyeBtnActive : ''
                                            }`}
                                            aria-label={`switch to ${eye} eye`}
                                            aria-pressed={active}
                                            disabled={!active && !target}
                                            onClick={() => {
                                                if (target) {
                                                    recordGroup.switchProduct(target.uri)
                                                }
                                            }}
                                        >
                                            {EYE_SHORT[eye] || eye}
                                        </Button>
                                    </span>
                                </Tooltip>
                            )
                        })}
                    </div>
                )}
            </div>

            <FormControl size="small" className={c.selectControl}>
                <Select
                    className={c.select}
                    value={selectedValue}
                    displayEmpty
                    onChange={(e) => recordGroup.switchProduct(e.target.value)}
                    inputProps={{ 'aria-label': 'switch group product type' }}
                    MenuProps={{
                        PaperProps: {
                            style: { maxHeight: 360, maxWidth: 460 },
                        },
                    }}
                    renderValue={(val) => {
                        const match = options.find((o) => o.uri === val) || currentItem
                        if (!match) {
                            return 'Select product'
                        }
                        return (
                            <>
                                <span className={c.code}>{match.productType}</span>
                                <span className={c.desc}>{match.shortName}</span>
                                {match.geometry !== 'raw' && (
                                    <span className={c.metaHint}>
                                        {getGeometryLabel(match.geometry)}
                                    </span>
                                )}
                            </>
                        )
                    }}
                >
                    {menuItems}
                </Select>
            </FormControl>

            <div className={c.rightSlot}>
                {recordViewTab !== 'product group' && (
                    <Button
                        size="small"
                        variant="outlined"
                        className={c.allBtn}
                        aria-label="open product group tab"
                        onClick={recordGroup.openGroupTab}
                    >
                        All {totalHits}
                    </Button>
                )}
            </div>
        </div>
    )
}

GroupQuickSwitcher.propTypes = {
    recordData: PropTypes.object,
}

export default GroupQuickSwitcher
