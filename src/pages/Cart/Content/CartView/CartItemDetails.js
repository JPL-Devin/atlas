import React, { useId, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import CloseIcon from '@mui/icons-material/Close'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'

import { contextMenuIcons, isModifiedClick } from '../../../../components/ContextMenu/ContextMenu'
import { archiveRelativePath } from '../../../../core/downloaders/archiveLayout'
import { copyToClipboard, humanFileSize } from '../../../../core/utils'
import { controlHeight, dialogButton, dialogIconButton } from '../../cartDialogControls'
import { getCartEntryType } from '../CartEntryType'
import { describeSavedSearch, explainSavedRegex } from './itemDetailsModel'

const ink = '#172638'
const muted = '#526076'
const line = '#dce4ee'
const surface = '#f4f6fa'
const typeColor = 'var(--item-color)'
const typeTint = 'var(--item-tint)'
const queryShape = PropTypes.any
const panel = { minWidth: 0, p: '14px', border: `1px solid ${line}`, borderRadius: '8px', overflowWrap: 'anywhere' }
const mono = 'ui-monospace, SFMono-Regular, Consolas, monospace'
const codeStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', m: 0, p: 3, bgcolor: surface, color: '#253950',
    borderRadius: '6px', fontFamily: mono, fontSize: 12, lineHeight: 1.55 }
const sectionStack = { display: 'grid', gap: 2, minWidth: 0 }
const stack = { ...sectionStack, gap: { xs: '13px', sm: 4 } }
const inlineBar = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }
const controlStates = {
    '&:hover, &.Mui-focusVisible': { color: 'accent.secondary', bgcolor: '#e6efff' },
    '&:active': { color: 'accent.secondary', bgcolor: '#d7e6fd' },
    '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'accent.main', outlineOffset: '-3px' },
}
const doneWidth = 64
const detailButton = { ...dialogButton, ...controlStates, color: 'accent.secondary', maxWidth: '100%', textAlign: 'start' }
const neutralButton = {
    ...detailButton, color: ink, bgcolor: 'white', border: '1px solid #cbd5e1',
    '&:hover, &.Mui-focusVisible': { color: ink, bgcolor: '#e7ecf3' },
    '&:active': { color: ink, bgcolor: '#dce4ee' },
}
const eyebrow = { fontSize: 11, lineHeight: 1.4, letterSpacing: '0.09em', textTransform: 'uppercase', color: typeColor }
const detailList = {
    m: 0, fontSize: 14,
    '& > div': { display: 'grid', gridTemplateColumns: 'minmax(84px, 30%) minmax(0, 1fr)', gap: '10px',
        py: '7px', borderTop: `1px solid ${line}` },
    '& > div:last-child': { pb: 0 },
    '& dt': { color: muted, overflowWrap: 'anywhere' },
    '& dd': { m: 0, fontWeight: 600, overflowWrap: 'anywhere' },
}

function SectionTitle({ children, overline = false }) {
    return <Typography component="h3" sx={{ fontSize: 15, lineHeight: 1.3, fontWeight: 750, ...(overline ? eyebrow : {}) }}>
        {children}
    </Typography>
}

SectionTitle.propTypes = { children: PropTypes.node.isRequired, overline: PropTypes.bool }

function DetailList({ rows }) {
    return <Box component="dl" sx={detailList}>{rows.map(([label, value], index) =>
        <Box key={index}><dt>{label}</dt><dd>{value}</dd></Box>)}</Box>
}

DetailList.propTypes = { rows: PropTypes.array.isRequired }

function Stats({ rows }) {
    return <Box component="dl" aria-label="Cart estimate" sx={{
        display: 'grid', gridTemplateColumns: rows.length === 3 ? 'minmax(0, .85fr) minmax(0, .85fr) minmax(0, 1.3fr)' : 'repeat(2, minmax(0, 1fr))',
        border: `1px solid ${line}`, borderRadius: '8px', bgcolor: surface, m: 0, py: '10px', textAlign: 'center',
        '& > div': { px: 1.5, minWidth: 0 },
        '& > div + div': { borderLeft: `1px solid ${line}` },
        '& dt': { fontSize: 11, color: muted, mb: 0.5 },
        '& dd': { m: 0, fontSize: { xs: 14, sm: 15 }, fontWeight: 750, lineHeight: 1.3, overflowWrap: 'anywhere' },
    }}>
        {rows.map(([label, value]) => <Box key={label}><dt>{label}</dt><dd>{value}</dd></Box>)}
    </Box>
}

