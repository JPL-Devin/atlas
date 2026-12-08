import React from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import FolderIcon from '@mui/icons-material/Folder'
import SearchIcon from '@mui/icons-material/Search'
import CodeIcon from '@mui/icons-material/Code'
import ImageIcon from '@mui/icons-material/Image'
import { palette } from '../../../themes/light'

const { blue, grey, green, purple, yellow } = palette.swatches

const typeStyles = {
    query: ['Search query', SearchIcon, palette.accent.secondary, blue.blue50, palette.accent.main],
    regex: ['Regex query', CodeIcon, purple.purple600, grey.grey100, purple.purple400],
    directory: ['Folder', FolderIcon, yellow.yellow800, grey.grey100, yellow.yellow700],
    file: ['File', InsertDriveFileOutlinedIcon, grey.grey600, grey.grey100, grey.grey400],
    image: ['Single image', ImageIcon, grey.grey800, grey.grey100, green.green500],
}

export const getCartEntryType = (type) => typeStyles[type] ?? typeStyles.file
export const cartEntryTypes = Object.keys(typeStyles)

export default function CartEntryType({ type }) {
    const [label, Icon, color, backgroundColor] = getCartEntryType(type)
    return (
        <Box
            component="span"
            sx={{
                'display': 'inline-flex',
                'alignItems': 'center',
                'gap': '3px',
                'borderRadius': '4px',
                color,
                backgroundColor,
                'px': '4px',
                'py': '1px',
                'fontSize': 12,
                'fontWeight': 'bold',
                '& svg': { fontSize: 13 },
            }}
        >
            <Icon />
            {label}
        </Box>
    )
}

CartEntryType.propTypes = { type: PropTypes.string.isRequired }
