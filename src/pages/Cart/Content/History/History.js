import React, { useLayoutEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Link } from 'react-router-dom'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCartOutlined'
import ArchiveIcon from '@mui/icons-material/ArchiveOutlined'
import CodeIcon from '@mui/icons-material/Code'
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { humanFileSize, copyToClipboard } from '../../../../core/utils'
import { useDispatch } from 'react-redux'
import { setSnackBarText } from '../../../../core/redux/actions/actions'
import { HASH_PATHS } from '../../../../core/constants'
import { CartRow } from '../CartView/CartView'
import CartEntryType from '../CartEntryType'
import { cartEntryDisplay } from '../cartEntryDisplay'
import { cardBarBackground, cardBarDivider } from '../cardBarColors'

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
const hasFolderLayout = (entry) => entry.method === 'zip' || isScript(entry)
const usesIndividualFolders = (entry) => entry.union === false
const badge = {
    px: '4px', borderRadius: '4px', bgcolor: 'swatches.grey.grey150', color: 'swatches.grey.grey800',
    fontSize: 12, fontWeight: 'bold', lineHeight: '20px',
}
const historyMeta = {
    display: 'flex', p: '0 8px 6px',
    color: 'swatches.grey.grey600', fontSize: 12, overflowWrap: 'anywhere',
}