Stats.propTypes = { rows: PropTypes.array.isRequired }

function SearchOverview({ query, details }) {
    const { conditions, groups, incomplete } = describeSavedSearch(query)
    if (conditions) {
        return <>
            <Box component="section" sx={{ ...panel, ...sectionStack }}>
                <SectionTitle>Search filters</SectionTitle>
                <DetailList rows={conditions.map(({ label, value, kind, caseInsensitive }) =>
                    [label, kind === 'contains' ? `Contains “${value}”${caseInsensitive ? ' (ignoring case)' : ''}` : value])} />
            </Box>
            {details}
        </>
    }
    return <>
        <Box component="section" sx={sectionStack}>
            <SectionTitle>Search filters</SectionTitle>
            {groups.length > 0 && <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2, gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
                {groups.map(({ label, values }, index) => <Box key={index} sx={{ ...panel, bgcolor: surface, px: '10px', py: 2 }}>
                    <Typography component="dt" fontSize={12} color={muted}>{label}</Typography>
                    <Box component="dd" sx={{ m: 0 }}>
                        <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                            {values.map((value) => <Typography key={value} component="li" sx={{ px: '7px', py: 0.5, borderRadius: '5px',
                                color: typeColor, bgcolor: typeTint, fontSize: 13, fontWeight: 700, minWidth: 0 }}>{value}</Typography>)}
                        </Box>
                    </Box>
                </Box>)}
            </Box>}
            <Typography variant="body2" color={muted}>{groups.length
                ? `${incomplete ? 'Some conditions are not shown. ' : ''}See Raw JSON for how filters are combined or excluded.`
                : 'No readable filters are available. See Raw JSON for the saved search.'}</Typography>
        </Box>
        {details}
    </>
}

SearchOverview.propTypes = { query: queryShape, details: PropTypes.node.isRequired }

function CopyButton({ label, onClick }) {
    return <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={onClick}
        sx={{ ...detailButton, borderColor: '#9db6da', flexShrink: 0,
            '&:hover': { ...controlStates['&:hover, &.Mui-focusVisible'], borderColor: 'accent.secondary' } }}>{label}</Button>
}

CopyButton.propTypes = { label: PropTypes.string.isRequired, onClick: PropTypes.func.isRequired }

function RegexOverview({ query, copy }) {
    const regex = explainSavedRegex(query)
    if (!regex) {return <Typography color={muted}>No readable pattern is available. See Raw JSON for the saved query.</Typography>}
    const { pattern, tokens, examples, caseSensitive, includeDirectories } = regex
    return <>
        <Box component="section" sx={{ ...panel, bgcolor: typeTint, border: 0 }}>
            <SectionTitle overline>What this finds</SectionTitle>
            <Typography variant="body2" sx={{ mt: 2 }}>{caseSensitive == null
                ? 'This saved query includes additional options or conditions. See Raw JSON for the complete query.'
                : `Looks for matching archive URIs. ${caseSensitive ? 'Case sensitive' : 'Case insensitive'} · ${includeDirectories ? 'Files and folders' : 'Files only'}.`}</Typography>
        </Box>
        {tokens && <Box component="section" sx={sectionStack}>
            <SectionTitle>How to read this pattern</SectionTitle>
            <Box component="ol" role="list" sx={{ m: 0, p: 0, display: 'grid', gap: '7px', listStyle: 'none' }}>
                {tokens.map(({ token, description }, index) => <Box key={index} component="li" sx={{
                    display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr)', alignItems: 'start', gap: 2,
                    px: '10px', py: 2, borderRadius: '7px', bgcolor: surface, overflowWrap: 'anywhere',
                }}>
                    <Box aria-hidden="true" sx={{ display: 'grid', placeItems: 'center', minHeight: 24, borderRadius: 1,
                        color: typeColor, bgcolor: typeTint, fontWeight: 750 }}>{index + 1}</Box>
                    <Box>
                        <Box component="code" sx={{ fontFamily: mono, fontWeight: 700, color: typeColor }}>{token}</Box>
                        <Typography variant="body2" color={muted}>{description}</Typography>
                    </Box>
                </Box>)}
            </Box>
        </Box>}
        {examples && <Box component="section" sx={sectionStack}>
            <SectionTitle>Example archive URIs</SectionTitle>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                {[['Matches', examples.match, '#e7f3ed', '#205d44', '✓'], ['Does not match', examples.nonMatch, '#f9eae7', '#74332b', '×']]
                    .map(([label, value, bgcolor, color, icon]) => <Box key={label} sx={{
                        bgcolor, color, borderRadius: '5px', px: 1.5, py: '3px', fontSize: 12, minWidth: 0, overflowWrap: 'anywhere',
                    }}>
                        <Box component="span" aria-hidden="true">{icon} </Box>
                        <strong>{label}</strong>: <Box component="code" sx={{ fontFamily: mono }}>{value}</Box>
                    </Box>)}
            </Box>
        </Box>}
        <Box component="section" sx={{ ...panel, ...sectionStack }}>
            <Box sx={inlineBar}>
                <SectionTitle>Saved pattern</SectionTitle>
                <CopyButton label="Copy pattern" onClick={() => copy('Pattern', pattern)} />
            </Box>
            <Box component="pre" sx={codeStyle}>{pattern}</Box>
        </Box>
    </>
}

