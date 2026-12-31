import React, { useState, useRef } from 'react'
import { useSelector } from 'react-redux'
import PropTypes from 'prop-types'
import clsx from 'clsx'

import { makeStyles, withStyles } from '@mui/styles'
import { styled } from '@mui/material/styles'
import { SimpleTreeView } from '@mui/x-tree-view/SimpleTreeView'
import { TreeItem, treeItemClasses } from '@mui/x-tree-view/TreeItem'
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Input from '@mui/material/Input'
import InputAdornment from '@mui/material/InputAdornment'
import { useSpring, animated } from '@react-spring/web'

import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import FilterListIcon from '@mui/icons-material/FilterList'
import CloseSharpIcon from '@mui/icons-material/CloseSharp'

import Highlighter from 'react-highlight-words'

import FilterHelp from '../../../../../../components/FilterHelp/FilterHelp'
import { buildFilterTreeData } from './filterTreeData'
import { Box, Checkbox as SectionCheckbox, FormControlLabel, Typography } from '@mui/material'
import fields from '../../../../../../config/fields.json'
import { getInitialActiveFilters } from '../../../../../../facets/FacetBuilder'
import { usePresetFilterKeys } from '../../../../Panels/FiltersPanel/PresetControls'
import { focusRing } from '../../../../../../themes/light'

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
    /**
     * Show the component; triggers the enter or exit states
     */
    in: PropTypes.bool,
}

const StyledTreeGroup = styled(TreeItem)(({ theme }) => ({
    minHeight: theme.headHeights[3],
    textTransform: 'uppercase',
    paddingLeft: '6px',
    [`&:focus-visible > .${treeItemClasses.content}`]: focusRing,
    [`& .${treeItemClasses.content}`]: {
        height: theme.headHeights[3],
        flex: 1,
        justifyContent: 'left',
        alignItems: 'center',
        [`&.${treeItemClasses.selected}:hover`]: {
            backgroundColor: 'rgba(0, 0, 0, 0.04)',
        },
    },
}))

const StyledTreeItem = styled(TreeItem)(({ theme }) => ({
    height: theme.headHeights[3],
    marginLeft: '-20px',
    textTransform: 'uppercase',
    [`&:focus-visible > .${treeItemClasses.content}`]: focusRing,
    [`& > div > .${treeItemClasses.label}`]: {
        padding: '0px',
    },
}))

// TODO: Investigation consolidation of StyledTreeItem with FilterTreeLabel
// The two noted component appear to be redundant, investigate how they can
// merged to reduce code complexity
const FilterTreeLabel = withStyles((theme) => ({
    FilterTreeLabel: {
        display: 'flex',
        height: theme.headHeights[3],
    },
    checkbox: {
        borderRadius: 0,
    },
    infoIcon: {
        fontSize: '18px',
        padding: '12px 7px',
        color: theme.palette.accent.main,
    },
    label: {
        flex: 1,
        lineHeight: `${theme.headHeights[3]}px`,
        paddingLeft: '3px',
        fontSize: '14px',
        textTransform: 'none',
    },
    labelBefore: {
        opacity: 0.9,
    },
    labelAfter: {
        fontWeight: 'bold',
    },
}))((props) => {
    const { classes, id, label, active, onCheck, onInfoClick, filterString } = props

    // Let's split on the last ':' to highlight the relevant portion
    let labelBefore = null
    let labelAfter = label
    const lastIndex = label.lastIndexOf(':')
    if (lastIndex != -1) {
        labelBefore = label.slice(0, lastIndex) + ':'
        labelAfter = label.slice(lastIndex + 1)
    }

    return (
        <div className={classes.FilterTreeLabel}>
            <Checkbox
                className={classes.checkbox}
                color="default"
                checked={active}
                size="medium"
                title="Add"
                aria-label="add"
                tabIndex={-1}
                onClick={onCheck}
            />
            <IconButton
                className={classes.infoIcon}
                title="Info"
                aria-label="info"
                size="medium"
                onClick={onInfoClick}
            >
                <InfoOutlinedIcon fontSize="inherit" />
            </IconButton>
            <span className={classes.label} onClick={onCheck}>
                {labelBefore != null && (
                    <span className={classes.labelBefore}>
                        <Highlighter
                            searchWords={[filterString]}
                            autoEscape={true}
                            textToHighlight={String(labelBefore)}
                        />
                    </span>
                )}
                <span className={classes.labelAfter}>
                    <Highlighter
                        searchWords={[filterString]}
                        autoEscape={true}
                        textToHighlight={String(labelAfter)}
                    />
                </span>
            </span>
        </div>
    )
})

