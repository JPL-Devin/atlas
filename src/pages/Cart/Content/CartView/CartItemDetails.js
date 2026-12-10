import React, { useId, useState } from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import CloseIcon from '@mui/icons-material/Close'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'

import { archiveRelativePath } from '../../../../core/downloaders/archiveLayout'
import { copyToClipboard, humanFileSize } from '../../../../core/utils'
import CartEntryType, { getCartEntryType } from '../CartEntryType'
import { savedCartRegex, savedCartSearch } from '../cartEntryNavigation'

const fieldLabel = (field) => field.replace(/\.keyword$/, '').split('.').pop().replace(/_/g, ' ')

function searchFilters(search) {
    if (search?.advanced) {return [['Advanced search', search.advanced]]}
    if (search?.filters) {
        return Object.entries(search.filters).flatMap(([field, filter]) => (
            Array.isArray(filter?.facets) ? filter.facets : []
        ).flatMap((facet) => {
            const { input, range, daterange, exclude, __filter, ...options } = facet?.state ?? {}
            const values = Object.keys(options).filter((key) => options[key] === true)
            if (input != null && input !== '') {values.push(String(input))}
            if (Array.isArray(range) && range.some((value) => value != null)) {values.push(range.map((value) => value ?? 'Any').join(' to '))}
            if (daterange?.start || daterange?.end) {values.push(`${daterange.start || 'Any'} to ${daterange.end || 'Any'}`)}
            if (__filter) {values.push(`Contains ${__filter}`)}
            if (Array.isArray(exclude) && exclude.length) {values.push(`Excludes ${exclude.join(', ')}`)}
            return values.length ? [[facet.display_name ?? filter.display_name ?? fieldLabel(facet.field ?? field), values.join(', ')]] : []
        }))
    }
    return Object.entries(search?.query ?? {}).map(([field, value]) => [fieldLabel(field), value])
}

const codeStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', m: 0, p: 1.5, bgcolor: 'swatches.grey.grey100', borderRadius: 1, fontSize: 13 }
const detailList = {
    display: 'grid', gridTemplateColumns: 'minmax(80px, max-content) minmax(0, 1fr)', gap: '6px 14px', m: 0,
    '& dt': { fontWeight: 600, maxWidth: 145, overflowWrap: 'anywhere' },
    '& dd': { m: 0, overflowWrap: 'anywhere' },
}

function DetailList({ rows }) {
    return <Box component="dl" sx={detailList}>{rows.map(([label, value], index) =>
        <React.Fragment key={index}><dt>{label}</dt><dd>{value}</dd></React.Fragment>)}</Box>
}

DetailList.propTypes = { rows: PropTypes.array.isRequired }

export default function CartItemDetails({ entry, title, count, size, previews, onClose }) {
    const id = useId()
    const fullScreen = useMediaQuery((theme) => theme.breakpoints.down('sm'))
    const [previewIndex, setPreviewIndex] = useState(0)
    const [copyStatus, setCopyStatus] = useState('')
    const { type, item, addedAt } = entry
    const { uri, query, release_id: releaseId } = item
    const [, TypeIcon, color, bgcolor] = getCartEntryType(type)
    const preview = previews[previewIndex]
    const filters = type === 'query' ? searchFilters(savedCartSearch(item)) : []
    const regex = type === 'regex' ? savedCartRegex(query) : null
    const directory = type === 'directory'
    const archivePath = uri && archiveRelativePath(directory ? uri.replace(/\/+$/, '') : uri)
    const rows = [
        ['Release', releaseId == null ? null : String(releaseId)],
        ['Files', count?.toLocaleString() ?? 'Unknown'],
        ['Size', size == null ? 'Unknown' : humanFileSize(size)],
        ['Added to cart', addedAt != null ? new Date(addedAt).toLocaleString() : null],
        ['Archive path', archivePath && `/${archivePath}${directory ? '/' : ''}`],
    ].filter(([, value]) => value != null)
    const copy = async (label, value) => {
        setCopyStatus(await copyToClipboard(value) ? `${label} copied.` : `Could not copy ${label.toLowerCase()}.`)
    }
    const textSection = (label, value) => (
        <Box component="section" sx={{ display: 'grid', gap: 0.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                <Typography component="h3" variant="subtitle2" fontWeight={700}>{label}</Typography>
                <Button size="small" startIcon={<ContentCopyIcon />} sx={{ textTransform: 'none', color: 'accent.secondary', minHeight: 36 }}
                    aria-label={`Copy ${label.toLowerCase()}`} onClick={() => copy(label, value)}>Copy</Button>
            </Box>
            <Box component="pre" sx={codeStyle}>{value}</Box>
        </Box>
    )

    return (
        <Dialog open fullScreen={fullScreen} fullWidth maxWidth="sm" onClose={onClose} aria-labelledby={id}
            PaperProps={{ sx: { borderRadius: fullScreen ? 0 : 2 } }}>
            <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, justifyContent: 'space-between', px: 2.5, py: 2 }}>
                <Box sx={{ minWidth: 0 }}>
                    <CartEntryType type={type} />
                    <Typography component="h2" id={id} variant="h6" fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{title}</Typography>
                </Box>
                <IconButton aria-label="Close item details" onClick={onClose} sx={{ flexShrink: 0, width: 44, height: 44 }}><CloseIcon /></IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2, px: 2.5, py: 2 }}>
                {previews.length > 0 && (
                    <Box sx={{ display: 'grid', placeItems: 'center', flexShrink: 0, color, bgcolor, borderRadius: 1, overflow: 'hidden', minHeight: 80 }}>
                        {preview ? <Box component="img" key={previewIndex} src={preview} alt={`Preview of ${title}`}
                            onError={() => setPreviewIndex(previewIndex + 1)}
                            sx={{ display: 'block', width: '100%', maxHeight: 300, objectFit: 'contain' }} />
                            : <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><TypeIcon />Preview unavailable</Box>}
                    </Box>
                )}
                <DetailList rows={rows} />
                {uri && textSection(directory ? 'Folder URI' : 'File URI', uri)}
                {filters.length > 0 && <Box component="section" sx={{ display: 'grid', gap: 1 }}>
                    <Typography component="h3" variant="subtitle2" fontWeight={700}>Search filters</Typography>
                    <DetailList rows={filters} />
                </Box>}
                {regex && <Box component="section">
                    {textSection('Regex pattern', regex.pattern)}
                    <Typography variant="body2" sx={{ mt: 1 }}>
                        {regex.caseSensitive ? 'Case sensitive' : 'Case insensitive'} · {regex.includeDirectories ? 'Includes folders' : 'Files only'}
                    </Typography>
                </Box>}
                {query && textSection('Full query', typeof query === 'string' ? query : JSON.stringify(query, null, 2))}
                <Typography variant="body2" role="status">{copyStatus}</Typography>
            </DialogContent>
        </Dialog>
    )
}

CartItemDetails.propTypes = {
    entry: PropTypes.object.isRequired,
    title: PropTypes.string.isRequired,
    count: PropTypes.number,
    size: PropTypes.number,
    previews: PropTypes.arrayOf(PropTypes.string).isRequired,
    onClose: PropTypes.func.isRequired,
}
