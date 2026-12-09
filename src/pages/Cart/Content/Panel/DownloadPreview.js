import React from 'react'
import PropTypes from 'prop-types'
import { useDispatch } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import CopyIcon from '@mui/icons-material/ContentCopy'
import MergeIcon from '@mui/icons-material/CallMerge'
import { downloadFilename, downloadTimestamp, scriptExtension, scriptOutputDirectory } from '../../../../core/downloaders/archiveLayout'
import { downloadPreviewTree } from '../../../../core/downloaders/downloadPreviewTree'
import { copyToClipboard, humanFileSize } from '../../../../core/utils'
import { setSnackBarText } from '../../../../core/redux/actions/actions'
import DownloadFileExplorer from './DownloadFileExplorer'

export const downloadMethods = ['zip', 'wget', 'curl', 'csv', 'txt']
const exampleTimestamp = downloadTimestamp(new Date('2026-12-04T00:18:31.439Z'))
const bordered = { border: 1, borderColor: 'swatches.grey.grey200', borderRadius: '8px' }
const supporting = { fontSize: 13, lineHeight: 1.45, color: 'swatches.grey.grey600', letterSpacing: 0 }
const code = { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12, overflowWrap: 'anywhere', minWidth: 0 }
const format = (number) => Number.isFinite(number) ? number.toLocaleString('en-US') : 'Unknown'

