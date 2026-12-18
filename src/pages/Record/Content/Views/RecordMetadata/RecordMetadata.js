import React, { useMemo, useState } from 'react'
import { useDispatch } from 'react-redux'
import PropTypes from 'prop-types'

import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Box from '@mui/material/Box'
import Input from '@mui/material/Input'
import InputAdornment from '@mui/material/InputAdornment'
import Collapse from '@mui/material/Collapse'
import { SimpleTreeView } from '@mui/x-tree-view/SimpleTreeView'
import { TreeItem, treeItemClasses } from '@mui/x-tree-view/TreeItem'
import { useSpring, animated } from '@react-spring/web'

import MoreVertIcon from '@mui/icons-material/MoreVert'
import SearchIcon from '@mui/icons-material/Search'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import CloseIcon from '@mui/icons-material/Close'

import { makeStyles, withStyles } from '@mui/styles'
import { styled, useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import Highlighter from 'react-highlight-words'

import { setSnackBarText } from '../../../../../core/redux/actions/actions'
import { copyToClipboard } from '../../../../../core/utils.js'
import MenuButton from '../../../../../components/MenuButton/MenuButton'
import PanelHeader from '../../PanelHeader/PanelHeader'
import LabelActions from '../../PanelHeader/LabelActions'
import {
    formatLeafValue,
    getMatchingBranchIds,
    getRecordMetadata,
    isBranchNode,
    makeNodeItemId,
    nodeMatchesFilter,
} from './metadataData'

function TransitionComponent(props) {
    const style = useSpring({
        from: { opacity: 0, transform: 'translate3d(20px,0,0)' },
        to: { opacity: props.in ? 1 : 0, transform: `translate3d(${props.in ? 0 : 20}px,0,0)` },
    })

    return (
        <animated.div style={style}>
            <Collapse {...props} />
        </animated.div>
    )
}

TransitionComponent.propTypes = {
    in: PropTypes.bool,
}

const StyledTreeGroup = styled(TreeItem)(({ theme }) => ({
    'minHeight': theme.headHeights[3],
    'margin': '8px 0px',
    [`& .${treeItemClasses.content}`]: {
        'minHeight': theme.headHeights[3],
        'flex': 1,
        'justifyContent': 'left',
        'alignItems': 'center',
        'background': theme.palette.swatches.grey.grey0,
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'boxShadow': '0px 1px 4px 0px rgba(0,0,0,0)',
        'borderRadius': '0px',
        'padding': '0px 8px',
        'boxSizing': 'border-box',
        'width': 'auto',
        'transition': 'box-shadow 0.2s ease-in-out',
        '&:hover': {
            background: '#FFFFFF',
            boxShadow: '0px 2px 5px 0px rgba(0,0,0,0.15)',
        },
        [`&.${treeItemClasses.selected}`]: {
            background: '#FFFFFF !important',
        },
    },
    [`& .${treeItemClasses.iconContainer}`]: {
        '& svg': {
            fontSize: '24px !important',
            fill: theme.palette.accent.main,
        },
    },
    [`& .${treeItemClasses.label}`]: {
        fontSize: 14,
        lineHeight: `${theme.headHeights[3]}px`,
    },
    [`& .${treeItemClasses.groupTransition}`]: {
        marginLeft: 17,
        paddingLeft: 12,
        borderLeft: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
}))

const StyledTreeItem = styled(StyledTreeGroup)(({ theme }) => ({
    'minHeight': theme.headHeights[3],
    [`& .${treeItemClasses.iconContainer}`]: {
        display: 'none',
    },
    [`& .${treeItemClasses.label}`]: {
        paddingLeft: '8px',
    },
    [`& .${treeItemClasses.content}`]: {
        '&:hover': {
            cursor: 'default',
        },
    },
}))

const MetadataTreeLabel = withStyles((theme) => ({
    label: {
        display: 'flex',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        wordBreak: 'break-all',
    },
    key: {
        fontSize: '14px',
        fontWeight: 'bold',
        [theme.breakpoints.down('md')]: {
            fontSize: '12px',
        },
    },
    value: {
        marginLeft: '40px',
        marginRight: '8px',
        fontSize: '14px',
        [theme.breakpoints.down('md')]: {
            fontSize: '12px',
        },
    },
    highlight: {
        fontWeight: 'bold',
    },
    more: {
        'color': '#000000',
        'position': 'absolute',
        'top': '9px',
        'right': '10px',
        'padding': '2px 10px',
        'fontSize': '11px',
        'border': 'none',
        'background': theme.palette.swatches.grey.grey150,
        '&:hover': {
            border: 'none',
            background: theme.palette.swatches.blue.blue100,
        },
    },
}))((props) => {
    const { classes, valueKey, value, filterString } = props
    const MAX_LENGTH = 256
    const [expanded, setExpanded] = useState(false)
    const displayValue = formatLeafValue(value)

    return (
        <div>
            <div className={classes.label}>
                <div className={classes.key}>
                    <Highlighter
                        highlightClassName={classes.highlight}
                        searchWords={[filterString]}
                        autoEscape={true}
                        textToHighlight={String(valueKey)}
                    />
                </div>
                <div className={classes.value}>
                    <Highlighter
                        highlightClassName={classes.highlight}
                        searchWords={[filterString]}
                        autoEscape={true}
                        textToHighlight={
                            expanded
                                ? displayValue
                                : displayValue.substring(0, MAX_LENGTH) +
                                  (displayValue.length > MAX_LENGTH ? '...' : '')
                        }
                    />
                    {displayValue.length > MAX_LENGTH && (
                        <Button
                            className={classes.more}
                            variant="outlined"
                            aria-label="expand/collapse metadata value"
                            size="small"
                            onClick={() => setExpanded(!expanded)}
                        >
                            {expanded ? 'less' : 'more'}
                        </Button>
                    )}
                </div>
            </div>
        </div>
    )
})

const makeTree = (data, filterString, classes) => {
    const branchIds = []
    const depthTraversal = (node, parentPath = '', forceShown = false) => {
        const tree = []
        const keys = Object.keys(node)
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i]
            const value = node[key]
            const match = nodeMatchesFilter(key, value, filterString, forceShown)
            if (!match.shown) {
                continue
            }
            const itemId = makeNodeItemId(parentPath, key)
            if (isBranchNode(value)) {
                branchIds.push(itemId)
                tree.push(
                    <StyledTreeGroup
                        itemId={itemId}
                        key={itemId}
                        label={
                            <Highlighter
                                highlightClassName={classes.highlight}
                                searchWords={[filterString]}
                                autoEscape={true}
                                textToHighlight={String(key)}
                            />
                        }
                        slots={{
                            groupTransition: TransitionComponent,
                        }}
                    >
                        {depthTraversal(value, itemId, match.shown && !match.fromNesting)}
                    </StyledTreeGroup>
                )
            } else {
                tree.push(
                    <StyledTreeItem
                        itemId={itemId}
                        key={itemId}
                        label={
                            <MetadataTreeLabel
                                valueKey={key}
                                value={value}
                                filterString={filterString}
                            />
                        }
                        slots={{
                            groupTransition: TransitionComponent,
                        }}
                    />
                )
            }
        }
        return tree
    }

    return { tree: depthTraversal(data), branchIds }
}

