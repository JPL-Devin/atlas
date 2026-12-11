import React, { useState } from 'react'
import PropTypes from 'prop-types'

import { makeStyles } from '@mui/styles'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormControl from '@mui/material/FormControl'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'

import BrowserTab from './Tabs/Browser/Browser'
import CURLTab from './Tabs/CURL/CURL'
import WGETTab from './Tabs/WGET/WGET'
import CSVTab from './Tabs/CSV/CSV'
import TXTTab from './Tabs/TXT/TXT'
import DownloadPreview, { downloadMethods } from './DownloadPreview'
import clsx from 'clsx'
import DownloadStepHeading from '../../../../components/ProductDownloadSelector/DownloadStepHeading'
import { uniqueProductCount } from '../../../../core/downloaders/downloadPreviewTree'
import { humanFileSize } from '../../../../core/utils'

const useStyles = makeStyles((theme) => ({
    root: {
        padding: theme.spacing(4),
    },
    radioGroupContainer: {
        width: '100%',
        boxSizing: 'border-box',
    },
    radioGroup: {
        gap: theme.spacing(2),
    },
    radioOption: {
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'borderRadius': 8,
        'padding': '6px 12px 6px 4px',
        'minHeight': 48,
        'boxSizing': 'border-box',
        'margin': 0,
        'transition': 'border-color 0.2s, background-color 0.2s',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        '&:hover:not(.selected)': {
            borderColor: theme.palette.accent.main,
            backgroundColor: theme.palette.swatches.grey.grey100,
        },
        '&:has(input:focus-visible)': {
            outline: `2px solid ${theme.palette.accent.secondary}`,
            outlineOffset: 1,
        },
        '&.selected': {
            border: `1px solid ${theme.palette.accent.main}`,
            backgroundColor: theme.palette.swatches.blue.blue50,
        },
    },
    radioLabelContent: {
        display: 'flex',
        flexDirection: 'column',
    },
    radioTitle: {
        fontSize: '14px',
        fontWeight: 'bold',
        color: theme.palette.common.black,
    },
    radioDescription: {
        fontSize: '12px',
        color: theme.palette.swatches.grey.grey600,
        lineHeight: '1.4',
    },
    tabPanels: {
        position: 'relative',
        padding: 0,
    },
    borderBottom: {
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey150}`,
    },
    radio: {
        'color': theme.palette.swatches.grey.grey500,
        'padding': 8,
        'transition': 'color 0.2s',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        '&.Mui-checked': {
            color: theme.palette.accent.main,
        },
    },
}))

const DownloadMethodTabs = ({
    selectedDownloadMethodIndex,
    onChange,
    selectorRef,
    selectionCount,
    union,
    setUnion,
    items,
    productKeys,
    summary,
    hiddenChecked,
}) => {
    const c = useStyles()
    const [script, setScript] = useState(null)
    const method = downloadMethods[selectedDownloadMethodIndex]
    const showUniqueTotal = union && (method === 'zip' || method === 'wget' || method === 'curl')
    const unique = showUniqueTotal ? uniqueProductCount(items, productKeys) : null
    const sizeIncomplete = summary.unknownSize > 0 || summary.unknownFolders > 0
    const sizeEstimate = sizeIncomplete && !summary.size ? 'Unknown'
        : `${sizeIncomplete ? '≥ ' : ''}${humanFileSize(summary.size)}`
    const metrics = [
        ['Matched files', !Number.isFinite(summary.total) || (summary.unknownFolders && !summary.total)
            ? 'Unknown' : `${summary.unknownFolders ? '≥ ' : ''}${summary.total.toLocaleString('en-US')}`],
        [showUniqueTotal ? 'Pre-dedupe size' : 'Estimated size', sizeEstimate],
        ...(showUniqueTotal ? [['Unique files', unique?.toLocaleString('en-US') ?? 'At download', unique == null ? 'Calculated at download' : undefined]] : []),
    ]
    const compactSummary = `@container (max-width: ${showUniqueTotal ? 400 : 315}px)`

    const methods = [
        {
            value: 0,
            title: 'ZIP',
            description: 'Download files as a compressed ZIP archive through your browser',
        },
        {
            value: 1,
            title: 'WGET',
            description: 'Use wget command-line tool to download files',
        },
        {
            value: 2,
            title: 'CURL',
            description: 'Use curl command-line tool to download files',
        },
        {
            value: 3,
            title: 'CSV',
            description: 'Download a CSV file containing URLs for all products',
        },
        {
            value: 4,
            title: 'TXT',
            description: 'Download a text file containing URLs for all products',
        },
    ]

    const handleRadioChange = (event) => {
        const newValue = parseInt(event.target.value, 10)
        onChange(event, newValue)
    }

    return (
        <>
            <div className={clsx(c.root, c.borderBottom)}>
                <DownloadStepHeading number={2}>Select a download method:</DownloadStepHeading>
                <div className={c.radioGroupContainer}>
                    <FormControl component="fieldset" fullWidth>
                        <RadioGroup
                            aria-label="cart download method selection"
                            value={
                                selectedDownloadMethodIndex !== null
                                    ? selectedDownloadMethodIndex
                                    : ''
                            }
                            onChange={handleRadioChange}
                            className={c.radioGroup}
                        >
                            {methods.map((method) => (
                                <FormControlLabel
                                    key={method.value}
                                    value={method.value}
                                    className={clsx(c.radioOption, {
                                        selected: selectedDownloadMethodIndex === method.value,
                                    })}
                                    control={<Radio className={c.radio} />}
                                    label={
                                        <Box className={c.radioLabelContent}>
                                            <Typography className={c.radioTitle}>
                                                {method.title}
                                            </Typography>
                                            {method.description && (
                                                <Typography className={c.radioDescription}>
                                                    {method.description}
                                                </Typography>
                                            )}
                                        </Box>
                                    }
                                />
                            ))}
                        </RadioGroup>
                    </FormControl>
                </div>
            </div>
            {selectedDownloadMethodIndex !== null && (
                <div className={clsx(c.root)}>
                    <DownloadStepHeading number={3}>Review and download</DownloadStepHeading>
                    <DownloadPreview
                        method={method}
                        union={union}
                        onUnion={setUnion}
                        items={items}
                        productKeys={productKeys}
                        timestamp={script?.method === selectedDownloadMethodIndex && script.union === union ? script.timestamp : undefined}
                    />
                    {hiddenChecked > 0 && <Typography component="p" sx={{ fontSize: 13, mb: 2 }}>
                        Includes {hiddenChecked} selected {hiddenChecked === 1 ? 'item' : 'items'} hidden by filters.
                    </Typography>}
                    <Box role="group" aria-label="Download summary" aria-live="polite" aria-atomic="true" sx={{
                        containerType: 'inline-size', mb: 2, border: 1, borderColor: 'swatches.grey.grey200',
                        borderRadius: 2, bgcolor: 'swatches.grey.grey100',
                    }}>
                        <Box component="dl" sx={{
                            display: 'grid', gridTemplateColumns: `repeat(${metrics.length}, minmax(max-content, 1fr))`,
                            m: 0, [compactSummary]: { gridTemplateColumns: '1fr' },
                        }}>
                            {metrics.map(([label, value, detail]) => (
                                <Box key={label} sx={{
                                    display: 'flex', flexDirection: 'column', gap: 0.5, px: 3, py: 2, whiteSpace: 'nowrap',
                                    '& + &': { borderInlineStart: 1, borderColor: 'swatches.grey.grey200' },
                                    [compactSummary]: {
                                        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
                                        '& + &': { borderInlineStart: 0, borderTop: 1, borderColor: 'swatches.grey.grey200' },
                                    },
                                }}>
                                    <Typography component="dt" sx={{ fontSize: 13, color: 'swatches.grey.grey600' }}>{label}</Typography>
                                    <Typography component="dd" title={detail} sx={{
                                        m: 0, fontSize: 20, lineHeight: 1.25, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                                    }}>{value}</Typography>
                                </Box>
                            ))}
                        </Box>
                        {sizeIncomplete && <Typography component="p" sx={{
                            borderTop: 1, borderColor: 'swatches.grey.grey200',
                            px: 3, py: 1.5, fontSize: 12, color: 'swatches.grey.grey600',
                        }}>
                            {summary.size > 0 && 'Size is a minimum. '}
                            {summary.unknownSize > 0 && `No size available for ${summary.unknownSize.toLocaleString()} matched ${summary.unknownSize === 1 ? 'file' : 'files'}. `}
                            {summary.unknownFolders > 0 && 'Some selected folders have not been measured.'}
                        </Typography>}
                    </Box>
                    <div className={c.tabPanels}>
                        <BrowserTab
                            value={selectedDownloadMethodIndex}
                            index={0}
                            union={union}
                            selectorRef={selectorRef}
                            selectionCount={selectionCount}
                        />
                        <WGETTab
                            value={selectedDownloadMethodIndex}
                            index={1}
                            union={union}
                            selectorRef={selectorRef}
                            selectionCount={selectionCount}
                            onScriptTimestamp={(timestamp) => setScript({ method: 1, union, timestamp })}
                        />
                        <CURLTab
                            value={selectedDownloadMethodIndex}
                            index={2}
                            union={union}
                            selectorRef={selectorRef}
                            selectionCount={selectionCount}
                            onScriptTimestamp={(timestamp) => setScript({ method: 2, union, timestamp })}
                        />
                        <CSVTab
                            value={selectedDownloadMethodIndex}
                            index={3}
                            selectorRef={selectorRef}
                            selectionCount={selectionCount}
                        />
                        <TXTTab
                            value={selectedDownloadMethodIndex}
                            index={4}
                            selectorRef={selectorRef}
                            selectionCount={selectionCount}
                        />
                    </div>
                </div>
            )}
        </>
    )
}

DownloadMethodTabs.propTypes = {
    selectedDownloadMethodIndex: PropTypes.number,
    onChange: PropTypes.func.isRequired,
    selectorRef: PropTypes.object,
    selectionCount: PropTypes.number,
    productKeys: PropTypes.arrayOf(PropTypes.string),
    summary: PropTypes.shape({ total: PropTypes.number, size: PropTypes.number, unknownSize: PropTypes.number, unknownFolders: PropTypes.number }).isRequired,
    hiddenChecked: PropTypes.number,
    union: PropTypes.bool,
    setUnion: PropTypes.func,
    items: PropTypes.arrayOf(PropTypes.object),
}

export default DownloadMethodTabs
