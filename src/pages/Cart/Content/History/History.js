import React, { useCallback, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonGroup from '@mui/material/ButtonGroup'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Snackbar from '@mui/material/Snackbar'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import ArchiveIcon from '@mui/icons-material/ArchiveOutlined'
import CodeIcon from '@mui/icons-material/Code'
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import CloseIcon from '@mui/icons-material/Close'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import PushPinIcon from '@mui/icons-material/PushPin'
import SearchIcon from '@mui/icons-material/Search'
import { humanFileSize } from '../../../../core/utils'
import { writeHistory } from '../../../../core/downloaders/downloadHistory'
import { downloadMethods } from '../Panel/DownloadPreview'
import { CartRow } from '../CartView/CartView'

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
const timeLabel = (date) =>
    new Date(date).toLocaleTimeString(undefined, {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
const isScript = (entry) => ['wget', 'curl'].includes(entry.method)
const surface = {
    border: 1,
    borderColor: 'swatches.grey.grey200',
    borderRadius: 2,
    bgcolor: 'white',
}
const unionLabel = (entry) =>
    ['csv', 'txt'].includes(entry.method) ? 'Not applicable' : entry.union ? 'On' : 'Off'

export default function History({ entries, onRestore, onViewCart }) {
    const [filter, setFilter] = useState('all')
    const [search, setSearch] = useState('')
    const [expandedId, setExpandedId] = useState(null)
    const [dialog, setDialog] = useState(null)
    const [name, setName] = useState('')
    const [renaming, setRenaming] = useState(null)
    const [anchor, setAnchor] = useState(null)
    const pendingRename = useRef(null)
    const [notification, setNotification] = useState('')
    const focusName = useCallback((input) => {
        input?.focus()
        input?.select()
    }, [])
    const searchTerm = search.trim().toLowerCase()
    const visible = entries
        .filter(
            (entry) =>
                (filter === 'all' || entry.method === filter) &&
                [entry.name, entry.filename].some((value) => value.toLowerCase().includes(searchTerm))
        )
        .sort(
            (a, b) =>
                Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
                new Date(b.date) - new Date(a.date)
        )
    const menuEntry = entries.find((entry) => entry.id === anchor?.id)

    const save = (next, message) => {
        if (!writeHistory(next)) {
            setNotification('Could not save changes to local download history.')
            return false
        }
        if (message) {
            setNotification(message)
        }
        return true
    }
    const change = (id, changes) =>
        save(entries.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)))
    const edit = (kind, id) => {
        setAnchor(null)
        setDialog({ kind, id })
    }
    const resetFilters = () => {
        setFilter('all')
        setSearch('')
        setExpandedId(null)
    }
    const confirm = () => {
        if (dialog.kind === 'clear') {
            if (save([], 'Download history cleared.')) {
                resetFilters()
            }
        }
        if (dialog.kind === 'remove') {
            save(entries.filter((entry) => entry.id !== dialog.id), 'Download removed from history.')
        }
        if (dialog.kind === 'replace') {
            const entry = entries.find(({ id }) => id === dialog.id)
            if (entry) {
                onRestore(entry, true)
            }
        }
        setDialog(null)
    }
    const copyRunCommand = async (entry) => {
        setAnchor(null)
        const command = entry.filename.endsWith('.bat') ? entry.filename : 'source ' + entry.filename
        try {
            await navigator.clipboard.writeText(command)
            setNotification('Run command copied.')
        } catch {
            setNotification(command)
        }
    }
    const renderDetails = (entry, id) => (
        <Stack
            component="section"
            id={id}
            aria-label="Download details"
            spacing={1}
            sx={{
                p: { xs: 1, sm: 1.5 }, minWidth: 0,
                borderTop: 1, borderColor: 'swatches.grey.grey200',
                bgcolor: 'swatches.grey.grey50',
            }}
        >
            <Box component="dl" sx={{
                'display': 'flex', 'flexWrap': 'wrap', 'gap': '4px 16px',
                'm': 0, 'fontSize': 13, 'overflowWrap': 'anywhere',
                '& dt, & dd': { display: 'inline', m: 0 },
                '& dt': { fontWeight: 'bold' },
            }}>
                <div><dt>Method:</dt>{' '}<dd>{entry.method.toUpperCase()}</dd></div>
                <div><dt>Product types:</dt>{' '}<dd>{entry.productKeys.map((key) => productNames[key] || key).join(', ')}</dd></div>
                <div><dt>Union:</dt>{' '}<dd>{unionLabel(entry)}</dd></div>
            </Box>
            <Stack role="group" aria-label="Items included" spacing={1}>
                {entry.items.map((data, index) => (
                    <CartRow key={index} data={data} readOnly />
                ))}
            </Stack>
        </Stack>
    )

    return (
        <Box sx={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0 }}>
            <Box
                sx={{
                    ...surface,
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    bgcolor: 'swatches.grey.grey50',
                    boxShadow: 1,
                }}
            >
                <Box
                    sx={{
                        p: '10px 13px 12px',
                        flexShrink: 0,
                        bgcolor: 'white',
                        borderBottom: entries.length ? 1 : 0,
                        borderColor: 'swatches.grey.grey200',
                    }}
                >
                    <Typography component="h2" sx={{ fontSize: 18, fontWeight: 'bold' }}>
                        Previously downloaded
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'swatches.grey.grey600' }}>
                        Review saved downloads and restore the items and settings to your cart.
                    </Typography>
                    {entries.length > 0 && (
                        <Box sx={{ mt: 1.5 }}>
                            <TextField
                                size="small"
                                label="Search history"
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value)
                                    setExpandedId(null)
                                }}
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchIcon fontSize="small" />
                                        </InputAdornment>
                                    ),
                                    endAdornment: search && (
                                        <InputAdornment position="end">
                                            <IconButton
                                                size="small"
                                                aria-label="Clear search"
                                                onClick={() => setSearch('')}
                                            >
                                                <CloseIcon fontSize="small" />
                                            </IconButton>
                                        </InputAdornment>
                                    ),
                                }}
                                fullWidth
                            />
                            <Stack direction="row" alignItems="center" gap={1} mt={1}>
                                <Stack
                                    direction="row"
                                    gap={0.5}
                                    role="group"
                                    aria-label="Filter by method"
                                    sx={{ minWidth: 0, overflowX: 'auto', p: '2px' }}
                                >
                                    {['all', ...downloadMethods].map((method) => (
                                        <Chip
                                            key={method}
                                            label={method === 'all' ? 'All' : method.toUpperCase()}
                                            aria-pressed={filter === method}
                                            variant="outlined"
                                            size="small"
                                            sx={
                                                filter === method
                                                    ? {
                                                          bgcolor: 'swatches.grey.grey150',
                                                          color: 'swatches.grey.grey800',
                                                          borderColor: 'swatches.grey.grey500',
                                                          fontWeight: 'bold',
                                                      }
                                                    : undefined
                                            }
                                            onClick={() => {
                                                setFilter(method)
                                                setExpandedId(null)
                                            }}
                                        />
                                    ))}
                                </Stack>
                                <Button
                                    size="small"
                                    color="inherit"
                                    variant="outlined"
                                    onClick={() => edit('clear')}
                                    sx={{ ml: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}
                                >
                                    Clear history
                                </Button>
                            </Stack>
                        </Box>
                    )}
                </Box>
                {!visible.length && (
                    <Stack
                        alignItems="center"
                        spacing={1}
                        sx={{ px: 2, py: 5, textAlign: 'center' }}
                    >
                        <Box
                            sx={{
                                color: 'accent.secondary',
                                bgcolor: 'swatches.blue.blue50',
                                display: 'grid',
                                placeItems: 'center',
                                width: 46,
                                height: 46,
                                borderRadius: 2,
                            }}
                        >
                            {entries.length ? <SearchIcon /> : <ArchiveIcon />}
                        </Box>
                        <Typography component="h3" fontWeight="bold">
                            {entries.length
                                ? 'No downloads match these filters.'
                                : 'No download history yet.'}
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{ color: 'swatches.grey.grey600', maxWidth: 330 }}
                        >
                            {entries.length
                                ? 'Try a different label or filename, or show all download methods.'
                                : 'Completed ZIP downloads and saved scripts or exports will appear here.'}
                        </Typography>
                        <Button
                            variant="outlined"
                            color="inherit"
                            size="small"
                            onClick={entries.length ? resetFilters : onViewCart}
                        >
                            {entries.length ? 'Reset filters' : 'Back to cart'}
                        </Button>
                    </Stack>
                )}
                <Box
                    sx={{
                        display: 'grid',
                        alignContent: 'start',
                        gridAutoRows: 'max-content',
                        gap: '8px',
                        overflow: 'auto',
                        p: visible.length ? '12px' : 0,
                    }}
                >
                    {visible.map((entry, index) => {
                        const day = dateLabel(entry.date)
                        const time = timeLabel(entry.date)
                        const previous = visible[index - 1]
                        const next = visible[index + 1]
                        const newDay = !previous || Boolean(previous.pinned) !== Boolean(entry.pinned) ||
                            dateLabel(previous.date) !== day
                        const continuesDay = next && Boolean(next.pinned) === Boolean(entry.pinned) &&
                            dateLabel(next.date) === day
                        const method = entry.method.toUpperCase()
                        const label = `${method} download, ${day} ${time}`
                        const size = humanFileSize(entry.size ?? 0)
                        const count = entry.count ?? 0
                        const Icon =
                            entry.method === 'zip'
                                ? ArchiveIcon
                                : isScript(entry)
                                  ? CodeIcon
                                  : DescriptionIcon
                        const expanded = entry.id === expandedId
                        const detailsId = `history-entry-details-${index}`
                        const openMenu = (event, kind) =>
                            setAnchor({ element: event.currentTarget, kind, id: entry.id })
                        const card = (
                            <Box component="article" aria-label={label}
                                sx={{ ...surface, borderRadius: '6px', minWidth: 0, overflow: 'hidden' }}>
                                <Stack direction="row" alignItems="center" gap={0.5} sx={{
                                    minHeight: 34, px: { xs: '5px', sm: '8px' },
                                    bgcolor: 'swatches.grey.grey100',
                                    borderBottom: 1, borderColor: 'swatches.grey.grey150',
                                    boxShadow: expanded ? (theme) => `inset 3px 0 ${theme.palette.accent.main}` : 'none',
                                }}>
                                    <Box component="span" sx={{
                                        display: 'inline-flex', alignItems: 'center', gap: '3px', px: '4px',
                                        borderRadius: '4px', bgcolor: 'swatches.grey.grey150', color: 'swatches.grey.grey800',
                                        fontSize: 12, fontWeight: 'bold', lineHeight: '20px', flexShrink: 0,
                                    }}>
                                        <Icon sx={{ fontSize: 14 }} />
                                        {method}
                                    </Box>
                                    {entry.pinned && <PushPinIcon titleAccess="Pinned" sx={{ fontSize: 14, color: 'swatches.grey.grey600', flexShrink: 0 }} />}
                                    <Box component="span" title={entry.status} sx={{
                                        color: 'swatches.grey.grey600', fontSize: { xs: 11, sm: 12 }, fontWeight: 'bold',
                                        lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis',
                                        whiteSpace: { xs: 'normal', sm: 'nowrap' },
                                    }}>
                                        {entry.status}
                                    </Box>
                                    <Stack role="group" aria-label="Download actions" direction="row" gap={0.5}
                                        sx={{ 'ml': 'auto', 'flexShrink': 0, '& .MuiIconButton-root': { p: { xs: '2px', sm: '5px' } } }}>
                                        <ButtonGroup variant="contained" size="small" aria-label="Restore options"
                                            sx={{ '& .MuiButton-root': { px: { xs: 0.75, sm: 1.25 }, minWidth: 0, fontSize: { xs: 11, sm: 12 } } }}>
                                            <Button onClick={() => onRestore(entry, false)}>Restore to cart</Button>
                                            <Tooltip title="More restore options">
                                                <Button aria-label="More restore options" aria-haspopup="menu"
                                                    aria-expanded={anchor?.id === entry.id && anchor.kind === 'restore'}
                                                    onClick={(event) => openMenu(event, 'restore')}>
                                                    <ArrowDropDownIcon fontSize="small" />
                                                </Button>
                                            </Tooltip>
                                        </ButtonGroup>
                                        <Tooltip title="More download actions">
                                            <IconButton size="small" aria-label="More download actions" aria-haspopup="menu"
                                                aria-expanded={anchor?.id === entry.id && anchor.kind === 'more'}
                                                onClick={(event) => openMenu(event, 'more')}>
                                                <MoreHorizIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title={expanded ? 'Hide details' : 'Show details'}>
                                            <IconButton size="small"
                                                aria-label={`${expanded ? 'Hide' : 'Show'} details for ${label}`}
                                                aria-expanded={expanded}
                                                aria-controls={expanded ? detailsId : undefined}
                                                onClick={() => setExpandedId(expanded ? null : entry.id)}>
                                                <ExpandMoreIcon fontSize="small" sx={{ transform: expanded ? 'rotate(180deg)' : 'none' }} />
                                            </IconButton>
                                        </Tooltip>
                                    </Stack>
                                </Stack>
                                {renaming === entry.id ? (
                                    <Stack
                                        component="form"
                                        sx={{ p: 1 }}
                                        gap={1}
                                        onSubmit={(event) => {
                                            event.preventDefault()
                                            if (name.trim() && change(entry.id, { name: name.trim() })) {
                                                setRenaming(null)
                                            }
                                        }}
                                        onKeyDown={(event) => {
                                            if (event.key === 'Escape') {
                                                setRenaming(null)
                                            }
                                        }}
                                    >
                                        <TextField
                                            inputRef={focusName}
                                            size="small"
                                            label="Download name"
                                            value={name}
                                            inputProps={{ maxLength: 120 }}
                                            onChange={(event) => setName(event.target.value)}
                                        />
                                        <Stack direction="row" gap={1}>
                                            <Button
                                                size="small"
                                                type="submit"
                                                variant="contained"
                                                disabled={!name.trim()}
                                            >
                                                Save
                                            </Button>
                                            <Button
                                                size="small"
                                                color="inherit"
                                                onClick={() => setRenaming(null)}
                                            >
                                                Cancel
                                            </Button>
                                        </Stack>
                                    </Stack>
                                ) : (
                                    <Box data-history-card-body sx={{
                                        display: 'grid', alignItems: 'start',
                                        gridTemplateColumns: { xs: 'minmax(0,1fr) auto', sm: 'minmax(0,1fr) 1fr' },
                                        gap: '6px', p: '6px 8px', lineHeight: 1.4, fontSize: 12,
                                    }}>
                                        <Stack sx={{ minWidth: 0, overflowWrap: 'anywhere', color: 'swatches.grey.grey600' }}>
                                            <Box component="time" dateTime={entry.date}>{day} · {time}</Box>
                                            <Box>{entry.productKeys.map((key) => productNames[key] || key).join(', ')}</Box>
                                            {entry.name !== entry.filename && <Box title={entry.name}>{entry.name}</Box>}
                                        </Stack>
                                        <Box sx={{
                                            display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end',
                                            columnGap: 1, textAlign: 'right', color: 'swatches.grey.grey600',
                                            maxWidth: { xs: '112px', sm: 'none' },
                                        }}>
                                            <Box component="span">
                                                {entry.items.length} {entry.items.length === 1 ? 'item' : 'items'} ·{' '}
                                                <Box component="span">{count} {count === 1 ? 'file' : 'files'}</Box>
                                            </Box>
                                            <Box component="strong" sx={{ whiteSpace: 'nowrap', color: 'text.primary' }}>{size}</Box>
                                            <Box component="span">Union: {unionLabel(entry)}</Box>
                                        </Box>
                                    </Box>
                                )}
                                {expanded && renderDetails(entry, detailsId)}
                            </Box>
                        )
                        return (
                            <React.Fragment key={entry.id}>
                                {entry.pinned && !previous && (
                                    <Typography component="h3" sx={{ fontSize: 14, fontWeight: 'bold' }}>Pinned</Typography>
                                )}
                                {newDay && (
                                    <Typography component={entry.pinned ? 'h4' : 'h3'} sx={{
                                        fontSize: 13, fontWeight: 'bold', mt: index ? 0.75 : 0,
                                    }}>{day}</Typography>
                                )}
                                <Box sx={{
                                    display: 'grid', gridTemplateColumns: { xs: '34px minmax(0,1fr)', sm: '57px minmax(0,1fr)' },
                                    gap: { xs: '6px', sm: '10px' },
                                }}>
                                    <Typography component="time" dateTime={entry.date} aria-hidden="true" sx={{
                                        'position': 'relative', 'borderLeft': 1, 'borderColor': 'swatches.grey.grey200',
                                        'mb': continuesDay ? '-8px' : 0,
                                        'pt': '10px', 'pl': { xs: '5px', sm: '11px' },
                                        'fontSize': { xs: 10, sm: 12 }, 'fontVariantNumeric': 'tabular-nums',
                                        'color': 'swatches.grey.grey600',
                                        '&::before': {
                                            content: '""', position: 'absolute', left: -2, top: 17,
                                            width: 4, height: 4, borderRadius: '50%', bgcolor: 'swatches.grey.grey500',
                                        },
                                    }}>{time}</Typography>
                                    {card}
                                </Box>
                            </React.Fragment>
                        )
                    })}
                </Box>
            </Box>
            <Menu anchorEl={anchor?.element} open={Boolean(anchor && menuEntry)}
                onClose={() => setAnchor(null)}
                onTransitionExited={() => {
                    if (pendingRename.current) {
                        setRenaming(pendingRename.current)
                        pendingRename.current = null
                    }
                }}>
                {menuEntry && (anchor.kind === 'restore' ? [
                    <MenuItem key="add" onClick={() => {
                        setAnchor(null)
                        onRestore(menuEntry, false)
                    }}>Add to cart</MenuItem>,
                    <MenuItem key="replace" onClick={() => edit('replace', menuEntry.id)}>Replace cart</MenuItem>,
                ] : [
                    <MenuItem key="again" onClick={() => {
                        setAnchor(null)
                        onRestore(menuEntry, false, true)
                    }}>Download again</MenuItem>,
                    <MenuItem key="rename" onClick={() => {
                        setName(menuEntry.name)
                        pendingRename.current = menuEntry.id
                        setAnchor(null)
                    }}>Rename</MenuItem>,
                    <MenuItem key="pin" onClick={() => {
                        setAnchor(null)
                        change(menuEntry.id, { pinned: !menuEntry.pinned })
                    }}>{menuEntry.pinned ? 'Unpin' : 'Pin'}</MenuItem>,
                    <MenuItem key="remove" onClick={() => edit('remove', menuEntry.id)}>Remove from history</MenuItem>,
                    isScript(menuEntry) && <MenuItem key="copy" onClick={() => copyRunCommand(menuEntry)}>Copy run command</MenuItem>,
                ])}
            </Menu>
            <Snackbar
                open={Boolean(notification)}
                message={notification}
                autoHideDuration={4500}
                onClose={(_, reason) => {
                    if (reason !== 'clickaway') {
                        setNotification('')
                    }
                }}
            />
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
                        }[dialog?.kind]
                    }
                </DialogTitle>
                <DialogContent>
                    <Typography>
                        {dialog?.kind === 'replace'
                            ? 'This replaces the items currently in your cart.'
                            : 'This will not delete files saved on your device.'}
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDialog(null)}>Cancel</Button>
                    <Button onClick={confirm} variant="contained">
                        Confirm
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    )
}

History.propTypes = {
    entries: PropTypes.arrayOf(PropTypes.object).isRequired,
    onRestore: PropTypes.func.isRequired,
    onViewCart: PropTypes.func.isRequired,
}
