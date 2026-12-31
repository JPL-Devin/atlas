import React, { useId } from 'react'
import PropTypes from 'prop-types'
import { useDispatch } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import CopyIcon from '@mui/icons-material/ContentCopy'
import { downloadFilename, downloadTimestamp, scriptExtension, scriptOutputDirectory } from '../../../../core/downloaders/archiveLayout'
import { downloadPreviewTree } from '../../../../core/downloaders/downloadPreviewTree'
import { copyToClipboard } from '../../../../core/utils'
import { setSnackBarText } from '../../../../core/redux/actions/actions'
import DownloadFileExplorer from './DownloadFileExplorer'

export const downloadMethods = ['zip', 'wget', 'curl', 'csv', 'txt']
const exampleTimestamp = downloadTimestamp(new Date('2026-12-04T00:18:31.439Z'))
const bordered = { border: 1, borderColor: 'swatches.grey.grey200', borderRadius: '8px' }
const supporting = { fontSize: 13, lineHeight: 1.45, color: 'swatches.grey.grey600', letterSpacing: 0 }
const code = { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12, overflowWrap: 'anywhere', minWidth: 0 }
const layoutLabel = 'Flat folder per cart item'
const defaultLayoutHelp = 'By default Atlas combines everything into the original archive paths and saves duplicates once.'
const nestedFolderHelp = 'Selected folders keep their own subfolders.'

export default function DownloadPreview({ method, union, onUnion, timestamp, items, productKeys }) {
    const dispatch = useDispatch()
    const layoutDescription = useId()
    const zip = method === 'zip'
    const script = method === 'wget' || method === 'curl'
    const supportsUnion = zip || script
    const stamp = timestamp || exampleTimestamp
    const extension = script ? scriptExtension(method, navigator.userAgent) : method
    const artifact = downloadFilename(method, stamp, extension)
    const root = script ? scriptOutputDirectory(method, stamp) : artifact.replace(/\.zip$/, '')
    const hasFolderItem = items.some(({ type }) => type === 'directory')
    const layoutHelp = `${defaultLayoutHelp} ${hasFolderItem
        ? `Turn on to give each item its own numbered folder instead. ${nestedFolderHelp}`
        : "Turn on to put each item's files directly in its own numbered folder."}`
    const output = union
        ? 'Files are in their original archive folders. Duplicates are saved once.'
        : hasFolderItem
            ? `Each cart item gets its own numbered folder instead of its original archive path. ${nestedFolderHelp}`
            : <>{"Each cart item's files sit directly in its own numbered folder, e.g. "}<Box component="code" sx={code}>0_query/</Box>, without archive subfolders.</>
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
                        '@container (max-width: 360px)': { flexDirection: 'column', alignItems: 'flex-start' },
                        borderRadius: '8px', bgcolor: 'swatches.grey.grey700', color: 'common.white',
                    }}>
                        <Box component="code" sx={code}>{command}</Box>
                        <Button size="small" variant="contained" color="inherit"
                            startIcon={<CopyIcon />} sx={{
                                bgcolor: 'common.white', color: 'accent.secondary', flexShrink: 0, px: 2, minHeight: 32,
                                borderRadius: '5px', textTransform: 'none', fontWeight: 700,
                                '&:hover': { bgcolor: 'swatches.grey.grey150' },
                            }}
                            onClick={async () => {
                                const copied = await copyToClipboard(command)
                                dispatch(setSnackBarText(copied ? 'Run command copied' : 'Could not copy run command', copied ? 'success' : 'warning'))
                            }}>
                            {timestamp ? 'Copy command' : 'Copy example'}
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
            {supportsUnion && items.length > 1 && (
                <FormControlLabel labelPlacement="start" sx={{
                    ...bordered, m: 0, p: '8px 6px 8px 12px', gap: 2, justifyContent: 'space-between', minHeight: 60,
                    bgcolor: union ? 'common.white' : 'swatches.blue.blue50',
                    '&:has(input:focus-visible)': { outline: '2px solid', outlineColor: 'accent.secondary', outlineOffset: 1 },
                }} label={
                    <Box component="span">
                        <Typography component="span" display="block" fontSize={15} fontWeight={700}>{layoutLabel}</Typography>
                        <Typography id={layoutDescription} component="span" sx={{ ...supporting, display: 'block' }}>{layoutHelp}</Typography>
                    </Box>
                } control={<Switch sx={{
                    flexShrink: 0,
                    '& .MuiSwitch-switchBase, & .MuiSwitch-switchBase.Mui-checked': { color: 'common.white' },
                    '& .MuiSwitch-track': { opacity: 1, bgcolor: 'swatches.grey.grey600' },
                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { opacity: 1, bgcolor: 'accent.main' },
                }} inputProps={{ role: 'switch', 'aria-label': layoutLabel, 'aria-describedby': layoutDescription }}
                    checked={!union} onChange={(event) => onUnion(!event.target.checked)} />} />
            )}
            <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, my: 1 }}>
                {steps.map(([title, body], index) => (
                    <Box component="li" key={title} sx={{
                        display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr)', gap: 2,
                        position: 'relative', pb: index === steps.length - 1 ? 0 : 3,
                        '&:not(:last-child)::before': {
                            content: '""', position: 'absolute', top: 24, bottom: 0, left: 11,
                            borderLeft: 2, borderColor: 'swatches.grey.grey200',
                        },
                    }}>
                        <Box aria-hidden="true" sx={{
                            display: 'grid', placeItems: 'center', height: 24, borderRadius: '50%',
                            bgcolor: 'swatches.grey.grey150', color: 'swatches.grey.grey700', fontSize: 13, fontWeight: 700,
                        }}>{index + 1}</Box>
                        <Box><Typography fontSize={14} lineHeight="24px" fontWeight={700}>{title}</Typography>{body}</Box>
                    </Box>
                ))}
            </Box>
            {supportsUnion && <DownloadFileExplorer zip={zip} preview={downloadPreviewTree({ method, union, batch: extension === 'bat', root, items, productKeys })} />}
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
}
