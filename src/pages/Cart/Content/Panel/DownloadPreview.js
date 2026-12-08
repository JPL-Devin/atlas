import React from 'react'
import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import { archiveRelativePath, downloadFilename } from '../../../../core/downloaders/archiveLayout'

export const downloadMethods = ['zip', 'wget', 'curl', 'csv', 'txt']

export default function DownloadPreview({ method, union, onUnion, filename, items = [] }) {
    const zip = method === 'zip'
    const script = method === 'wget' || method === 'curl'
    const supportsUnion = zip || script
    const windows = script && method === 'curl' && !union && navigator.userAgent.includes('Windows')
    const artifact = filename || downloadFilename(method, '{timestamp}', script ? (windows ? 'bat' : 'sh') : method)
    const exampleUri = items.find(({ item }) => item?.uri && !item.uri.endsWith('/'))?.item.uri
    const archivePath = archiveRelativePath(exampleUri) || 'bundle/data/sol/product.img'
    const basename = archivePath.split('/').pop()
    const result = !supportsUnion
        ? 'Atlas saves only the list. Your download tool chooses where product files go.'
        : [
            artifact.replace(/\.[^.]+$/, '') + '/',
            '├── ' + (union ? archivePath : zip ? '0_query/' + basename : basename),
            zip ? '└── metadata.json' : null,
        ].filter(Boolean).join('\n')
    const next = zip ? 'Unzip into a folder'
        : script ? (artifact.endsWith('.bat') ? 'Run: ' + artifact : 'Run: source ' + artifact)
        : method === 'csv' ? 'Import the download_url column into your tool'
        : 'Give the URL list to your download tool'
    return (
        <Box sx={{ p: 1.5, my: 1, border: '1px solid #dbe1eb', borderRadius: 1, bgcolor: '#f4f7fc', overflowWrap: 'anywhere' }}>
            {supportsUnion && onUnion && <FormControlLabel label="Union all by archive path" control={<Switch inputProps={{ role: 'switch' }} checked={union} onChange={(event) => onUnion(event.target.checked)} />} />}
            {supportsUnion && union && <Typography variant="body2">Preserves archive paths and merges identical products. Totals are estimates before deduplication.</Typography>}
            <Typography variant="body2" fontWeight="bold">1 · What {filename ? 'Atlas saved' : 'you download'}</Typography>
            <Box component="code">{artifact}</Box>
            <Typography variant="body2" sx={{ py: 1 }}>{next}</Typography>
            <Typography variant="body2" fontWeight="bold">2 · Example resulting files</Typography>
            <Box component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mb: 0 }}>{result}</Box>
        </Box>
    )
}