export default function DownloadPreview({ method, union, onUnion, timestamp, items, productKeys, summary }) {
    const dispatch = useDispatch()
    const zip = method === 'zip'
    const script = method === 'wget' || method === 'curl'
    const supportsUnion = zip || script
    const stamp = timestamp || exampleTimestamp
    const extension = script ? scriptExtension(method, union, navigator.userAgent) : method
    const artifact = downloadFilename(method, stamp, extension)
    const root = script ? scriptOutputDirectory(method, stamp) : artifact.replace(/\.zip$/, '')
    const output = union
        ? 'Keep original archive paths and store identical products once.'
        : zip ? 'Use separate folders for cart entries.' : 'Use one output folder and keep relative subfolders for folder items.'
    const instruction = zip ? 'Use your operating system’s unzip tool.'
        : method === 'csv' ? 'Import the download_url column into your download tool.'
            : 'Give the URL list to your download tool.'
    const command = extension === 'bat' ? artifact : 'bash ' + artifact
    const steps = [
        [
            zip ? 'Atlas saves one ZIP' : extension === 'bat' ? 'Atlas saves a Windows batch script'
                : script ? 'Atlas saves a shell script' : 'Atlas saves a URL list',
            <Typography key="artifact" component="p" sx={{ ...supporting, ...code }}>
                {!timestamp && 'Example: '}<span>{artifact}</span>
            </Typography>,
        ],
        [
            zip ? 'Unzip the saved archive' : script ? 'Run the downloaded script' : 'Open the exported list',
            script ? (
                <>
                    <Typography component="p" sx={supporting}>
                        {method === 'curl' ? 'Requires curl 7.73.0+.' : 'Requires wget.'}{' '}
                        Run from the folder containing the script.{extension === 'sh' && ' On Windows, use WSL.'}
                        {!timestamp && ' Replace the example filename with your saved filename.'}
                    </Typography>
                    <Box sx={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, p: 2, mt: 2,
                        borderRadius: '8px', bgcolor: 'swatches.grey.grey700', color: 'common.white',
                    }}>
                        <Box component="code" sx={code}>{command}</Box>
                        <Button size="small" variant="contained" color="inherit" aria-label="Copy run command"
                            startIcon={<CopyIcon />} sx={{
                                bgcolor: 'common.white', color: 'accent.secondary', flexShrink: 0, px: 2, minHeight: 32,
                                borderRadius: '5px', textTransform: 'none', fontWeight: 700,
                                '&:hover': { bgcolor: 'swatches.blue.blue100' },
                            }}
                            onClick={async () => {
                                const copied = await copyToClipboard(command)
                                dispatch(setSnackBarText(copied ? 'Run command copied' : 'Could not copy run command', copied ? 'success' : 'warning'))
                            }}>
                            Copy
                        </Button>
                    </Box>
                </>
            ) : <Typography component="p" sx={supporting}>{instruction}</Typography>,
        ],
        [
            supportsUnion ? 'Find your product files' : 'Your tool saves the products',
            <Typography key="destination" component="p" sx={supporting}>
                {supportsUnion ? output : 'Atlas saves only the list. Your download tool chooses where product files go.'}
            </Typography>,
        ],
    ]

    return (
        <Box sx={{ display: 'grid', gap: 3, mb: 4, minWidth: 0 }}>
            {supportsUnion && (
                <>
                    <FormControlLabel labelPlacement="start" sx={{
                        ...bordered, m: 0, p: '8px 6px 8px 12px', gap: 2, justifyContent: 'space-between', minHeight: 60,
                        bgcolor: union ? 'swatches.blue.blue50' : 'common.white',
                        '&:has(input:focus-visible)': { outline: '2px solid', outlineColor: 'accent.secondary', outlineOffset: 1 },
                    }} label={
                        <Box component="span">
                            <Typography component="span" display="block" fontSize={15} fontWeight={700}>Union all by archive path</Typography>
                            <Typography component="span" sx={{ ...supporting, display: 'block' }}>{output}</Typography>
                        </Box>
                    } control={<Switch sx={{ flexShrink: 0 }} inputProps={{ role: 'switch', 'aria-label': 'Union all by archive path' }}
                        checked={union} onChange={(event) => onUnion(event.target.checked)} />} />
                    <Box sx={{ ...bordered, p: 3, borderColor: 'swatches.blue.blue200', bgcolor: 'swatches.blue.blue50' }}>
                        <Typography sx={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 14, fontWeight: 700, color: 'accent.secondary' }}>
                            <MergeIcon sx={{ fontSize: 18, flexShrink: 0 }} /> {union ? 'Union removes overlapping products' : 'Union is off'}
                        </Typography>
                        <Typography component="p" sx={{ ...supporting, mt: 1 }}>
                            {union ? 'Exact savings aren’t known until Atlas resolves the matches.' : 'Overlapping results can appear more than once.'}
                        </Typography>
                        <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 2, m: 0, mt: 2 }}>
                            {[
                                ['Matched files', format(summary.total)],
                                ['Size before dedupe', Number.isFinite(summary.size) ? humanFileSize(summary.size) : 'Unknown'],
                                union ? ['Unique total', 'Unknown'] : ['Overlap handling', 'Not merged'],
                            ].map(([label, value]) => (
                                <Box key={label} sx={{ display: 'grid', alignContent: 'start', borderTop: 1, borderColor: 'swatches.blue.blue200', pt: 2, overflowWrap: 'anywhere' }}>
                                    <Typography component="dt" sx={{ ...supporting, fontSize: 12, gridRow: 2 }}>{label}</Typography>
                                    <Typography component="dd" sx={{ m: 0, fontSize: 16, lineHeight: 1.25, fontWeight: 700, fontVariantNumeric: 'tabular-nums', gridRow: 1 }}>{value}</Typography>
                                </Box>
                            ))}
                        </Box>
                    </Box>
                </>
            )}
            <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, my: 1 }}>
                {steps.map(([title, body], index) => (
                    <Box component="li" key={title} sx={{
                        display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr)', gap: 2,
                        position: 'relative', pb: index === steps.length - 1 ? 0 : 3,
                        '&:not(:last-child)::before': {
                            content: '""', position: 'absolute', top: 24, bottom: 0, left: 11,
                            borderLeft: 2, borderColor: 'swatches.blue.blue200',
                        },
                    }}>
                        <Box aria-hidden="true" sx={{
                            display: 'grid', placeItems: 'center', height: 24, borderRadius: '50%',
                            bgcolor: 'swatches.blue.blue100', color: 'accent.secondary', fontSize: 13, fontWeight: 700,
                        }}>{index + 1}</Box>
                        <Box><Typography fontSize={14} lineHeight="24px" fontWeight={700}>{title}</Typography>{body}</Box>
                    </Box>
                ))}
            </Box>
            {supportsUnion && <DownloadFileExplorer zip={zip} preview={downloadPreviewTree({ method, union, root, items, productKeys })} />}
            {!zip && <Typography sx={supporting}>
                Large exports may save multiple files (up to 500,000 lines per file).
                {method === 'csv' && ' Columns: filename, size, uri, download_url.'}
            </Typography>}
        </Box>
    )
}

DownloadPreview.propTypes = {
    method: PropTypes.oneOf(downloadMethods).isRequired,
    union: PropTypes.bool,
    onUnion: PropTypes.func.isRequired,
    timestamp: PropTypes.string,
    items: PropTypes.array.isRequired,
    productKeys: PropTypes.arrayOf(PropTypes.string).isRequired,
    summary: PropTypes.shape({ total: PropTypes.number, size: PropTypes.number }).isRequired,
}
