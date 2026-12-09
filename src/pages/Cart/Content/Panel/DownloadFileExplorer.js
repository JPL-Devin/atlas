import React from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import FolderIcon from '@mui/icons-material/FolderOutlined'
import FileIcon from '@mui/icons-material/InsertDriveFileOutlined'
import ImageIcon from '@mui/icons-material/ImageOutlined'
import MetadataIcon from '@mui/icons-material/DataObjectOutlined'
import AccountTreeIcon from '@mui/icons-material/AccountTreeOutlined'
import { humanFileSize } from '../../../../core/utils'
import { cardBarBackground, cardBarDivider } from '../cardBarColors'

const icons = { folder: FolderIcon, image: ImageIcon, metadata: MetadataIcon, file: FileIcon }
const format = (n) => n.toLocaleString('en-US')
const row = {
    display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center',
    gap: { xs: 1, sm: 2 }, minHeight: 28, px: { xs: 1, sm: 2 }, py: 1, boxSizing: 'border-box', fontSize: 12, lineHeight: 1.4,
}
const fileRowStyle = { ...row, '&:hover': { bgcolor: 'swatches.grey.grey100' } }

function fileRow(node) {
    const { kind, name, count, size, children, more } = node
    const Icon = icons[kind]
    const pending = kind === 'pending'
    const contents = (
        <>
            <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                {!pending && <Box component="span" data-disclosure={children ? '' : undefined} aria-hidden="true" sx={{ flex: '0 0 8px', fontSize: 12, color: 'swatches.grey.grey600' }} />}
                {Icon && <Icon sx={{ color: 'swatches.grey.grey600', fontSize: 16, flexShrink: 0 }} />}
                {pending ? (
                    <Box component="span" sx={{ color: 'swatches.grey.grey600', fontStyle: 'italic' }}>
                        {count == null ? 'Matching files' : `${format(count)} ${more ? 'more ' : 'matching '}${count === 1 ? 'file' : 'files'}`}
                    </Box>
                ) : (
                    <Box component="code" sx={{ minWidth: 0, overflowWrap: 'anywhere', fontSize: 12 }}>{name}</Box>
                )}
            </Box>
            <Box component="span" sx={{ textAlign: 'right', color: 'swatches.grey.grey600', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {size != null ? humanFileSize(size) : !pending && count != null ? format(count) : ''}
            </Box>
        </>
    )
    if (!children) {return <Box sx={fileRowStyle}>{contents}</Box>}
    return (
        <Box component="details" open sx={{
            '& > summary [data-disclosure]::before': { content: '"▸"' },
            '&[open] > summary [data-disclosure]::before': { content: '"▾"' },
        }}>
            <Box component="summary" sx={{
                ...fileRowStyle, cursor: 'pointer', listStyle: 'none', '&::-webkit-details-marker': { display: 'none' },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'accent.secondary', outlineOffset: -2 },
            }}>
                {contents}
            </Box>
            <Box sx={{ ml: { xs: 1, sm: 3 }, pl: 0.5, borderLeft: 1, borderColor: 'swatches.grey.grey200' }}>
                {children.map((child, index) => <React.Fragment key={`${child.kind}:${child.name}:${index}`}>{fileRow(child)}</React.Fragment>)}
            </Box>
        </Box>
    )
}

export default function DownloadFileExplorer({ preview, zip }) {
    return (
        <Box>
            <Box role="group" aria-label="Example file tree" sx={{
                border: 1, borderColor: 'swatches.grey.grey200', borderRadius: '8px', overflow: 'hidden', bgcolor: 'common.white',
            }}>
                <Box sx={{
                    ...row, bgcolor: cardBarBackground, borderBottom: 1, borderColor: cardBarDivider,
                    color: 'swatches.grey.grey700', fontWeight: 700, minHeight: 36, fontSize: 13,
                }}>
                    <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <AccountTreeIcon sx={{ fontSize: 17 }} /> Example files
                    </Box>
                    <Typography variant="caption" sx={{ color: 'swatches.grey.grey600', textAlign: 'right', letterSpacing: 0 }}>{zip ? 'After extraction' : 'After running the script'}</Typography>
                </Box>
                <Box sx={{ ...row, bgcolor: 'swatches.grey.grey100', color: 'swatches.grey.grey600', fontWeight: 700, borderBottom: 1, borderColor: 'swatches.grey.grey150' }}>
                    <span>Name</span><span>Count / Size</span>
                </Box>
                {fileRow({ kind: 'folder', name: preview.root, children: preview.rows })}
                {preview.pending.length > 0 && (
                    <Box sx={{ borderTop: 1, borderColor: 'swatches.grey.grey150', bgcolor: 'swatches.grey.grey100', py: 1 }}>
                        <Typography component="p" sx={{ px: 2, pt: 1, fontSize: 12, fontWeight: 700 }}>Paths resolved at download</Typography>
                        {preview.pending.map(({ name, count, more }, index) => (
                            <Box key={`${name}:${index}`} sx={{ ...row, color: 'swatches.grey.grey600' }}>
                                <Box component="span" sx={{ fontStyle: 'italic' }}>{name}</Box>
                                <span>{count == null ? 'Count unknown' : `${format(count)} ${more ? 'more ' : ''}${count === 1 ? 'file' : 'files'}`}</span>
                            </Box>
                        ))}
                    </Box>
                )}
                {preview.truncated && <Typography component="p" variant="caption" sx={{ px: 0.75, py: 0.5 }}>More results not shown.</Typography>}
                {!preview.rows.length && !preview.pending.length && <Typography variant="caption" sx={{ p: 0.75 }}>No example files for the selected products.</Typography>}
            </Box>
            <Typography component="p" sx={{ mt: 2, fontSize: 12, lineHeight: 1.45, color: 'swatches.grey.grey600' }}>
                Match counts are estimates. Atlas does not resolve all filenames for this preview.
            </Typography>
        </Box>
    )
}

DownloadFileExplorer.propTypes = { preview: PropTypes.object.isRequired, zip: PropTypes.bool }
