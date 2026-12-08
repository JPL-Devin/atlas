import React, { useState } from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import ArchiveIcon from '@mui/icons-material/ArchiveOutlined'
import CodeIcon from '@mui/icons-material/Code'
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined'
import { getFilename, getIn, humanFileSize } from '../../../../core/utils'
import { writeHistory } from '../../../../core/downloaders/downloadHistory'
import DownloadPreview, { downloadMethods } from '../Panel/DownloadPreview'
import CartEntryType from '../CartEntryType'

const productNames = {
    src: 'Primary Product / File',
    label: 'PDS Label',
    browse: 'Browse Image',
    full: 'Full-sized Image',
    lg: 'Large Image',
    md: 'Medium Image',
    sm: 'Small Image',
    xs: 'Tiny Image',
    tile: 'DZI Tileset',
}
const dateLabel = (date) =>
    new Date(date).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    })
const isScript = (entry) => ['wget', 'curl'].includes(entry.method)
const methodTint = {
    zip: '#e6efff',
    wget: '#e1f3ed',
    curl: '#efe9fa',
    csv: '#fff2d8',
    txt: '#eaf0f7',
}
const pathOf = (type, item) =>
    type === 'regex'
        ? getIn(
              item,
              ['query', 'bool', 'must', '0', 'regexp', 'uri', 'value'],
              JSON.stringify(item.query)
          )
        : item.uri || JSON.stringify(item.query)

