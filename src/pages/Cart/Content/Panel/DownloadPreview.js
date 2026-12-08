import React from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import ArchiveIcon from '@mui/icons-material/ArchiveOutlined'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined'
import {
    archiveRelativePath,
    downloadFilename,
    downloadTimestamp,
} from '../../../../core/downloaders/archiveLayout'

export const downloadMethods = ['zip', 'wget', 'curl', 'csv', 'txt']
const tier = {
    display: 'block',
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: '.08em',
    textTransform: 'uppercase',
    color: 'swatches.grey.grey600',
}
const monospace = 'ui-monospace, Consolas, monospace'
const exampleTimestamp = downloadTimestamp(new Date('2026-12-04T00:18:31.439Z'))

export default function DownloadPreview({ method, union, onUnion, filename, items = [] }) {
    const zip = method === 'zip'
    const script = method === 'wget' || method === 'curl'
    const supportsUnion = zip || script
    const windows = script && method === 'curl' && !union && navigator.userAgent.includes('Windows')
    const artifact =
        filename ||
        downloadFilename(method, exampleTimestamp, script ? (windows ? 'bat' : 'sh') : method)
    const exampleUri = items.find(({ item }) => item?.uri && !item.uri.endsWith('/'))?.item.uri
    const archivePath = archiveRelativePath(exampleUri) || 'bundle/data/sol/product.img'
    const basename = archivePath.split('/').pop()
    const result = [
        artifact.replace(/\.[^.]+$/, '') + '/',
        (zip ? '├── ' : '└── ') + (union ? archivePath : zip ? '0_query/' + basename : basename),
        zip ? '└── metadata.json' : null,
    ]
        .filter(Boolean)
        .join('\n')
    const next = zip
        ? 'Unzip into a folder'
        : script
          ? artifact.endsWith('.bat')
              ? 'Run: ' + artifact
              : 'Run: source ' + artifact
          : method === 'csv'
            ? 'Import the download_url column into your tool'
            : 'Give the URL list to your download tool'
    return (
        <Box sx={{ my: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
            {supportsUnion && onUnion && (
                <FormControlLabel
                    label="Union all by archive path"
                    control={
                        <Switch
                            inputProps={{ role: 'switch' }}
                            checked={union}
                            onChange={(event) => onUnion(event.target.checked)}
                        />
                    }
                />
            )}
            {supportsUnion && onUnion && (
                <Typography variant="body2" sx={{ mb: 1, color: 'swatches.grey.grey600' }}>
                    Keep products in their original archive folders and include each unique product
                    once.
                </Typography>
            )}
            <Box
                sx={{
                    p: 1.5,
                    border: 1,
                    borderColor: 'swatches.grey.grey200',
                    borderRadius: '5px',
                    bgcolor: 'swatches.grey.grey100',
                }}
            >
                <Typography variant="caption" sx={tier}>
                    1 · What {filename ? 'Atlas saved' : 'you download'}
                </Typography>
                <Box
                    component="code"
                    sx={{
                        'display': 'flex',
                        'alignItems': 'start',
                        'gap': 0.75,
                        'mt': 0.5,
                        'fontFamily': monospace,
                        'fontSize': 11,
                        'fontWeight': 600,
                        'color': 'swatches.grey.grey800',
                        '& svg': { flexShrink: 0, fontSize: 15, color: 'accent.secondary' },
                    }}
                >
                    {zip ? <ArchiveIcon /> : <DescriptionIcon />}
                    <span>{artifact}</span>
                </Box>
                <Typography
                    variant="body2"
                    sx={{
                        display: 'flex',
                        alignItems: 'start',
                        gap: 0.75,
                        py: 0.75,
                        my: 1,
                        borderTop: 1,
                        borderBottom: 1,
                        borderColor: 'swatches.grey.grey200',
                        color: 'swatches.grey.grey800',
                        fontSize: 12,
                        fontWeight: 600,
                    }}
                >
                    <ArrowDownwardIcon sx={{ fontSize: 15, color: 'accent.secondary' }} />
                    {next}
                </Typography>
                <Typography variant="caption" sx={tier}>
                    2 · Example resulting files
                </Typography>
                {supportsUnion ? (
                    <>
                        <Box
                            component="pre"
                            aria-label="Example file tree"
                            tabIndex={0}
                            sx={{
                                mt: 0.75,
                                mb: 0,
                                overflowX: 'auto',
                                whiteSpace: 'pre',
                                overflowWrap: 'normal',
                                fontFamily: monospace,
                                fontSize: 11,
                                lineHeight: 1.65,
                                color: 'swatches.grey.grey800',
                                bgcolor: 'white',
                                border: 1,
                                borderColor: 'swatches.grey.grey200',
                                borderRadius: 1,
                                p: 1,
                            }}
                        >
                            {result}
                        </Box>
                        <Typography variant="caption" sx={{ color: 'swatches.grey.grey600' }}>
                            Scroll sideways for long paths.
                        </Typography>
                    </>
                ) : (
                    <Typography variant="body2" sx={{ mt: 0.75, fontSize: 12 }}>
                        Atlas saves only the list. Your download tool chooses where product files
                        go.
                    </Typography>
                )}
            </Box>
        </Box>
    )
}

DownloadPreview.propTypes = {
    method: PropTypes.oneOf(downloadMethods).isRequired,
    union: PropTypes.bool,
    onUnion: PropTypes.func,
    filename: PropTypes.string,
    items: PropTypes.arrayOf(PropTypes.object),
}
