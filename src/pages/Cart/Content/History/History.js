import React, { useCallback, useRef, useState } from 'react'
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
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import ArchiveIcon from '@mui/icons-material/ArchiveOutlined'
import CodeIcon from '@mui/icons-material/Code'
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import CloseIcon from '@mui/icons-material/Close'
import DownloadIcon from '@mui/icons-material/DownloadOutlined'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import PushPinIcon from '@mui/icons-material/PushPin'
import SearchIcon from '@mui/icons-material/Search'
import { humanFileSize } from '../../../../core/utils'
import { writeHistory } from '../../../../core/downloaders/downloadHistory'
import DownloadPreview, { downloadMethods } from '../Panel/DownloadPreview'
import CartEntryType from '../CartEntryType'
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
const surface = {
    border: 1,
    borderColor: 'swatches.grey.grey200',
    borderRadius: 2,
    bgcolor: 'white',
}

function SectionHeading({ children }) {
    return (
        <Typography
            component="h3"
            variant="subtitle2"
            sx={{ mb: 1, color: 'swatches.grey.grey800', fontWeight: 'bold' }}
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
    const pendingRename = useRef(null)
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
    const renderDetails = (entry) => {
        const meta = [
            entry.method.toUpperCase(),
            dateLabel(entry.date),
            `${entry.items.length} selected`,
            `${entry.count ?? 0} files`,
            humanFileSize(entry.size ?? 0),
        ]
        const copyRunCommand = async () => {
            setAnchor(null)
            const command = entry.filename.endsWith('.bat')
                ? entry.filename
                : 'source ' + entry.filename
            try {
                await navigator.clipboard.writeText(command)
                setNotice('Run command copied.')
            } catch {
                setNotice(command)
            }
        }

        return (
            <Stack
                component="section"
                aria-label="Download details"
                spacing={3}
                sx={{ p: 3, minWidth: 0, overflowWrap: 'anywhere', scrollMarginTop: 12 }}
            >
                <Box>
                    {renaming === entry.id ? (
                        <Stack
                            component="form"
                            gap={1}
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
                        <Typography component="h2" variant="h6">
                            {entry.name}
                        </Typography>
                    )}
                    <Typography
                        variant="caption"
                        component="div"
                        sx={{ color: 'swatches.grey.grey600' }}
                    >
                        {meta.map((part, index) => (
                            <React.Fragment key={index}>
                                {index > 0 && ' · '}
                                <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                                    {part}
                                </Box>
                            </React.Fragment>
                        ))}
                    </Typography>
                </Box>
                <Stack
                    role="group"
                    aria-label="Download actions"
                    direction="row"
                    gap={1}
                    sx={{
                        'alignItems': 'stretch',
                        'flexWrap': 'nowrap',
                        '& .MuiButton-root': {
                            minWidth: 0,
                            px: 2,
                            whiteSpace: 'nowrap',
                            fontSize: 12,
                        },
                    }}
                >
                    <Button
                        size="small"
                        variant="contained"
                        aria-haspopup="menu"
                        aria-expanded={anchor?.kind === 'restore'}
                        endIcon={<ArrowDropDownIcon />}
                        onClick={(event) =>
                            setAnchor({ element: event.currentTarget, kind: 'restore' })
                        }
                    >
                        Restore to cart
                    </Button>
                    <Tooltip title="Download again">
                        <Button
                            size="small"
                            color="inherit"
                            variant="outlined"
                            aria-label="Download again"
                            onClick={() => onRestore(entry, false, true)}
                        >
                            <Box
                                component="span"
                                sx={{ '@media (max-width: 359px)': { display: 'none' } }}
                            >
                                Download again
                            </Box>
                            <DownloadIcon
                                sx={{
                                    'display': 'none',
                                    '@media (max-width: 359px)': { display: 'block' },
                                }}
                                fontSize="small"
                            />
                        </Button>
                    </Tooltip>
                    <Tooltip title="More download actions">
                        <IconButton
                            size="small"
                            aria-label="More download actions"
                            aria-haspopup="menu"
                            aria-expanded={anchor?.kind === 'more'}
                            onClick={(event) =>
                                setAnchor({ element: event.currentTarget, kind: 'more' })
                            }
                            sx={{
                                flexShrink: 0,
                                border: 1,
                                borderColor: 'divider',
                                borderRadius: 1,
                            }}
                        >
                            <MoreHorizIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                    <Menu
                        anchorEl={anchor?.element}
                        open={Boolean(anchor)}
                        onClose={() => setAnchor(null)}
                        onTransitionExited={() => {
                            if (pendingRename.current === entry.id) {
                                pendingRename.current = null
                                setRenaming(entry.id)
                            }
                        }}
                    >
                        {anchor?.kind === 'restore'
                            ? [
                                  <MenuItem
                                      key="add"
                                      onClick={() => {
                                          setAnchor(null)
                                          onRestore(entry, false)
                                      }}
                                  >
                                      Add to cart
                                  </MenuItem>,
                                  <MenuItem key="replace" onClick={() => edit('replace')}>
                                      Replace cart
                                  </MenuItem>,
                              ]
                            : [
                                  isScript(entry) && (
                                      <MenuItem key="copy" onClick={copyRunCommand}>
                                          Copy run command
                                      </MenuItem>
                                  ),
                                  <MenuItem
                                      key="rename"
                                      onClick={() => {
                                          setName(entry.name)
                                          pendingRename.current = entry.id
                                          setAnchor(null)
                                      }}
                                  >
                                      Rename
                                  </MenuItem>,
                                  <MenuItem
                                      key="pin"
                                      onClick={() => {
                                          setAnchor(null)
                                          setSelected(entry.id)
                                          change({ pinned: !entry.pinned })
                                      }}
                                  >
                                      {entry.pinned ? 'Unpin' : 'Pin'}
                                  </MenuItem>,
                                  <MenuItem key="remove" onClick={() => edit('remove')}>
                                      Remove from history
                                  </MenuItem>,
                              ]}
                    </Menu>
                </Stack>
                {notice && (
                    <Typography role="status" variant="body2">
                        {notice}
                    </Typography>
                )}
                <Box
                    component="dl"
                    sx={{
                        'display': 'grid',
                        'gridTemplateColumns': 'auto minmax(0, 1fr)',
                        'gap': '4px 12px',
                        'm': 0,
                        'fontSize': 13,
                        '& dt': { fontWeight: 'bold' },
                        '& dd': { m: 0 },
                    }}
                >
                    <dt>Product types</dt>
                    <dd>{entry.productKeys.map((key) => productNames[key] || key).join(', ')}</dd>
                    <dt>Union</dt>
                    <dd>{unionLabel(entry)}</dd>
                </Box>
                <Box>
                    <SectionHeading>Items included</SectionHeading>
                    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
                        {entry.items.map(({ type, item }, index) => {
                            const { title, detail, full } = cartEntryDisplay(type, item)
                            return (
                                <Box
                                    component="li"
                                    key={index}
                                    sx={{
                                        'py': 1.5,
                                        '& + &': { borderTop: 1, borderColor: 'divider' },
                                    }}
                                >
                                    <Box
                                        sx={{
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
                                            sx={{ ml: 1 }}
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
                                                mt: 0.5,
                                                fontSize: 12,
                                                color: 'swatches.grey.grey600',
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
                <Box>
                    <SectionHeading>Files</SectionHeading>
                    <DownloadPreview
                        method={entry.method}
                        union={Boolean(entry.union)}
                        filename={entry.filename}
                        items={entry.items}
                    />
                </Box>
            </Stack>
        )
    }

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
                        borderBottom: entries.length ? 1 : 0,
                        borderColor: 'swatches.grey.grey200',
                    }}
                >
                    <Typography component="h2" variant="h6">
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
                                                          bgcolor: 'swatches.blue.blue50',
                                                          color: 'accent.secondary',
                                                          borderColor: 'swatches.blue.blue200',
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
                        bgcolor: 'swatches.grey.grey100',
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
                                    borderColor: highlighted
                                        ? 'accent.main'
                                        : 'swatches.grey.grey200',
                                    minWidth: 0,
                                    overflow: 'hidden',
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
                                        'color': 'text.primary',
                                        'bgcolor': highlighted ? 'swatches.blue.blue50' : 'white',
                                        '&:hover': {
                                            bgcolor: highlighted
                                                ? 'swatches.blue.blue100'
                                                : 'swatches.grey.grey100',
                                        },
                                        '&:focus-visible': {
                                            outline: '2px solid',
                                            outlineColor: (theme) => theme.palette.accent.secondary,
                                            outlineOffset: -2,
                                        },
                                    }}
                                >
                                    <Stack
                                        alignItems="center"
                                        sx={{
                                            p: 0.5,
                                            borderRadius: 1,
                                            bgcolor: 'swatches.grey.grey150',
                                            color: 'swatches.grey.grey800',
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
                                                    sx={{ fontSize: 15, color: 'accent.secondary' }}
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
                                                color: 'swatches.grey.grey600',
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
                                                color: 'swatches.grey.grey800',
                                                bgcolor:
                                                    entry.method === 'zip'
                                                        ? 'swatches.green.green200'
                                                        : 'swatches.grey.grey150',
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
                                                    color: 'swatches.grey.grey600',
                                                    transform: expanded ? 'rotate(180deg)' : 'none',
                                                }}
                                            />
                                        )}
                                    </Stack>
                                </Button>
                                {isMobile && expanded && (
                                    <Box
                                        id="history-entry-details"
                                        sx={{ borderTop: 1, borderColor: 'swatches.blue.blue200' }}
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