RegexOverview.propTypes = { query: queryShape, copy: PropTypes.func.isRequired }

function ActionMenu({ label, items, onSelect, split = false }) {
    const id = useId()
    const [anchor, setAnchor] = useState(null)
    return <>
        <Button id={id} size="small" aria-label={label} aria-haspopup="menu"
            aria-expanded={Boolean(anchor)} aria-controls={anchor ? `${id}-menu` : undefined}
            onClick={(event) => setAnchor(event.currentTarget)}
            startIcon={split ? undefined : <ContentCopyIcon />}
            endIcon={split ? undefined : <KeyboardArrowDownIcon />}
            sx={split ? { ...neutralButton, ...dialogIconButton, minWidth: controlHeight, ml: '-1px',
                borderTopLeftRadius: 0, borderBottomLeftRadius: 0 } : neutralButton}>
            {split ? <KeyboardArrowDownIcon /> : label}
        </Button>
        <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
            anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
            transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            MenuListProps={{ id: `${id}-menu`, 'aria-labelledby': id }}
            PaperProps={{ sx: { bgcolor: 'white', color: ink, borderRadius: dialogButton.borderRadius, maxWidth: 'calc(100vw - 32px)' } }}>
            {items.map((item) => {
                const Icon = contextMenuIcons[item.icon]
                return <MenuItem
                    key={item.label}
                    component={item.href ? 'a' : 'li'}
                    href={item.href}
                    target={item.target}
                    rel={item.rel}
                    onClick={(event) => {
                        if (item.href && (item.target === '_blank' || isModifiedClick(event))) {
                            setAnchor(null)
                            return
                        }
                        if (item.href) {event.preventDefault()}
                        setAnchor(null)
                        onSelect(item)
                    }}
                    sx={{ ...controlStates, whiteSpace: 'normal', gap: '6px', minHeight: controlHeight,
                        px: dialogButton.px, py: dialogButton.py, fontSize: dialogButton.fontSize, lineHeight: dialogButton.lineHeight,
                        '& svg': { fontSize: 20, flexShrink: 0 } }}>
                    <Icon />{item.label}
                </MenuItem>
            })}
        </Menu>
    </>
}

ActionMenu.propTypes = {
    label: PropTypes.string.isRequired, items: PropTypes.array.isRequired,
    onSelect: PropTypes.func.isRequired, split: PropTypes.bool,
}

