import React, { useCallback, useState } from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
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
import Typography from '@mui/material/Typography'
import ArchiveIcon from '@mui/icons-material/ArchiveOutlined'
import CodeIcon from '@mui/icons-material/Code'
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import CloseIcon from '@mui/icons-material/Close'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import PushPinIcon from '@mui/icons-material/PushPin'
import SearchIcon from '@mui/icons-material/Search'
import { humanFileSize } from '../../../../core/utils'
import { writeHistory } from '../../../../core/downloaders/downloadHistory'
import DownloadPreview, { downloadMethods } from '../Panel/DownloadPreview'
import CartEntryType, { getCartEntryType } from '../CartEntryType'
import { cartEntryDisplay } from '../cartEntryDisplay'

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
const surface = { border: '1px solid #dbe1eb', borderRadius: 2, bgcolor: 'white' }
const section = { '& + &': { mt: 2, pt: 2, borderTop: '1px solid #e5ebf4' } }

function SectionHeading({ children }) {
    return (
        <Typography
            component="h3"
            variant="subtitle2"
            sx={{ mb: 1, color: '#294865', fontWeight: 'bold' }}
        >
            {children}
        </Typography>
    )
}

SectionHeading.propTypes = { children: PropTypes.node.isRequired }

const unionLabel = (entry) =>
    ['csv', 'txt'].includes(entry.method) ? 'Not applicable' : entry.union ? 'On' : 'Off'