const useStyles = makeStyles((theme) => ({
    missingMetadata: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        flexShrink: 0,
        boxSizing: 'border-box',
        padding: '8px 12px',
        background: 'rgba(240, 173, 78, 0.16)',
        borderBottom: '1px solid rgba(240, 173, 78, 0.5)',
        color: theme.palette.text.primary,
        fontSize: '13px',
        lineHeight: 1.4,
    },
    missingMetadataIcon: {
        color: theme.palette.swatches.orange.orange500,
        flexShrink: 0,
    },
    panel: {
        display: 'flex',
        flexFlow: 'column',
        height: '100%',
        boxSizing: 'border-box',
        borderRight: `1px solid ${theme.palette.swatches.grey.grey150}`,
        width: 'var(--record-panel-width, 770px)',
        background: theme.palette.swatches.grey.grey100,
        [theme.breakpoints.down('lg')]: {
            display: 'contents',
        },
    },
    top: {
        flexShrink: 0,
        height: '36px',
        display: 'flex',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        borderBottom: `1px solid ${theme.palette.swatches.grey.grey200}`,
        background: theme.palette.swatches.grey.grey0,
    },
    bottom: {
        flex: 1,
        minHeight: 0,
        overflowX: 'hidden',
        overflowY: 'auto',
        padding: '4px 8px',
        boxSizing: 'border-box',
    },
    search: {
        flex: 1,
    },
    input: {
        'width': '100%',
        'height': '100%',
        'padding': `0 0 0 ${theme.spacing(2)}`,
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey200}`,
        '&:before': {
            borderBottom: '1px solid rgba(255,255,255,0.2)',
        },
    },
    searchCancelButton: {
        width: `${theme.headHeights[3]}px`,
        height: `${theme.headHeights[3]}px`,
        color: theme.palette.swatches.grey.grey800,
        transition: 'opacity 0.2s ease-out',
    },
    highlight: {
        fontWeight: 'bold',
    },
}))

const RecordMetadata = (props) => {
    const { recordData } = props

    const c = useStyles()
    const theme = useTheme()
    const isMobile = useMediaQuery(theme.breakpoints.down('md'))
    const dispatch = useDispatch()

    const [filterString, setFilterString] = useState('')

    const metadata = useMemo(() => getRecordMetadata(recordData), [recordData])
    const recordKey = recordData.uri || 'record-metadata'
    const allBranchIds = useMemo(() => getMatchingBranchIds(metadata), [metadata])
    const [expandedState, setExpandedState] = useState(() => ({
        uri: recordKey,
        items: allBranchIds,
    }))
    const expandedItems = expandedState.uri === recordKey ? expandedState.items : allBranchIds

    const handleExpandedItemsChange = (_, itemIds) => {
        setExpandedState({ uri: recordKey, items: itemIds })
    }

    const handleFilterChange = (nextFilter) => {
        setFilterString(nextFilter)
        if (nextFilter.length > 0) {
            const matchedBranches = getMatchingBranchIds(metadata, nextFilter)
            setExpandedState((prev) => {
                const current = prev.uri === recordKey ? prev.items : allBranchIds
                return {
                    uri: recordKey,
                    items: Array.from(new Set([...current, ...matchedBranches])),
                }
            })
        }
    }

    const handleCopyJson = () => {
        copyToClipboard(JSON.stringify(metadata, null, 2))
        dispatch(setSnackBarText('Copied Record Metadata JSON to Clipboard!', 'success'))
    }

    if (Object.keys(metadata).length === 0) {
        return (
            <div className={c.panel}>
                <PanelHeader recordData={recordData} />
                <Box className={c.missingMetadata}>
                    <WarningAmberIcon className={c.missingMetadataIcon} fontSize="small" />
                    <div>This product carries no record metadata.</div>
                </Box>
            </div>
        )
    }

    const metadataTree = makeTree(metadata, filterString, c)

    return (
        <div className={c.panel}>
            <PanelHeader
                recordData={recordData}
                extraActions={
                    !isMobile ? (
                        <LabelActions
                            recordData={recordData}
                            copyData={metadata}
                            copyMessage="Copied Record Metadata JSON to Clipboard!"
                            copyTooltip="Copy the record metadata as JSON"
                        />
                    ) : null
                }
            />
            <div className={c.top}>
                <div className={c.search}>
                    <Input
                        className={c.input}
                        value={filterString}
                        placeholder="Search in Record Metadata"
                        startAdornment={
                            <InputAdornment position="start">
                                <SearchIcon />
                            </InputAdornment>
                        }
                        endAdornment={
                            <InputAdornment position="end">
                                <IconButton
                                    className={c.searchCancelButton}
                                    aria-label="clear search"
                                    size="small"
                                    style={{
                                        opacity: filterString.length > 0 ? '1' : '0',
                                    }}
                                    onClick={() => handleFilterChange('')}
                                >
                                    <CloseIcon />
                                </IconButton>
                            </InputAdornment>
                        }
                        onChange={(e) => handleFilterChange(e.target.value)}
                    />
                </div>

                {isMobile && (
                    <div>
                        <MenuButton
                            options={['Copy Record Metadata JSON']}
                            buttonComponent={<MoreVertIcon fontSize="inherit" />}
                            onChange={(option) => {
                                if (option === 'Copy Record Metadata JSON') {
                                    handleCopyJson()
                                }
                            }}
                        />
                    </div>
                )}
            </div>
            <div className={c.bottom}>
                <SimpleTreeView
                    key={recordKey}
                    expandedItems={expandedItems}
                    onExpandedItemsChange={handleExpandedItemsChange}
                >
                    {metadataTree.tree}
                </SimpleTreeView>
            </div>
        </div>
    )
}

RecordMetadata.propTypes = {
    recordData: PropTypes.object.isRequired,
}

export default RecordMetadata