function DetailActions({ primaryAction, actions, copy, onRemove, onClose }) {
    const alternatives = actions.filter((action) => action.icon !== 'copy')
    const copies = actions.filter((action) => action.icon === 'copy')
    const copyItem = ({ label, copyValue }) => {
        const name = label.slice('Copy '.length)
        copy(name[0].toUpperCase() + name.slice(1), copyValue)
    }
    const OpenIcon = primaryAction?.Icon
    return (
        <Box role="group" aria-label="Item actions" sx={{ display: 'grid', alignItems: 'center', flexShrink: 0,
            gridTemplateColumns: { xs: 'minmax(0,1fr) auto', sm: '1fr auto auto auto' }, gap: 2,
            px: { xs: 4, sm: 6 }, pt: 2, pb: { xs: 'max(8px, env(safe-area-inset-bottom))', sm: 2 },
            borderTop: `1px solid ${line}`, bgcolor: surface }}>
            <Button size="small" onClick={onRemove} startIcon={<DeleteOutlineIcon />} sx={{
                ...detailButton, justifySelf: 'start', color: 'error.dark',
                '&:hover, &.Mui-focusVisible': { color: 'error.dark', bgcolor: '#fbe9e7' },
                '&:active': { color: 'error.dark', bgcolor: '#f8d7d4' },
            }}>Remove from cart</Button>
            {copies.length > 0 && <Box sx={{ gridColumn: 2, justifySelf: 'end' }}>
                {copies.length === 1
                    ? <Button size="small" startIcon={<ContentCopyIcon />} onClick={() => copyItem(copies[0])}
                        sx={neutralButton}>{copies[0].label}</Button>
                    : <ActionMenu label="Copy" items={copies} onSelect={copyItem} />}
            </Box>}
            {(primaryAction || alternatives.length > 0) && <Box sx={{ display: 'flex', minWidth: 0, gridColumn: { xs: '1 / -1', sm: 3 },
                gridRow: { xs: 2, sm: 1 }, justifySelf: 'start', mr: { xs: `${doneWidth + 8}px`, sm: 0 } }}>
                {primaryAction && <Button size="small" href={primaryAction.href} onClick={primaryAction.onClick}
                    target={primaryAction.external ? '_blank' : undefined} rel={primaryAction.external ? 'noopener' : undefined}
                    startIcon={<OpenIcon />} sx={alternatives.length ? { ...neutralButton, minWidth: 0,
                        borderTopRightRadius: 0, borderBottomRightRadius: 0 } : neutralButton}>{primaryAction.label}</Button>}
                {alternatives.length > 0 && <ActionMenu label="Open alternatives" items={alternatives}
                    onSelect={(item) => item.onClick()} split={Boolean(primaryAction)} />}
            </Box>}
            <Button size="small" variant="contained" disableElevation onClick={onClose} sx={{
                ...detailButton, gridRow: { xs: 2, sm: 1 }, gridColumn: { xs: 2, sm: 4 }, justifySelf: 'end',
                bgcolor: '#1c67e3', color: 'white', minWidth: doneWidth,
                '&:hover, &.Mui-focusVisible': { color: 'white', bgcolor: '#144db0' },
                '&:active': { color: 'white', bgcolor: '#123e89' },
            }}>Done</Button>
        </Box>
    )
}

DetailActions.propTypes = {
    primaryAction: PropTypes.object, actions: PropTypes.array.isRequired, copy: PropTypes.func.isRequired,
    onRemove: PropTypes.func.isRequired, onClose: PropTypes.func.isRequired,
}