export default function History({ entries, isMobile, onRestore, onViewCart }) {
    const [filter, setFilter] = useState('all')
    const [search, setSearch] = useState('')
    const [selected, setSelected] = useState(null)
    const [collapsed, setCollapsed] = useState(true)
    const [dialog, setDialog] = useState(null)
    const [name, setName] = useState('')
    const [renaming, setRenaming] = useState(null)
    const [anchor, setAnchor] = useState(null)
    const [feedback, setFeedback] = useState(null)
    const [notification, setNotification] = useState('')
    const focusName = useCallback((input) => {
        input?.focus()
        input?.select()
    }, [])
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
    const change = (changes) =>
        save(entries.map((entry) => (entry.id === active.id ? { ...entry, ...changes } : entry)))
    const edit = (key) => {
        setAnchor(null)
        setDialog(key)
    }
    const resetFilters = () => {
        setFilter('all')
        setSearch('')
        setCollapsed(true)
    }
    const confirm = () => {
        if (dialog === 'clear') {
            if (save([], 'Download history cleared.')) {
                resetFilters()
            }
        }
        if (dialog === 'remove') {
            save(
                entries.filter((entry) => entry.id !== active?.id),
                'Download removed from history.'
            )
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
            sx={{
                p: { xs: 1.5, sm: 2 },
                minWidth: 0,
                overflowWrap: 'anywhere',
                scrollMarginTop: 12,
            }}
        >
            <Typography component="h2" variant="h6" sx={{ mb: 1.5 }}>
                Download details
            </Typography>
            <Box sx={section}>
                <SectionHeading>Summary</SectionHeading>
                {renaming === entry.id ? (
                    <Stack
                        component="form"
                        gap={0.75}
                        onSubmit={(event) => {
                            event.preventDefault()
                            if (name.trim() && change({ name: name.trim() })) {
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
                            fullWidth
                            size="small"
                            label="Download name"
                            value={name}
                            inputProps={{ maxLength: 120 }}
                            onChange={(event) => setName(event.target.value)}
                        />
                        <Stack direction="row" gap={0.75}>
                            <Button
                                size="small"
                                type="submit"
                                variant="contained"
                                disabled={!name.trim()}
                            >
                                Save
                            </Button>
                            <Button size="small" onClick={() => setRenaming(null)}>
                                Cancel
                            </Button>
                        </Stack>
                    </Stack>
                ) : (
                    <Typography fontWeight="bold">{entry.name}</Typography>
                )}
                <Box
                    component="dl"
                    sx={{
                        'display': 'grid',
                        'gridTemplateColumns': 'auto minmax(0, 1fr)',
                        'gap': '4px 12px',
                        'mb': 0,
                        'fontSize': 13,
                        '& dt': { fontWeight: 'bold', color: '#415c7b' },
                        '& dd': { m: 0 },
                    }}
                >
                    <dt>Date</dt>
                    <dd>{dateLabel(entry.date)}</dd>
                    <dt>Method</dt>
                    <dd>{entry.method.toUpperCase()}</dd>
                    <dt>Contents</dt>
                    <dd>
                        {entry.items.length} selected · {entry.count ?? 0} files ·{' '}
                        {humanFileSize(entry.size ?? 0)}
                    </dd>
                    <dt>Product types</dt>
                    <dd>{entry.productKeys.map((key) => productNames[key] || key).join(', ')}</dd>
                    <dt>Union</dt>
                    <dd>{unionLabel(entry)}</dd>
                </Box>
            </Box>
            <Box sx={section}>
                <SectionHeading>Actions</SectionHeading>
                <Stack direction="row" flexWrap="wrap" gap={0.75}>
                    <Button
                        size="small"
                        variant="contained"
                        aria-haspopup="menu"
                        aria-expanded={Boolean(anchor)}
                        endIcon={<ArrowDropDownIcon />}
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
                            variant="outlined"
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
                <Stack direction="row" flexWrap="wrap" gap={0.75} mt={0.75}>
                    <Button
                        size="small"
                        color="inherit"
                        variant="outlined"
                        onClick={() => {
                            setName(entry.name)
                            setRenaming(entry.id)
                        }}
                    >
                        Rename
                    </Button>
                    <Button
                        size="small"
                        color="inherit"
                        variant="outlined"
                        onClick={() => {
                            setSelected(entry.id)
                            change({ pinned: !entry.pinned })
                        }}
                    >
                        {entry.pinned ? 'Unpin' : 'Pin'}
                    </Button>
                    <Button
                        size="small"
                        color="inherit"
                        variant="outlined"
                        onClick={() => edit('remove')}
                    >
                        Remove from history
                    </Button>
                </Stack>
                {notice && (
                    <Typography role="status" variant="body2">
                        {notice}
                    </Typography>
                )}
            </Box>
            <Box sx={section}>
                <SectionHeading>Items included</SectionHeading>
                <Box
                    component="ul"
                    sx={{
                        listStyle: 'none',
                        p: 0,
                        m: 0,
                        display: 'grid',
                        gridTemplateColumns: 'minmax(0, 1fr)',
                        gap: 0.5,
                    }}
                >
                    {entry.items.map(({ type, item }, index) => {
                        const { title, detail, full } = cartEntryDisplay(type, item)
                        return (
                            <Box
                                component="li"
                                key={index}
                                sx={{
                                    borderLeft: '3px solid',
                                    borderColor: getCartEntryType(type)[4],
                                    bgcolor: '#f7f9fc',
                                    borderRadius: 0.75,
                                    px: 1,
                                    py: 0.75,
                                }}
                            >
                                <Box
                                    sx={{
                                        minWidth: 0,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    }}
                                    title={title}
                                >
                                    <CartEntryType type={type} />
                                    <Typography
                                        component="span"
                                        variant="body2"
                                        fontWeight="bold"
                                        sx={{ ml: 0.75 }}
                                    >
                                        {title}
                                    </Typography>
                                </Box>
                                {detail && detail !== title && (
                                    <Box
                                        component="code"
                                        title={full}
                                        sx={{
                                            display: 'block',
                                            mt: 0.25,
                                            fontSize: 12,
                                            color: '#415c7b',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {detail}
                                    </Box>
                                )}
                            </Box>
                        )
                    })}
                </Box>
            </Box>
            <Box sx={section}>
                <SectionHeading>Files</SectionHeading>
                <DownloadPreview
                    method={entry.method}
                    union={Boolean(entry.union)}
                    filename={entry.filename}
                    items={entry.items}
                />
            </Box>
        </Box>
    )

    return (
        <Box sx={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0, gap: { xs: 0, lg: 2 } }}>
            <Box
                sx={{
                    ...surface,
                    flex: 1,
                    minWidth: 0,
                    overflow: 'auto',
                    alignSelf: 'flex-start',
                    maxHeight: '100%',
                    boxSizing: 'border-box',
                }}
            >
                <Box
                    sx={{
                        p: { xs: 1.5, sm: 2 },
                        borderBottom: entries.length ? '1px solid #dbe1eb' : 0,
                    }}
                >
                    <Typography component="h2" variant="h6">
                        Previously downloaded
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#415c7b' }}>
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
                                    setCollapsed(true)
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
                                                          bgcolor: '#e6efff',
                                                          color: '#194f92',
                                                          borderColor: '#a9c8f1',
                                                      }
                                                    : undefined
                                            }
                                            onClick={() => {
                                                setFilter(method)
                                                setCollapsed(true)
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
                                color: '#194f92',
                                bgcolor: '#e6efff',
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
                        <Typography variant="body2" sx={{ color: '#415c7b', maxWidth: 330 }}>
                            {entries.length
                                ? 'Try a different name or show all download methods.'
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
                        gap: 1,
                        p: visible.length ? { xs: 1, sm: 1.5 } : 0,
                        bgcolor: '#f6f8fc',
                    }}
                >
                    {visible.map((entry) => {
                        const selectedRow = entry === active
                        const expanded = selectedRow && !collapsed
                        const highlighted = isMobile ? expanded : selectedRow
                        const meta = [
                            dateLabel(entry.date),
                            `${entry.items.length} selected`,
                            `${entry.count ?? 0} files`,
                            humanFileSize(entry.size ?? 0),
                            `Union: ${unionLabel(entry).toLowerCase()}`,
                        ]
                        const Icon =
                            entry.method === 'zip'
                                ? ArchiveIcon
                                : isScript(entry)
                                  ? CodeIcon
                                  : DescriptionIcon
                        return (
                            <Box
                                key={entry.id}
                                sx={{
                                    ...surface,
                                    borderColor: highlighted ? '#729bd0' : '#dbe1eb',
                                    minWidth: 0,
                                    overflow: 'hidden',
                                    boxShadow: highlighted ? '0 0 0 1px #92b5e2' : undefined,
                                }}
                            >
                                <Button
                                    fullWidth
                                    aria-pressed={!isMobile ? selectedRow : undefined}
                                    aria-expanded={isMobile ? expanded : undefined}
                                    aria-controls={
                                        isMobile && expanded ? 'history-entry-details' : undefined
                                    }
                                    onClick={() => {
                                        setFeedback(null)
                                        if (!selectedRow) {
                                            setRenaming(null)
                                        }
                                        setCollapsed(isMobile && expanded)
                                        setSelected(entry.id)
                                    }}
                                    sx={{
                                        'display': 'grid',
                                        'gridTemplateColumns': {
                                            xs: '42px minmax(0, 1fr) auto',
                                            sm: '54px minmax(0, 1fr) auto',
                                        },
                                        'textAlign': 'left',
                                        'textTransform': 'none',
                                        'alignItems': 'start',
                                        'gap': { xs: 0.75, sm: 1.25 },
                                        'p': 1.5,
                                        'borderRadius': 0,
                                        'color': '#18243a',
                                        'bgcolor': highlighted ? '#eaf3ff' : 'white',
                                        '&:hover': { bgcolor: highlighted ? '#e0eeff' : '#f1f6fd' },
                                        '&:focus-visible': {
                                            outline: '2px solid #194f92',
                                            outlineOffset: -2,
                                        },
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
                                    <Box sx={{ minWidth: 0 }}>
                                        <Stack direction="row" alignItems="center" gap={0.5}>
                                            {entry.pinned && (
                                                <PushPinIcon
                                                    titleAccess="Pinned"
                                                    sx={{ fontSize: 15, color: '#194f92' }}
                                                />
                                            )}
                                            <Typography fontWeight="bold" noWrap title={entry.name}>
                                                {entry.name}
                                            </Typography>
                                        </Stack>
                                        <Typography
                                            variant="caption"
                                            component="div"
                                            title={meta.join(' · ')}
                                            sx={{
                                                color: '#415c7b',
                                                lineHeight: 1.5,
                                                whiteSpace: { xs: 'normal', sm: 'nowrap' },
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                            }}
                                        >
                                            {meta.map((part, index) => (
                                                <React.Fragment key={index}>
                                                    {index > 0 && ' · '}
                                                    <Box
                                                        component="span"
                                                        sx={{ whiteSpace: 'nowrap' }}
                                                    >
                                                        {part}
                                                    </Box>
                                                </React.Fragment>
                                            ))}
                                        </Typography>
                                    </Box>
                                    <Stack alignItems="end" spacing={0.5}>
                                        <Box
                                            component="span"
                                            sx={{
                                                px: 0.75,
                                                py: 0.35,
                                                borderRadius: 5,
                                                color: '#234665',
                                                bgcolor:
                                                    entry.method === 'zip' ? '#e1f3ed' : '#edf1f8',
                                                fontSize: 10,
                                                fontWeight: 'bold',
                                                justifySelf: 'end',
                                            }}
                                        >
                                            {entry.status}
                                        </Box>
                                        {isMobile && (
                                            <ExpandMoreIcon
                                                sx={{
                                                    fontSize: 18,
                                                    color: '#415c7b',
                                                    transform: expanded ? 'rotate(180deg)' : 'none',
                                                }}
                                            />
                                        )}
                                    </Stack>
                                </Button>
                                {isMobile && expanded && (
                                    <Box
                                        id="history-entry-details"
                                        sx={{ borderTop: '1px solid #b9cfea' }}
                                    >
                                        {renderDetails(entry)}
                                    </Box>
                                )}
                            </Box>
                        )
                    })}
                </Box>
            </Box>
            {!isMobile && active && (
                <Box
                    sx={{
                        ...surface,
                        width: 'min(42%, 520px)',
                        flexShrink: 0,
                        overflow: 'auto',
                        alignSelf: 'flex-start',
                        maxHeight: '100%',
                        boxSizing: 'border-box',
                    }}
                >
                    {renderDetails(active)}
                </Box>
            )}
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
                        }[dialog]
                    }
                </DialogTitle>
                <DialogContent>
                    <Typography>
                        {dialog === 'replace'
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
    isMobile: PropTypes.bool,
    onRestore: PropTypes.func.isRequired,
    onViewCart: PropTypes.func.isRequired,
}