export default function History({ entries, onRestore }) {
    const dispatch = useDispatch()
    const [expandedId, setExpandedId] = useState(null)
    const [detailLimit, setDetailLimit] = useState(40)
    const [detailStart, setDetailStart] = useState(0)
    const pageStatus = useRef(null)
    const focusPage = useRef(false)
    useLayoutEffect(() => {
        if (focusPage.current) {
            focusPage.current = false
            pageStatus.current?.focus()
        }
    }, [detailStart])
    const goToDetailPage = (start) => {
        focusPage.current = true
        setDetailStart(start)
    }
    const timeline = [...entries].sort((a, b) => new Date(b.date) - new Date(a.date))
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
                <div><dt>Filename:</dt>{' '}<dd><span>{entry.filename}</span>{' '}
                    <Button size="small" sx={{ color: 'accent.secondary' }} onClick={async () => {
                        const copied = await copyToClipboard(entry.filename)
                        dispatch(setSnackBarText(copied ? 'Filename copied' : 'Could not copy filename', copied ? 'success' : 'warning'))
                    }}>Copy filename</Button></dd>
                </div>
                <div><dt>Method:</dt>{' '}<dd>{entry.method.toUpperCase()}</dd></div>
                <div><dt>Product types:</dt>{' '}<dd>{entry.productKeys.map((key) => productNames[key] || key).join(', ')}</dd></div>
                {hasFolderLayout(entry) && <div><dt>Folder layout:</dt>{' '}<dd>{usesIndividualFolders(entry) ? 'Flat folder per item' : 'Archive paths'}</dd></div>}
            </Box>
            {hasFolderLayout(entry) && usesIndividualFolders(entry) && entry.items.some(({ type }) => type === 'directory') && (
                <Typography variant="body2">Selected folders kept their own subfolders.</Typography>
            )}
            {entry.status?.startsWith('Partial') && <Typography variant="body2">
                {entry.written != null && `Saved ${entry.written.toLocaleString()} ${entry.written === 1 ? 'file' : 'files'}. `}
                {entry.savedBytes != null && `Saved output: ${humanFileSize(entry.savedBytes) ?? '0 B'}. `}
                {entry.failures != null && `${entry.failures.toLocaleString()} ${entry.failures === 1 ? 'failure' : 'failures'}. `}
                Restore selects the original request, not just the missing files.
            </Typography>}
            {entry.failedPaths?.length > 0 && <Box sx={{ overflowWrap: 'anywhere', fontSize: 13 }}>
                <strong>Failed paths (up to 25)</strong>
                <ul>{entry.failedPaths.map((path, index) => <li key={index}>{path}</li>)}</ul>
            </Box>}
            {entry.items.length > 1 && <Stack role="group" aria-label="Items included" spacing={1}>
                {entry.items.slice(detailStart, entry.items.length > 200 ? detailStart + 40 : detailLimit).map((data, index) => (
                    <CartRow key={index} data={data} readOnly heading="h5" />
                ))}
                {entry.items.length > 200 && <>
                    <Typography role="status" tabIndex={-1} ref={pageStatus} variant="caption">
                        Showing {detailStart + 1}–{Math.min(detailStart + 40, entry.items.length)} of {entry.items.length} items
                    </Typography>
                    <Stack direction="row" role="group" aria-label="Download item pages">
                        <Button disabled={!detailStart} onClick={() => goToDetailPage(detailStart - 40)} sx={{ color: 'accent.secondary', minHeight: 44 }}>Previous items</Button>
                        <Button disabled={detailStart + 40 >= entry.items.length} onClick={() => goToDetailPage(detailStart + 40)} sx={{ color: 'accent.secondary', minHeight: 44 }}>Next items</Button>
                    </Stack>
                </>}
                {entry.items.length <= 200 && entry.items.length > detailLimit && <Button onClick={() => setDetailLimit(detailLimit + 40)} sx={{ color: 'accent.secondary' }}>
                    Show more history items ({detailLimit} of {entry.items.length} shown)
                </Button>}
            </Stack>}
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
                    <Typography variant="body2" sx={{ color: 'swatches.grey.grey600' }}>
                        Review saved downloads and restore the items and settings to your cart.
                    </Typography>
                </Box>
                {!entries.length && (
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
                            <ArchiveIcon />
                        </Box>
                        <Typography component="h3" fontWeight="bold">
                            No download history yet.
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{ color: 'swatches.grey.grey600', maxWidth: 330 }}
                        >
                            Completed ZIP downloads and saved scripts or exports will appear here.
                        </Typography>
                        <Button
                            variant="outlined"
                            color="inherit"
                            size="small"
                            component={Link}
                            to={HASH_PATHS.cart}
                        >
                            Back to cart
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
                        p: entries.length ? '12px' : 0,
                    }}
                >
                    {timeline.map((entry, index) => {
                        const day = dateLabel(entry.date)
                        const time = timeLabel(entry.date)
                        const previous = timeline[index - 1]
                        const next = timeline[index + 1]
                        const newDay = !previous || dateLabel(previous.date) !== day
                        const continuesDay = next && dateLabel(next.date) === day
                        const method = entry.method.toUpperCase()
                        const label = `${method} download, ${day} ${time}`
                        const size = humanFileSize(entry.size) ?? 'Size unknown'
                        const partial = entry.status?.startsWith('Partial')
                        const count = partial ? entry.count : entry.written ?? entry.count
                        const singleItem = entry.items.length === 1 ? entry.items[0] : null
                        const isGroup = entry.items.length > 1
                        const types = isGroup ? [...new Set(entry.items.map(({ type }) => type))] : []
                        const names = isGroup ? entry.items.slice(0, 2)
                            .map(({ type, item }) => cartEntryDisplay(type, item).title).join(', ') : ''
                        const remaining = entry.items.length - 2
                        const products = entry.productKeys.map((key) => productNames[key] || key).join(', ')
                        const productBadge = products && (
                            <Box component="span" sx={{ ...badge, minWidth: 0, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{products}</Box>
                        )
                        const folderBadge = hasFolderLayout(entry) && usesIndividualFolders(entry) && (
                            <Box component="span" sx={badge}>Flat folders</Box>
                        )
                        const Icon =
                            entry.method === 'zip'
                                ? ArchiveIcon
                                : isScript(entry)
                                  ? CodeIcon
                                  : DescriptionIcon
                        const expanded = entry.id === expandedId
                        const detailsId = `history-entry-details-${index}`
                        const card = (
                            <Box component="article" aria-label={label}
                                sx={{ ...surface, borderRadius: '6px', minWidth: 0, overflow: 'hidden' }}>
                                <Stack direction="row" alignItems="center" gap={0.5} data-history-bar sx={{
                                    minHeight: 42, px: { xs: '5px', sm: '8px' },
                                    bgcolor: cardBarBackground,
                                    borderBottom: 1, borderColor: cardBarDivider,
                                    boxShadow: expanded ? (theme) => `inset 3px 0 ${theme.palette.accent.main}` : 'none',
                                }}>
                                    <Box component="span" sx={{
                                        ...badge,
                                        display: 'inline-flex', alignItems: 'center', gap: '3px',
                                        flexShrink: 0,
                                    }}>
                                        <Icon sx={{ fontSize: 14 }} />
                                        {method}
                                    </Box>
                                    <Box component="span" title={entry.status} sx={{
                                        color: 'swatches.grey.grey600', fontSize: { xs: 11, sm: 12 }, fontWeight: 'bold',
                                        lineHeight: 1.15,
                                    }}>
                                        {entry.status ?? 'Status unknown'}{entry.failures > 0 && ` · ${entry.failures} ${entry.failures === 1 ? 'failure' : 'failures'}`}
                                    </Box>
                                    <Stack role="group" aria-label="Download actions" direction="row" gap={0.5}
                                        sx={{ ml: 'auto', flexShrink: 0, alignItems: 'center' }}>
                                        <Button variant="outlined" size="small" onClick={() => onRestore(entry)}
                                            title="Select the items from this download without removing other cart items"
                                            aria-label="Restore to cart" startIcon={<AddShoppingCartIcon />}
                                            sx={{
                                                'px': { xs: 1, sm: 3 }, 'minHeight': { xs: 44, sm: 36 }, 'whiteSpace': 'nowrap',
                                                'color': 'accent.secondary', 'borderColor': 'swatches.grey.grey300',
                                                'bgcolor': 'background.paper',
                                                '&:hover': { bgcolor: 'swatches.blue.blue50', borderColor: 'accent.secondary' },
                                                '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'accent.secondary', outlineOffset: 1 },
                                            }}>
                                            Restore<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, ml: '0.25em' }}>to cart</Box>
                                        </Button>
                                        <Tooltip title={expanded ? 'Hide details' : 'Show details'}>
                                            <IconButton size="small"
                                                aria-label={`${expanded ? 'Hide' : 'Show'} details for ${label}`}
                                                aria-expanded={expanded}
                                                aria-controls={expanded ? detailsId : undefined}
                                                onClick={() => {
                                                    setDetailLimit(40)
                                                    setDetailStart(0)
                                                    setExpandedId(expanded ? null : entry.id)
                                                }}>
                                                <ExpandMoreIcon fontSize="small" sx={{ transform: expanded ? 'rotate(180deg)' : 'none' }} />
                                            </IconButton>
                                        </Tooltip>
                                    </Stack>
                                </Stack>
                                {singleItem ? (
                                    <CartRow data={singleItem} readOnly embedded typeBadgeSuffix={productBadge} badges={folderBadge} />
                                ) : (
                                    <Box sx={{ p: '6px 8px' }}>
                                        <Stack direction="row" alignItems="center" gap={0.5} flexWrap="wrap">
                                            <Box component="span" sx={badge}>
                                                {isGroup ? `Group · ${entry.items.length.toLocaleString()} items` : 'No items recorded'}
                                            </Box>
                                            {types.map((type) => <CartEntryType key={type} type={type} />)}
                                            {productBadge}
                                            {folderBadge}
                                        </Stack>
                                        {isGroup && (
                                            <Stack direction="row" alignItems="baseline" gap={0.75} sx={{ mt: 0.5 }}>
                                                <Typography component="h4" noWrap title={names} sx={{ fontSize: 14, fontWeight: 'bold' }}>
                                                    {names}
                                                </Typography>
                                                {remaining > 0 && <Typography variant="caption" sx={{ flexShrink: 0 }}>+{remaining} more</Typography>}
                                            </Stack>
                                        )}
                                    </Box>
                                )}
                                <Box sx={historyMeta}>
                                    <Box component="span" data-history-totals sx={{ ml: 'auto', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                        {partial && 'Requested: '}<strong>{size}</strong> · <span>{count == null ? 'File count unknown' : `${count.toLocaleString()} ${count === 1 ? 'file' : 'files'}`}</span>
                                    </Box>
                                </Box>
                                {expanded && renderDetails(entry, detailsId)}
                            </Box>
                        )
                        return (
                            <React.Fragment key={entry.id}>
                                {newDay && (
                                    <Typography component="h3" sx={{
                                        fontSize: 13, fontWeight: 'bold', mt: index ? 0.75 : 0,
                                    }}>{day}</Typography>
                                )}
                                <Box sx={{
                                    display: 'grid', gridTemplateColumns: { xs: '40px minmax(0,1fr)', sm: '57px minmax(0,1fr)' },
                                    gap: { xs: '6px', sm: '10px' },
                                }}>
                                    <Typography component="time" dateTime={entry.date} aria-hidden="true" sx={{
                                        'position': 'relative', 'borderLeft': 2, 'borderColor': 'swatches.grey.grey500',
                                        'mb': continuesDay ? '-8px' : 0,
                                        'pt': '10px', 'pl': { xs: '5px', sm: '11px' },
                                        'fontSize': { xs: 10, sm: 12 }, 'fontVariantNumeric': 'tabular-nums',
                                        'color': 'swatches.grey.grey600',
                                        '&::before': {
                                            content: '""', position: 'absolute', left: -4, top: 16,
                                            width: 6, height: 6, borderRadius: '50%', bgcolor: 'swatches.grey.grey500',
                                        },
                                    }}>{time}</Typography>
                                    {card}
                                </Box>
                            </React.Fragment>
                        )
                    })}
                </Box>
            </Box>
        </Box>
    )
}

History.propTypes = {
    entries: PropTypes.arrayOf(PropTypes.object).isRequired,
    onRestore: PropTypes.func.isRequired,
}
