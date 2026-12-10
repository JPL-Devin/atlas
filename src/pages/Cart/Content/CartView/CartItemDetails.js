import React, { useId, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import CloseIcon from '@mui/icons-material/Close'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'

import { archiveRelativePath } from '../../../../core/downloaders/archiveLayout'
import { copyToClipboard, humanFileSize } from '../../../../core/utils'
import CartEntryType, { getCartEntryType } from '../CartEntryType'
import { describeSavedSearch, explainSavedRegex } from './itemDetailsModel'

const muted = 'swatches.grey.grey600'
const queryShape = PropTypes.any
const panel = { p: 1.5, border: 1, borderColor: 'swatches.grey.grey200', borderRadius: 2, overflowWrap: 'anywhere' }
const codeStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', m: 0, p: 1.5, bgcolor: 'swatches.grey.grey100', borderRadius: 1, fontSize: 13 }
const detailList = {
    display: 'grid', gridTemplateColumns: 'minmax(84px, 30%) minmax(0, 1fr)', gap: '8px 14px', m: 0,
    '& dt': { color: muted, overflowWrap: 'anywhere' },
    '& dd': { m: 0, fontWeight: 600, overflowWrap: 'anywhere' },
}

function SectionTitle({ children }) {
    return <Typography component="h3" variant="subtitle2" fontWeight={700}>{children}</Typography>
}

SectionTitle.propTypes = { children: PropTypes.node.isRequired }

function DetailList({ rows }) {
    return <Box component="dl" sx={detailList}>{rows.map(([label, value], index) =>
        <React.Fragment key={index}><dt>{label}</dt><dd>{value}</dd></React.Fragment>)}</Box>
}

DetailList.propTypes = { rows: PropTypes.array.isRequired }

function SearchOverview({ query }) {
    const { summary, conditions, groups, incomplete } = describeSavedSearch(query)
    if (summary) {
        return <>
            <Box sx={{ borderLeft: 3, borderColor: 'accent.main', pl: 1.5, overflowWrap: 'anywhere' }}>
                <SectionTitle>What this finds</SectionTitle>
                <Typography variant="h6" sx={{ mt: 0.5, lineHeight: 1.35 }}>{summary}</Typography>
            </Box>
            <Box component="section" sx={{ ...panel, display: 'grid', gap: 1 }}>
                <SectionTitle>Search filters</SectionTitle>
                <DetailList rows={conditions.map(({ label, value, kind, caseInsensitive }) =>
                    [label, kind === 'contains' ? `Contains “${value}”${caseInsensitive ? ' (ignoring case)' : ''}` : value])} />
            </Box>
        </>
    }
    return <Box component="section" sx={{ display: 'grid', gap: 1 }}>
        <SectionTitle>Saved search conditions</SectionTitle>
        <Typography variant="body2" color={muted}>{groups.length
            ? `${incomplete ? 'Some conditions are not shown. ' : ''}Values are grouped by field. See Raw JSON for how they are combined or excluded.`
            : 'No readable filter summary is available. See Raw JSON for the saved search.'}</Typography>
        {groups.length > 0 && <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))' } }}>
            {groups.map(({ label, values }, index) => <Box key={index} sx={{ ...panel, bgcolor: 'swatches.grey.grey100' }}>
                <Typography variant="body2" color={muted}>{label}</Typography>
                <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 0.5, p: 0, display: 'grid', gap: 0.5 }}>
                    {values.map((value) => <Typography key={value} component="li" variant="body2" fontWeight={600}>{value}</Typography>)}
                </Box>
            </Box>)}
        </Box>}
    </Box>
}

SearchOverview.propTypes = { query: queryShape }

function CopyButton({ label, onClick }) {
    return <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={onClick}
        sx={{ textTransform: 'none', color: 'accent.secondary', minHeight: 40, flexShrink: 0 }}>{label}</Button>
}

CopyButton.propTypes = { label: PropTypes.string.isRequired, onClick: PropTypes.func.isRequired }