// Makes the addFilter tree and does so with respect to the filterString (which subsets the tree)
const makeTree = (
    mapping,
    activeFilterIds,
    filterString,
    addStagedFilter,
    removeStagedFilter,
    setSelected,
    excluded
) => {
    const { nodes, expandedIds } = buildFilterTreeData(mapping, filterString, excluded)

    const renderNodes = (items) =>
        items.map((item) => {
            if (item.type === 'item') {
                const isActive = activeFilterIds.includes(item.filterKey)
                const toggle = () => {
                    if (!isActive) {
                        addStagedFilter(item.filterKey, item.node)
                    } else {
                        removeStagedFilter(item.filterKey)
                    }
                }
                return (
                    <StyledTreeItem
                        itemId={item.itemId}
                        key={item.itemId}
                        aria-label={item.label}
                        aria-checked={isActive}
                        aria-selected={undefined}
                        onKeyDown={(e) => {
                            if (e.key !== ' ' && e.key !== 'Enter') {
                                return
                            }
                            // Keep the tree from selecting the item and swallowing the key
                            e.defaultMuiPrevented = true
                            if (e.target === e.currentTarget) {
                                e.preventDefault()
                                toggle()
                            }
                        }}
                        style={{
                            display: item.shown ? 'inherit' : 'none',
                        }}
                        label={
                            <FilterTreeLabel
                                id={item.key}
                                label={item.label}
                                active={isActive}
                                filterString={filterString}
                                onCheck={toggle}
                                onInfoClick={() => {
                                    setSelected({
                                        filter: item.node,
                                        filterKey: item.filterKey,
                                    })
                                }}
                            />
                        }
                        slots={{
                            groupTransition: TransitionComponent,
                        }}
                    />
                )
            }

            return (
                <StyledTreeGroup
                    itemId={item.itemId}
                    key={item.itemId}
                    label={
                        <Highlighter
                            searchWords={[filterString]}
                            autoEscape={true}
                            textToHighlight={item.label}
                        />
                    }
                    slots={{
                        groupTransition: TransitionComponent,
                    }}
                    style={{ display: item.shown ? 'inherit' : 'none' }}
                >
                    {renderNodes(item.children)}
                </StyledTreeGroup>
            )
        })

    return { tree: renderNodes(nodes), expandedIds }
}

const useStyles = makeStyles((theme) => ({
    FilterTree: {
        display: 'flex',
        height: '100%',
    },
    left: {
        flexGrow: 1,
        overflow: 'hidden',
        width: '800px',
        display: 'flex',
        flexFlow: 'column',
    },
    tree: {
        flex: 1,
        overflowX: 'hidden',
        padding: `0 ${theme.spacing(2)} 0 ${theme.spacing(2)}`,
    },
    helpOpenLeft: {
        transition: 'width 0.2s ease-out',
    },
    right: {
        width: '0px',
        opacity: 0,
        pointerEvents: 'none',
        overflowX: 'hidden',
        padding: '0px',
        transition: 'width 0.2s ease-out, opacity 0.2s ease-out, padding 0.2s ease-out',
    },
    helpOpenRight: {
        width: '500px',
        minHeight: '100%',
        opacity: 1,
        pointerEvents: 'inherit',
        position: 'relative',
        borderLeft: `1px solid ${theme.palette.swatches.grey.grey200}`,
    },
    filter: {
        display: 'flex',
    },
    input: {
        'width': '100%',
        'margin': `${theme.spacing(1)} 0 ${theme.spacing(2)} 0`,
        'padding': `0 ${theme.spacing(2)} 0 ${theme.spacing(2)}`,
        'borderBottom': `1px solid ${theme.palette.swatches.grey.grey200}`,
        '&:before': {
            borderBottom: `1px solid rgba(255,255,255,0.2)`,
        },
        '& > input': {
            padding: '5px 0 6px',
        },
    },
    clearInput: {
        'color': theme.palette.text.primary,
        'fontSize': '11px',
        'lineHeight': '11px',
        'padding': '4px 7px',
        'margin': '7px',
        'height': '21px',
        'position': 'absolute',
        'right': 0,
        'transition': 'opacity 0.2s ease-in-out',
        '& .MuiButton-endIcon': {
            marginTop: '-2px',
            marginLeft: '3px',
        },
    },
    clearInputHidden: {
        opacity: 0,
        pointerEvents: 'none',
    },
}))

let filterStringTimeout