export default function CartItemDetails({ entry, title, count, size, previews, open, primaryAction, actions, onClose, onRemove, onExited }) {
    const id = useId()
    const fullScreen = useMediaQuery((theme) => theme.breakpoints.down('sm'))
    const content = useRef(null)
    const [tab, setTab] = useState('overview')
    const [previewIndex, setPreviewIndex] = useState(0)
    const [copyStatus, setCopyStatus] = useState('')
    const { type, item, addedAt } = entry
    const { uri, query, release_id: releaseId } = item ?? {}
    const [typeLabel, TypeIcon, color, bgcolor] = getCartEntryType(type)
    const preview = previews[previewIndex]
    const product = !['query', 'regex'].includes(type)
    const directory = type === 'directory'
    const path = typeof uri === 'string' && archiveRelativePath(directory ? uri.replace(/\/+$/, '') : uri)
    const hasAddedAt = Number.isFinite(addedAt) && Math.abs(addedAt) <= 8.64e15
    const statsRows = [
        ['Files', Number.isFinite(count) ? count.toLocaleString() : 'Unknown'],
        ['Size', Number.isFinite(size) ? humanFileSize(size) : 'Unknown'],
        ['Added to cart', hasAddedAt ? new Date(addedAt).toLocaleString() : null],
    ].filter(([, value]) => value != null)
    const details = <>
        <Stats rows={statsRows} />
        {['string', 'number'].includes(typeof releaseId) && <Box component="section" sx={{ ...panel, ...sectionStack }}>
            <SectionTitle>Saved details</SectionTitle>
            <DetailList rows={[[ 'Release', String(releaseId) ]]} />
        </Box>}
    </>
    const copy = async (label, value) => {
        try {
            setCopyStatus(await copyToClipboard(value) ? `${label} copied.` : `Could not copy ${label.toLowerCase()}.`)
        } catch {
            setCopyStatus(`Could not copy ${label.toLowerCase()}.`)
        }
    }
    const raw = tab === 'raw' ? JSON.stringify((product ? item : query) ?? null, null, 2) : null
    const ariaTab = (name) => ({ id: `${id}-tab-${name}`, 'aria-controls': `${id}-panel-${name}` })
    const ariaPanel = (name) => ({ id: `${id}-panel-${name}`, 'aria-labelledby': `${id}-tab-${name}`, role: 'tabpanel', tabIndex: 0 })

    return (
        <Dialog open={open} fullScreen={fullScreen} fullWidth maxWidth="md" onClose={onClose} aria-labelledby={id}
            TransitionProps={{ onExited }}
            PaperProps={{ sx: { '--item-color': color, '--item-tint': bgcolor, color: ink, overflow: 'hidden',
                border: { sm: `1px solid ${line}` }, borderRadius: { xs: 0, sm: '12px' }, maxWidth: fullScreen ? '100%' : 720,
                boxShadow: { xs: 'none', sm: '0 20px 65px #15243842' } } }}>
            <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, justifyContent: 'space-between',
                px: { xs: 4, sm: 6 }, pt: { xs: '15px', sm: 5 }, pb: { xs: 3, sm: 4 }, lineHeight: 1 }}>
                <Box sx={{ minWidth: 0 }}>
                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px', px: '7px', py: '3px',
                        borderRadius: '5px', color: typeColor, bgcolor: typeTint, fontSize: 12, lineHeight: 1.2, fontWeight: 750 }}>
                        <TypeIcon sx={{ fontSize: 16 }} />
                        {typeLabel}
                    </Box>
                    <Typography component="h2" id={id} sx={{ mt: '7px', fontSize: { xs: 17, sm: 18 }, lineHeight: 1.3,
                        fontWeight: 600, overflowWrap: 'anywhere' }}>{title}</Typography>
                </Box>
                <IconButton aria-label="Close item details" onClick={onClose} sx={{ ...dialogIconButton,
                    color: muted, ...controlStates }}><CloseIcon /></IconButton>
            </DialogTitle>
            <Tabs aria-label="Item details views" value={tab} selectionFollowsFocus onChange={(_, value) => {
                setTab(value)
                setCopyStatus('')
                if (content.current) {content.current.scrollTop = 0}
            }} sx={{ px: { xs: 4, sm: 6 }, bgcolor: surface, borderBlock: `1px solid ${line}`, flexShrink: 0, minHeight: controlHeight,
                '& .MuiTabs-flexContainer': { gap: 1 },
                '& .MuiTab-root': { ...dialogButton, minWidth: 0, borderRadius: '6px 6px 0 0', color: muted,
                    opacity: 1, '&.Mui-selected': { color: 'accent.secondary', bgcolor: 'background.paper' }, ...controlStates },
                '& .MuiTabs-indicator': { bgcolor: 'accent.main', height: 3 },
            }}>
                <Tab label="Overview" value="overview" {...ariaTab('overview')} />
                <Tab label="Raw JSON" value="raw" {...ariaTab('raw')} />
            </Tabs>
            <DialogContent ref={content} sx={{ px: { xs: 4, sm: 6 }, pt: { xs: 4, sm: 5 },
                pb: { xs: 'max(16px, env(safe-area-inset-bottom))', sm: 6 } }}>
                <Box {...ariaPanel('overview')} hidden={tab !== 'overview'}>
                    {tab === 'overview' && <Box sx={stack}>
                        {product ? <>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0,1fr))' },
                                gap: { xs: 3, sm: '14px' }, alignItems: 'start' }}>
                                <Box component="figure" sx={{ m: 0, borderRadius: '8px', border: `1px solid ${line}`, overflow: 'hidden' }}>
                                    <Box sx={{ display: 'grid', placeItems: 'center', color: typeColor, bgcolor: typeTint, minHeight: 108 }}>
                                        {preview ? <Box component="img" key={previewIndex} src={preview} alt={`Preview of ${title}`}
                                            onError={() => setPreviewIndex(previewIndex + 1)}
                                            sx={{ display: 'block', width: '100%', maxHeight: type === 'image' ? 280 : 180, objectFit: 'contain' }} />
                                            : <TypeIcon sx={{ fontSize: 35 }} />}
                                    </Box>
                                    <Typography component="figcaption" color={muted} sx={{ px: '10px', py: '7px', fontSize: 12, bgcolor: surface }}>
                                        {preview ? 'Saved browse preview' : directory ? 'Archive folder' : 'No preview available'}
                                    </Typography>
                                </Box>
                                <Box sx={stack}>{details}</Box>
                            </Box>
                            {typeof uri === 'string' && <Box component="section" sx={panel}>
                                <Box sx={inlineBar}>
                                    <SectionTitle>Archive location</SectionTitle>
                                    <CopyButton label="Copy URI" onClick={() => copy('URI', uri)} />
                                </Box>
                                {path ? <Box component="ol" role="list" aria-label="Archive path" sx={{
                                    display: 'flex', flexWrap: 'wrap', gap: '5px', listStyle: 'none', m: 0, p: 0, mt: '7px',
                                    '& li + li::before': { content: '"›" / ""', color: muted },
                                }}>
                                    {['Archive', ...path.split('/')].map((segment, index) => <Box key={index} component="li"
                                        sx={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0, maxWidth: '100%' }}>
                                        <Box component="span" sx={{ minWidth: 0, px: '5px', py: 0.5, bgcolor: surface, borderRadius: 1,
                                            fontSize: 12 }}>{segment}</Box>
                                    </Box>)}
                                </Box> : <Box component="pre" sx={codeStyle}>{uri}</Box>}
                            </Box>}
                        </> : type === 'query' ? <SearchOverview query={query} details={details} /> : <>
                            <RegexOverview query={query} copy={copy} />
                            {details}
                        </>}
                    </Box>}
                </Box>
                <Box {...ariaPanel('raw')} hidden={tab !== 'raw'}>
                    {tab === 'raw' && <Box sx={stack}>
                        <Box sx={inlineBar}>
                            <Box>
                                <SectionTitle>{product ? 'Saved item metadata' : 'Saved query'}</SectionTitle>
                                <Typography variant="body2" color={muted}>Technical data for copying or troubleshooting.</Typography>
                            </Box>
                            <CopyButton label="Copy JSON" onClick={() => copy('JSON', raw)} />
                        </Box>
                        <Box component="section" sx={sectionStack}>
                            <SectionTitle>Formatted JSON</SectionTitle>
                            <Box component="pre" aria-label="Formatted JSON" sx={codeStyle}>{raw}</Box>
                        </Box>
                    </Box>}
                </Box>
            </DialogContent>
            <Typography variant="body2" role="status" sx={{ flexShrink: 0, color: muted,
                px: { xs: 4, sm: 6 }, py: copyStatus ? 1 : 0 }}>{copyStatus}</Typography>
            <DetailActions primaryAction={primaryAction} actions={actions} copy={copy} onRemove={onRemove} onClose={onClose} />
        </Dialog>
    )
}

CartItemDetails.propTypes = {
    entry: PropTypes.object.isRequired,
    title: PropTypes.string.isRequired,
    count: PropTypes.number,
    size: PropTypes.number,
    previews: PropTypes.arrayOf(PropTypes.string).isRequired,
    open: PropTypes.bool.isRequired,
    primaryAction: PropTypes.object,
    actions: PropTypes.array.isRequired,
    onClose: PropTypes.func.isRequired,
    onRemove: PropTypes.func.isRequired,
    onExited: PropTypes.func.isRequired,
}