function RegexOverview({ query, copy }) {
    const regex = explainSavedRegex(query)
    if (!regex) {return <Typography color={muted}>No readable pattern is available. See Raw JSON for the saved query.</Typography>}
    const { pattern, tokens, examples, caseSensitive, includeDirectories } = regex
    return <>
        <Box sx={{ ...panel, bgcolor: '#efe9fa' }}>
            <SectionTitle>What this finds</SectionTitle>
            <Typography variant="body2" sx={{ mt: 0.5 }}>{caseSensitive == null
                ? 'This saved query includes additional options or conditions. See Raw JSON for the complete query.'
                : `Looks for matching archive URIs. ${caseSensitive ? 'Case sensitive' : 'Case insensitive'} · ${includeDirectories ? 'Files and folders' : 'Files only'}.`}</Typography>
        </Box>
        {tokens && <Box component="section" sx={{ display: 'grid', gap: 1 }}>
            <SectionTitle>How to read this pattern</SectionTitle>
            <Box component="ol" sx={{ pl: 3, m: 0, display: 'grid', gap: 0.5 }}>
                {tokens.map(({ token, description }, index) => <Box key={index} component="li" sx={{ ...panel, py: 0.75, bgcolor: 'swatches.grey.grey100' }}>
                    <Box component="code" sx={{ fontWeight: 700, color: '#593889' }}>{token}</Box>
                    <Typography variant="body2" color={muted}>{description}</Typography>
                </Box>)}
            </Box>
        </Box>}
        {examples && <Box component="section" sx={{ display: 'grid', gap: 0.75 }}>
            <SectionTitle>Example archive URIs</SectionTitle>
            {[['Matches', examples.match, '#e4f3eb'], ['Does not match', examples.nonMatch, '#f9eae7']].map(([label, value, bgcolor]) =>
                <Box key={label} sx={{ ...panel, py: 0.75, bgcolor }}>
                    <Typography variant="body2" fontWeight={700}>{label}</Typography>
                    <Box component="code">{value}</Box>
                </Box>)}
        </Box>}
        <Box component="section" sx={{ display: 'grid', gap: 0.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                <SectionTitle>Saved pattern</SectionTitle>
                <CopyButton label="Copy pattern" onClick={() => copy('Pattern', pattern)} />
            </Box>
            <Box component="pre" sx={codeStyle}>{pattern}</Box>
        </Box>
    </>
}

RegexOverview.propTypes = { query: queryShape, copy: PropTypes.func.isRequired }

export default function CartItemDetails({ entry, title, count, size, previews, onClose }) {
    const id = useId()
    const fullScreen = useMediaQuery((theme) => theme.breakpoints.down('sm'))
    const content = useRef(null)
    const [tab, setTab] = useState('overview')
    const [previewIndex, setPreviewIndex] = useState(0)
    const [copyStatus, setCopyStatus] = useState('')
    const { type, item, addedAt } = entry
    const { uri, query, release_id: releaseId } = item ?? {}
    const [, TypeIcon, color, bgcolor] = getCartEntryType(type)
    const preview = previews[previewIndex]
    const product = !['query', 'regex'].includes(type)
    const directory = type === 'directory'
    const path = typeof uri === 'string' && archiveRelativePath(directory ? uri.replace(/\/+$/, '') : uri)
    const hasAddedAt = Number.isFinite(addedAt) && Math.abs(addedAt) <= 8.64e15
    const rows = [
        ['Files', Number.isFinite(count) ? count.toLocaleString() : 'Unknown'],
        ['Size', Number.isFinite(size) ? humanFileSize(size) : 'Unknown'],
        ['Release', ['string', 'number'].includes(typeof releaseId) ? String(releaseId) : null],
        ['Added to cart', hasAddedAt ? new Date(addedAt).toLocaleString() : null],
    ].filter(([, value]) => value != null)
    const copy = async (label, value) => {
        try {
            setCopyStatus(await copyToClipboard(value) ? `${label} copied.` : `Could not copy ${label.toLowerCase()}.`)
        } catch {
            setCopyStatus(`Could not copy ${label.toLowerCase()}.`)
        }
    }
    const raw = tab === 'raw' ? JSON.stringify((product ? item : query) ?? null, null, 2) : null
    const facts = <Box component="section" sx={{ ...panel, display: 'grid', gap: 1 }}>
        <SectionTitle>{product ? 'Saved details' : 'Cart estimate'}</SectionTitle>
        <DetailList rows={rows} />
    </Box>
    const ariaTab = (name) => ({ id: `${id}-tab-${name}`, 'aria-controls': `${id}-panel-${name}` })
    const ariaPanel = (name) => ({ id: `${id}-panel-${name}`, 'aria-labelledby': `${id}-tab-${name}`, role: 'tabpanel', tabIndex: 0 })

    return (
        <Dialog open fullScreen={fullScreen} fullWidth maxWidth="md" onClose={onClose} aria-labelledby={id}
            PaperProps={{ sx: { borderRadius: fullScreen ? 0 : 2, maxWidth: fullScreen ? '100%' : 720 } }}>
            <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, justifyContent: 'space-between', px: 2.5, py: 2 }}>
                <Box sx={{ minWidth: 0 }}>
                    <CartEntryType type={type} />
                    <Typography component="h2" id={id} variant="h6" fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{title}</Typography>
                </Box>
                <IconButton aria-label="Close item details" onClick={onClose} sx={{ flexShrink: 0, width: 44, height: 44 }}><CloseIcon /></IconButton>
            </DialogTitle>
            <Tabs aria-label="Item details views" value={tab} selectionFollowsFocus onChange={(_, value) => {
                setTab(value)
                setCopyStatus('')
                if (content.current) {content.current.scrollTop = 0}
            }} sx={{ px: 2.5, bgcolor: 'swatches.grey.grey100', borderBlock: 1, borderColor: 'swatches.grey.grey200', flexShrink: 0,
                '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, color: muted },
                '& .MuiTab-root.Mui-selected': { color: 'accent.secondary' },
                '& .MuiTabs-indicator': { bgcolor: 'accent.main' },
            }}>
                <Tab label="Overview" value="overview" {...ariaTab('overview')} />
                <Tab label="Raw JSON" value="raw" {...ariaTab('raw')} />
            </Tabs>
            <DialogContent ref={content} sx={{ px: 2.5, py: 2 }}>
                <Box {...ariaPanel('overview')} hidden={tab !== 'overview'}>
                    {tab === 'overview' && <Box sx={{ display: 'grid', gap: 2 }}>
                        {product ? <>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))' }, gap: 2, alignItems: 'start' }}>
                                <Box component="figure" sx={{ m: 0, borderRadius: 2, border: 1, borderColor: 'swatches.grey.grey200', overflow: 'hidden' }}>
                                    <Box sx={{ display: 'grid', placeItems: 'center', color, bgcolor, minHeight: 104 }}>
                                        {preview ? <Box component="img" key={previewIndex} src={preview} alt={`Preview of ${title}`}
                                            onError={() => setPreviewIndex(previewIndex + 1)}
                                            sx={{ display: 'block', width: '100%', maxHeight: 300, objectFit: 'contain' }} />
                                            : <TypeIcon sx={{ fontSize: 34 }} />}
                                    </Box>
                                    <Typography component="figcaption" variant="body2" color={muted} sx={{ px: 1, py: 0.5 }}>
                                        {preview ? 'Saved browse preview' : directory ? 'Archive folder' : 'No preview available'}
                                    </Typography>
                                </Box>
                                {facts}
                            </Box>
                            {typeof uri === 'string' && <Box component="section" sx={panel}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                                    <SectionTitle>Archive location</SectionTitle>
                                    <CopyButton label="Copy URI" onClick={() => copy('URI', uri)} />
                                </Box>
                                {path ? <Box component="ol" aria-label="Archive path" sx={{
                                    display: 'flex', flexWrap: 'wrap', gap: 0.75, listStyle: 'none', m: 0, p: 0, mt: 1,
                                    '& li + li::before': { content: '"›"', mr: 0.75, color: muted },
                                }}>
                                    {['Archive', ...path.split('/')].map((segment, index) => <Box key={index} component="li" sx={{ minWidth: 0 }}>
                                        <Box component="span" sx={{ px: 0.75, py: 0.25, bgcolor: 'swatches.grey.grey100', borderRadius: 1 }}>{segment}</Box>
                                    </Box>)}
                                </Box> : <Box component="pre" sx={codeStyle}>{uri}</Box>}
                            </Box>}
                        </> : <>
                            {type === 'query' ? <SearchOverview query={query} /> : <RegexOverview query={query} copy={copy} />}
                            {facts}
                        </>}
                    </Box>}
                </Box>
                <Box {...ariaPanel('raw')} hidden={tab !== 'raw'}>
                    {tab === 'raw' && <Box sx={{ display: 'grid', gap: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                            <Box>
                                <SectionTitle>{product ? 'Saved item metadata' : 'Saved query'}</SectionTitle>
                                <Typography variant="body2" color={muted}>Technical data for copying or troubleshooting.</Typography>
                            </Box>
                            <CopyButton label="Copy JSON" onClick={() => copy('JSON', raw)} />
                        </Box>
                        <Box component="pre" aria-label="Formatted JSON" sx={codeStyle}>{raw}</Box>
                    </Box>}
                </Box>
                <Typography variant="body2" role="status" sx={{ mt: copyStatus ? 1 : 0 }}>{copyStatus}</Typography>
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
