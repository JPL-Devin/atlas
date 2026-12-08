import React from 'react'
import PropTypes from 'prop-types'
import Box from '@mui/material/Box'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import FolderIcon from '@mui/icons-material/Folder'
import SearchIcon from '@mui/icons-material/Search'
import CodeIcon from '@mui/icons-material/Code'
import ImageIcon from '@mui/icons-material/Image'

const typeStyles = {
    query: ['Search query', SearchIcon, '#194f92', '#e6efff', '#6293d7'],
    regex: ['Regex query', CodeIcon, '#593889', '#efe9fa', '#9576c6'],
    directory: ['Folder', FolderIcon, '#704e15', '#fff2d8', '#bd9451'],
    file: ['File', InsertDriveFileOutlinedIcon, '#465674', '#eaf0f7', '#7f94b4'],
    image: ['Single image', ImageIcon, '#1a6152', '#e1f3ed', '#519b89'],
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
                'fontSize': 13,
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