export default function History({ entries, isMobile, onRestore }) {
    const [filter, setFilter] = useState('all')
    const [search, setSearch] = useState('')
    const [selected, setSelected] = useState(null)
    const [collapsed, setCollapsed] = useState(true)
    const [dialog, setDialog] = useState(null)
    const [name, setName] = useState('')
    const [anchor, setAnchor] = useState(null)
    const [feedback, setFeedback] = useState(null)
    const visible = entries
        .filter(
            (entry) =>
                (filter === 'all' || entry.method === filter) &&
                entry.name.toLowerCase().includes(search.trim().toLowerCase())
        )
        .sort(
            (a, b) =>
                Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
                b.date.localeCompare(a.date)
        )
    const active = visible.find((entry) => entry.id === selected) ?? visible[0]
    const notice = feedback?.id === active?.id ? feedback?.message : null
    const setNotice = (message) => setFeedback({ id: active?.id, message })

    const save = (next) => {
        if (!writeHistory(next)) {
            setNotice('Could not save changes to local download history.')
        }
    }
    const change = (changes) =>
        save(entries.map((entry) => (entry.id === active.id ? { ...entry, ...changes } : entry)))
    const edit = (key) => {
        setAnchor(null)
        setName(active?.name ?? '')
        setDialog(key)
    }
    const confirm = () => {
        if (dialog === 'clear') {
            save([])
        }
        if (dialog === 'remove') {
            save(entries.filter((entry) => entry.id !== active?.id))
        }
        if (dialog === 'rename' && name.trim()) {
            change({ name: name.trim() })
        }
        if (dialog === 'replace' && active) {
            onRestore(active, true)
        }
        setDialog(null)
    }
    const renderDetails = (entry) => (
        <Box
            component="section"
            aria-label="Download details"
            sx={{ p: 2, minWidth: 0, overflowWrap: 'anywhere' }}
        >
            <Typography variant="h6">Download details</Typography>
            <Typography variant="body2" sx={{ color: '#415c7b' }}>
                {entry.name} · {dateLabel(entry.date)}
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} mt={1.5}>
                <Button
                    size="small"
                    variant="contained"
                    aria-haspopup="menu"
                    onClick={(event) => setAnchor(event.currentTarget)}
                >
                    Restore to cart
                </Button>
                <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
                    <MenuItem
                        onClick={() => {
                            setAnchor(null)
                            onRestore(entry, false)
                        }}
                    >
                        Add to cart
                    </MenuItem>
                    <MenuItem onClick={() => edit('replace')}>Replace cart</MenuItem>
                </Menu>
                <Button
                    size="small"
                    color="inherit"
                    variant="outlined"
                    onClick={() => onRestore(entry, false, true)}
                >
                    Download again
                </Button>
                {isScript(entry) && (
                    <Button
                        size="small"
                        color="inherit"
                        onClick={async () => {
                            const command = entry.filename.endsWith('.bat')
                                ? entry.filename
                                : 'source ' + entry.filename
                            try {
                                await navigator.clipboard.writeText(command)
                                setNotice('Run command copied.')
                            } catch {
                                setNotice(command)
                            }
                        }}
                    >
                        Copy run command
                    </Button>
                )}
            </Stack>
            <Stack direction="row" flexWrap="wrap" gap={1} my={1}>
                <Button size="small" color="inherit" onClick={() => edit('rename')}>
                    Rename
                </Button>
                <Button
                    size="small"
                    color="inherit"
                    onClick={() => change({ pinned: !entry.pinned })}
                >
                    {entry.pinned ? 'Unpin' : 'Pin'}
                </Button>
                <Button size="small" color="inherit" onClick={() => edit('remove')}>
                    Remove from history
                </Button>
            </Stack>
            {notice && (
                <Typography role="status" variant="body2">
                    {notice}
                </Typography>
            )}
            <Typography variant="subtitle2" mt={2}>
                Items included
            </Typography>
            <Box component="ul" sx={{ listStyle: 'none', p: 0 }}>
                {entry.items.map(({ type, item }, index) => (
                    <Box
                        component="li"
                        key={index}
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'auto minmax(0, 1fr)',
                            gap: 0.75,
                            borderBottom: '1px solid #dbe1eb',
                            py: 0.75,
                        }}
                    >
                        <Box
                            component="span"
                            sx={{ color: '#52749e', fontFamily: 'monospace' }}
                            aria-hidden="true"
                        >
                            └
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                            <CartEntryType type={type} />
                            {getFilename(item.uri) && (
                                <Typography variant="body2" fontWeight="bold">
                                    {getFilename(item.uri)}
                                </Typography>
                            )}
                            <Box
                                component="code"
                                sx={{ display: 'block', mt: 0.25, fontSize: 11, color: '#415c7b' }}
                            >
                                {pathOf(type, item)}
                            </Box>
                        </Box>
                    </Box>
                ))}
            </Box>
            <Typography variant="body2">
                <b>Product types:</b>{' '}
                {entry.productKeys.map((key) => productNames[key] || key).join(', ')}
            </Typography>
            <Typography variant="body2">
                <b>Method:</b> {entry.method.toUpperCase()}
            </Typography>
            <Typography variant="body2">
                <b>Union:</b>{' '}
                {['csv', 'txt'].includes(entry.method)
                    ? 'Not applicable'
                    : entry.union
                      ? 'On'
                      : 'Off'}
            </Typography>
            <DownloadPreview
                method={entry.method}
                union={Boolean(entry.union)}
                filename={entry.filename}
                items={entry.items}
            />
        </Box>
    )

    return (
        <Box sx={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0 }}>
            <Box sx={{ flex: 1, minWidth: 0, overflow: 'auto' }}>
                <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="start"
                    gap={1}
                    p={2}
                >
                    <Box>
                        <Typography variant="h6">Previously downloaded</Typography>
                        <Typography variant="body2" sx={{ color: '#415c7b' }}>
                            Review past downloads, scripts, and exports.
                        </Typography>
                    </Box>
                    <Button
                        size="small"
                        color="inherit"
                        variant="outlined"
                        disabled={!entries.length}
                        onClick={() => edit('clear')}
                    >
                        Clear history
                    </Button>
                </Stack>
                <Box sx={{ px: 2, pb: 2 }}>
                    <TextField
                        size="small"
                        type="search"
                        label="Search history"
                        value={search}
                        onChange={(event) => {
                            setSearch(event.target.value)
                            setCollapsed(false)
                        }}
                        fullWidth
                    />
                    <Stack
                        direction="row"
                        flexWrap="wrap"
                        gap={0.5}
                        mt={1}
                        role="group"
                        aria-label="Filter by method"
                    >
                        {['all', ...downloadMethods].map((method) => (
                            <Chip
                                key={method}
                                label={method === 'all' ? 'All' : method.toUpperCase()}
                                aria-pressed={filter === method}
                                color={filter === method ? 'primary' : 'default'}
                                onClick={() => {
                                    setFilter(method)
                                    setCollapsed(false)
                                }}
                            />
                        ))}
                    </Stack>
                </Box>
                {!visible.length && (
                    <Typography sx={{ p: 2 }}>
                        {entries.length
                            ? 'No downloads match these filters.'
                            : 'No download history yet.'}
                    </Typography>
                )}
                {visible.map((entry) => {
                    const selectedRow = entry === active
                    const expanded = selectedRow && !collapsed
                    const Icon =
                        entry.method === 'zip'
                            ? ArchiveIcon
                            : isScript(entry)
                              ? CodeIcon
                              : DescriptionIcon
                    return (
                        <Box key={entry.id} sx={{ borderTop: '1px solid #dbe1eb' }}>
                            <Button
                                fullWidth
                                aria-pressed={!isMobile ? selectedRow : undefined}
                                aria-expanded={isMobile ? expanded : undefined}
                                onClick={() => {
                                    setFeedback(null)
                                    setCollapsed(isMobile && selectedRow && !collapsed)
                                    setSelected(entry.id)
                                }}
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: {
                                        xs: '42px minmax(0, 1fr) auto',
                                        sm: '54px minmax(0, 1fr) auto',
                                    },
                                    textAlign: 'left',
                                    textTransform: 'none',
                                    alignItems: 'start',
                                    gap: { xs: 0.75, sm: 1.25 },
                                    p: 1.5,
                                    color: '#18243a',
                                    bgcolor: selectedRow ? '#eaf3ff' : 'white',
                                    overflowWrap: 'anywhere',
                                }}
                            >
                                <Stack
                                    alignItems="center"
                                    sx={{
                                        p: 0.5,
                                        borderRadius: 1,
                                        bgcolor: methodTint[entry.method],
                                        color: '#233d62',
                                    }}
                                >
                                    <Icon fontSize="small" />
                                    <Typography variant="caption" fontWeight="bold">
                                        {entry.method.toUpperCase()}
                                    </Typography>
                                </Stack>
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                    <Typography fontWeight="bold">
                                        {entry.pinned ? 'Pinned · ' : ''}
                                        {entry.name}
                                    </Typography>
                                    <Typography variant="body2" sx={{ color: '#415c7b' }}>
                                        {dateLabel(entry.date)} · {entry.items.length} selected ·{' '}
                                        {entry.count ?? 0} files · {humanFileSize(entry.size ?? 0)}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: '#415c7b' }}>
                                        Union:{' '}
                                        {['csv', 'txt'].includes(entry.method)
                                            ? 'not applicable'
                                            : entry.union
                                              ? 'on'
                                              : 'off'}
                                    </Typography>
                                </Box>
                                <Box
                                    component="span"
                                    sx={{
                                        px: 0.75,
                                        py: 0.35,
                                        borderRadius: 5,
                                        color: '#234665',
                                        bgcolor: entry.method === 'zip' ? '#e1f3ed' : '#edf1f8',
                                        fontSize: 10,
                                        fontWeight: 'bold',
                                        justifySelf: 'end',
                                    }}
                                >
                                    {entry.status}
                                </Box>
                            </Button>
                            {isMobile && expanded && renderDetails(entry)}
                        </Box>
                    )
                })}
            </Box>
            {!isMobile && active && (
                <Box
                    sx={{
                        width: 'min(42%, 520px)',
                        overflow: 'auto',
                        borderLeft: '1px solid #dbe1eb',
                    }}
                >
                    {renderDetails(active)}
                </Box>
            )}
            {!active && notice && <Typography role="status">{notice}</Typography>}
            <Dialog
                open={Boolean(dialog)}
                onClose={() => setDialog(null)}
                aria-labelledby="history-dialog-title"
            >
                <DialogTitle id="history-dialog-title">
                    {
                        {
                            clear: 'Clear download history?',
                            remove: 'Remove from history?',
                            replace: 'Replace cart?',
                            rename: 'Rename download',
                        }[dialog]
                    }
                </DialogTitle>
                <DialogContent>
                    {dialog === 'rename' ? (
                        <TextField
                            margin="dense"
                            label="Download name"
                            value={name}
                            inputProps={{ maxLength: 120 }}
                            onChange={(event) => setName(event.target.value)}
                        />
                    ) : (
                        <Typography>
                            {dialog === 'replace'
                                ? 'This replaces the items currently in your cart.'
                                : 'This will not delete files saved on your device.'}
                        </Typography>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDialog(null)}>Cancel</Button>
                    <Button
                        onClick={confirm}
                        disabled={dialog === 'rename' && !name.trim()}
                        variant="contained"
                    >
                        {dialog === 'rename' ? 'Save' : 'Confirm'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    )
}

History.propTypes = {
    entries: PropTypes.arrayOf(PropTypes.object).isRequired,
    isMobile: PropTypes.bool,
    onRestore: PropTypes.func.isRequired,
}