const FilterTree = (props) => {
    const { activeFilterIds, addStagedFilter, removeStagedFilter } = props
    const c = useStyles()

    const filterRef = useRef()
    const [filterString, setFilterString] = useState('')
    const [expandeds, setExpandeds] = useState([])
    const [searchExpandeds, setSearchExpandeds] = useState(null)

    const updateFilterString = (nextFilter) => {
        setFilterString(nextFilter)
        setSearchExpandeds(null)
    }

    const atlasMapping = useSelector((state) => {
        return state.getIn(['mappings', 'atlas'])
    })
    const { preset, keys } = usePresetFilterKeys()
    const recommended = preset?.recommended.filter((key) => !keys.includes(key)) || []
    const featured = preset ? getInitialActiveFilters(atlasMapping, [...keys, ...recommended]) : {}
    const excluded = new Set([...Object.keys(featured), ...Object.keys(preset?.query || {})])
    const renderSection = (title, ids) => {
        const rows = ids.filter((key) => featured[key] &&
            `${fields[key]?.label || featured[key].display_name} ${key}`.toLowerCase().includes(filterString.toLowerCase()))
        if (rows.length === 0) {
            return null
        }
        return (
            <Box sx={{ px: 1.5, py: 0.75 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{title}</Typography>
                {rows.map((key) => (
                    <FormControlLabel key={key} sx={{ display: 'flex', mx: 0 }}
                        control={<SectionCheckbox size="small" checked={activeFilterIds.includes(key)}
                            sx={{ p: 0.5, mr: 0.75, color: '#656666', '&.Mui-checked': { color: '#1c67e3' } }}
                            onChange={(event) => event.target.checked
                                ? addStagedFilter(key, featured[key]) : removeStagedFilter(key)} />}
                        label={fields[key]?.label || featured[key].display_name.replaceAll('_', ' ')} />
                ))}
            </Box>
        )
    }

    const [selected, setSelected] = useState({
        filter: null,
        filterKey: null,
    })

    const isHelpOpen = selected && selected.filter && selected.filterKey

    const { tree, expandedIds } = makeTree(
        atlasMapping,
        activeFilterIds,
        filterString,
        addStagedFilter,
        removeStagedFilter,
        setSelected,
        excluded
    )

    return (
        <div className={c.FilterTree}>
            <div
                className={clsx(c.left, {
                    [c.helpOpenLeft]: isHelpOpen,
                })}
            >
                <div className={c.filter}>
                    <Input
                        className={c.input}
                        ref={filterRef}
                        placeholder={'Find Filter'}
                        startAdornment={
                            <InputAdornment position="start">
                                <FilterListIcon />
                            </InputAdornment>
                        }
                        onInput={(e) => {
                            const val = e.target.value
                            clearTimeout(filterStringTimeout)
                            filterStringTimeout = setTimeout(() => {
                                updateFilterString(val)
                            }, 400)
                        }}
                    />
                    <Button
                        className={clsx(c.clearInput, {
                            [c.clearInputHidden]: filterString === '',
                        })}
                        aria-label="clear filter"
                        size="small"
                        onClick={() => {
                            clearTimeout(filterStringTimeout)
                            if (filterRef?.current) {
                                filterRef.current.querySelector('input').value = ''
                                updateFilterString('')
                            }
                        }}
                        endIcon={<CloseSharpIcon />}
                    >
                        Clear
                    </Button>
                </div>
                {preset && <>
                    {renderSection('In this preset', keys)}
                    {renderSection(`Recommended for the ${preset.label} preset`, recommended)}
                    <Typography variant="subtitle2" sx={{ px: 1.5, py: 0.75, fontWeight: 700 }}>Other filters</Typography>
                </>}
                <SimpleTreeView
                    className={c.tree}
                    expandedItems={filterString ? (searchExpandeds ?? expandedIds) : expandeds}
                    onExpandedItemsChange={(_, itemIds) => {
                        if (filterString) {
                            setSearchExpandeds(itemIds)
                        } else {
                            setExpandeds(itemIds)
                        }
                    }}
                >
                    {tree}
                </SimpleTreeView>
            </div>
            <div
                className={clsx(c.right, {
                    [c.helpOpenRight]: isHelpOpen,
                })}
            >
                {isHelpOpen ? (
                    <FilterHelp
                        className={c.filterHelp}
                        filter={selected.filter}
                        filterKey={selected.filterKey}
                        onClose={() => {
                            setSelected({
                                filter: null,
                                filterKey: null,
                            })
                        }}
                    />
                ) : null}
            </div>
        </div>
    )
}

FilterTree.propTypes = {
    activeFilterIds: PropTypes.arrayOf(PropTypes.string).isRequired,
    addStagedFilter: PropTypes.func.isRequired,
    removeStagedFilter: PropTypes.func.isRequired,
}

export default FilterTree
