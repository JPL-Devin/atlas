import React, { useEffect, useState } from 'react'
import axios from 'axios'
import PropTypes from 'prop-types'

import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import ListItemText from '@mui/material/ListItemText'
import Typography from '@mui/material/Typography'

import { domain, endpoints } from '../../core/constants'
import { folderDownloadQuery } from '../../core/downloaders/archiveLayout'
import { getHeader, humanFileSize } from '../../core/utils'

const standards = ['pds4', 'pds3']

export const useHybridCopyCounts = (hybridUris, enabled) => {
    const pds3Uri = hybridUris?.pds3 || ''
    const pds4Uri = hybridUris?.pds4 || ''
    const signature = enabled ? `${pds3Uri}|${pds4Uri}` : ''
    const [result, setResult] = useState({ signature: '', loading: false, counts: {} })

    useEffect(() => {
        if (!signature) {
            return undefined
        }

        const controller = new AbortController()
        const uris = { pds3: pds3Uri, pds4: pds4Uri }

        Promise.all(
            standards.map(async (standard) => {
                const uri = uris[standard]
                const query = uri ? folderDownloadQuery(uri) : null
                if (!query) {
                    return [standard, null]
                }

                try {
                    const { data } = await axios.post(
                        `${domain}${endpoints.archive}`,
                        {
                            query,
                            size: 0,
                            track_total_hits: true,
                            aggs: { bytes: { sum: { field: 'archive.size' } } },
                        },
                        { ...getHeader(), signal: controller.signal }
                    )
                    const total = data?.hits?.total
                    return [
                        standard,
                        {
                            files: typeof total === 'number' ? total : total?.value ?? 0,
                            bytes: data?.aggregations?.bytes?.value ?? 0,
                        },
                    ]
                } catch {
                    return [standard, null]
                }
            })
        ).then((entries) => {
            if (!controller.signal.aborted) {
                setResult({ signature, loading: false, counts: Object.fromEntries(entries) })
            }
        })

        return () => controller.abort()
    }, [pds3Uri, pds4Uri, signature])

    return result.signature === signature
        ? { loading: result.loading, counts: result.counts }
        : { loading: Boolean(signature), counts: {} }
}

const HybridCartMenu = ({
    anchorEl,
    open,
    onClose,
    name,
    hybridUris,
    itemType,
    selectedHybridCount,
    onSelect,
}) => {
    const isSelection = selectedHybridCount != null
    const { loading, counts } = useHybridCopyCounts(
        hybridUris,
        open && !isSelection && itemType === 'directory'
    )

    const getSecondary = (standard) => {
        if (isSelection) {
            return `Applies to ${selectedHybridCount} selected hybrid items`
        }
        if (itemType === 'directory') {
            if (loading) {
                return 'counting…'
            }
            const count = counts[standard]
            return count
                ? `${new Intl.NumberFormat().format(count.files)} files · ${humanFileSize(
                      count.bytes,
                      true
                  )}`
                : null
        }
        return hybridUris?.[standard] || null
    }

    return (
        <Menu
            anchorEl={anchorEl}
            open={Boolean(open && anchorEl)}
            onClose={onClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            PaperProps={{
                sx: {
                    bgcolor: '#fff',
                    color: '#111',
                    border: '1px solid #dcdcdc',
                    borderRadius: '4px',
                    boxShadow:
                        '0 5px 5px -3px rgba(0,0,0,.2), 0 8px 10px 1px rgba(0,0,0,.14), 0 3px 14px 2px rgba(0,0,0,.12)',
                    minWidth: 320,
                    maxWidth: 420,
                },
            }}
        >
            <Typography
                component="div"
                sx={{
                    px: 2,
                    pt: 1,
                    pb: 0.5,
                    color: '#656666',
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                }}
            >
                {isSelection ? name || 'Add selected copies to cart' : `Add ${name} to cart`}
            </Typography>
            {standards.map((standard) => {
                const label = `Add ${standard.toUpperCase()} ${isSelection ? 'copies' : 'copy'}`
                const secondary = getSecondary(standard)
                return (
                    <MenuItem
                        key={standard}
                        disabled={!isSelection && !hybridUris?.[standard]}
                        sx={{
                            '&:hover, &.Mui-focusVisible': {
                                backgroundColor: '#f2f6fd',
                            },
                        }}
                        onClick={() => {
                            onSelect(standard)
                            onClose()
                        }}
                    >
                        <ListItemText
                            primary={
                                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    {label}
                                    {standard === 'pds4' && (
                                        <span
                                            style={{
                                                background: '#eee',
                                                borderRadius: 3,
                                                color: '#656666',
                                                fontSize: 9.5,
                                                fontWeight: 700,
                                                letterSpacing: '.5px',
                                                marginLeft: 'auto',
                                                padding: '1px 5px',
                                            }}
                                        >
                                            DEFAULT
                                        </span>
                                    )}
                                </span>
                            }
                            primaryTypographyProps={{
                                sx: {
                                    color: '#111',
                                    fontSize: 14,
                                    fontWeight: 600,
                                },
                            }}
                            secondary={secondary}
                            secondaryTypographyProps={{
                                sx: {
                                    color: '#444',
                                    fontSize: 12.5,
                                    overflowWrap: 'anywhere',
                                    whiteSpace: 'normal',
                                },
                            }}
                        />
                    </MenuItem>
                )
            })}
        </Menu>
    )
}

HybridCartMenu.propTypes = {
    anchorEl: PropTypes.any,
    open: PropTypes.bool,
    onClose: PropTypes.func,
    name: PropTypes.string,
    hybridUris: PropTypes.shape({
        pds3: PropTypes.string,
        pds4: PropTypes.string,
    }),
    itemType: PropTypes.string,
    selectedHybridCount: PropTypes.number,
    onSelect: PropTypes.func,
}

export default HybridCartMenu
