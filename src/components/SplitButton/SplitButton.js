import React, { useState, useEffect, useId, useRef } from 'react'

import PropTypes from 'prop-types'
import clsx from 'clsx'
import Button from '@mui/material/Button'
import ButtonGroup from '@mui/material/ButtonGroup'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ClickAwayListener from '@mui/material/ClickAwayListener'
import Grow from '@mui/material/Grow'
import Paper from '@mui/material/Paper'
import Popper from '@mui/material/Popper'
import MenuItem from '@mui/material/MenuItem'
import MenuList from '@mui/material/MenuList'
import Checkbox from '@mui/material/Checkbox'

import { makeStyles } from '@mui/styles'

const useStyles = makeStyles((theme) => ({
    SplitButton: {
        'borderRadius': '2px',
        '& > .MuiButton-root': {
            background: theme.palette.swatches.grey.grey0,
        },
        '& .MuiButtonGroup-groupedOutlinedHorizontal:not(:last-child)': {
            borderRight: '2px solid rgba(23, 23, 27, 0.5) !important',
        },
    },
    contained: {
        'border': 'none',
        'borderRadius': '2px',
        '& > .MuiButton-root': {
            background: theme.palette.accent.main,
            border: 'none',
        },
        '& > .MuiButton-root.Mui-disabled': {
            background: theme.palette.action.disabledBackground,
        },
    },
    arrow: {
        padding: '4px 0px',
        minWidth: '33px',
        borderLeft: `1px solid rgba(255,255,255,0.4) !important`,
    },
    popper: {
        zIndex: 3000,
        marginTop: '5px',
    },
    menu: {
        background: theme.palette.swatches.grey.grey800,
        color: theme.palette.text.secondary,
        borderRadius: '3px',
    },
    menuli: {
        'display': 'flex',
        'justifyContent': 'space-between',
        'borderLeft': '4px solid rgba(0,0,0,0)',
        'transition': 'background 0.2s ease-out',
        '&:hover': {
            background: theme.palette.swatches.grey.grey700,
        },
    },
    menuliLeft: {
        display: 'flex',
    },
    menuliSubname: {
        opacity: 0.7,
        marginLeft: '24px',
    },
    menuliActive: {
        borderLeft: `4px solid ${theme.palette.swatches.blue.blue500}`,
        background: `${theme.palette.swatches.grey.grey700} !important`,
    },
    delimitedPath: {
        opacity: 0.7,
        lineHeight: '27px',
    },
    menuName: {
        lineHeight: '27px',
    },
    menuNameBold: {
        fontWeight: 'bold',
    },
    checkbox: {
        marginRight: '4px',
        pointerEvents: 'none',
    },
    groupLabel: {
        padding: '6px 16px 2px 16px',
        color: theme.palette.text.secondary,
        opacity: 0.6,
        fontSize: '10px',
        letterSpacing: '0.08em',
        lineHeight: '14px',
        textTransform: 'uppercase',
        listStyle: 'none',
        pointerEvents: 'none',
    },
    groupDivider: {
        margin: '6px 0px 0px',
        borderTop: `1px solid ${theme.palette.swatches.grey.grey600}`,
        listStyle: 'none',
    },
}))

// items is [{ name: 'My Items', label: 'Optional display name',
//            groupLabel: 'Optional header rendered above this item' }, { ... }]
// The groupAriaLabel and optionsAriaLabel props name the button pair and its menu for assistive tech

const GroupLabel = ({ className, children }) => (
    <li role="presentation" className={className}>
        {children}
    </li>
)
GroupLabel.propTypes = {
    className: PropTypes.string,
    children: PropTypes.node,
}
// MenuList would otherwise pick this as the item to focus on open
GroupLabel.muiSkipListHighlight = true

export default function SplitButton(props) {
    const {
        ariaLabel,
        className,
        disabled,
        forceName,
        groupAriaLabel = 'split button',
        optionsAriaLabel = 'button options',
        items,
        type,
        onClick,
        onChange,
        startIcon,
        forceIndex,
        startingIndex,
        truncateDelimiter,
        variant,
    } = props

    const c = useStyles()

    const [open, setOpen] = useState(false)
    const anchorRef = useRef(null)
    const menuId = useId()
    const [selectedIndex, setSelectedIndex] = useState(startingIndex || 0)
    const [checkedIndices, setCheckedIndices] = useState([])
    // Checklist selection is positional, so reset it whenever the set of items changes
    const itemsIdentity = items
        .map((item) => `${item.key ?? item.name}:${item.checked ? 1 : 0}`)
        .join('|')

    useEffect(() => {
        if (type === 'checklist') {
            const nextCheckedIndices = []
            items.forEach((item, idx) => {
                if (item.checked) nextCheckedIndices.push(idx)
            })
            setCheckedIndices(nextCheckedIndices)
        }
    }, [itemsIdentity])

    const handleClick = () => {
        if (typeof onClick === 'function') {
            if (type === 'checklist') {
                const checkedItems = []
                checkedIndices.forEach((index) => {
                    checkedItems.push(items[index])
                })
                onClick(checkedItems)
            } else onClick(items[selectedIndex], selectedIndex)
        }
    }

    const closeAndRestoreFocus = () => {
        setOpen(false)
        anchorRef.current?.focus()
    }

    const handleMenuKeyDown = (event) => {
        if (event.key === 'Escape' || event.key === 'Tab') {
            event.preventDefault()
            closeAndRestoreFocus()
        }
    }

    const handleMenuItemClick = (event, index) => {
        if (type === 'checklist') {
            let nextCheckedIndices = JSON.parse(JSON.stringify(checkedIndices))
            const indexOfIndex = nextCheckedIndices.indexOf(index)
            if (indexOfIndex === -1) nextCheckedIndices.push(index)
            else nextCheckedIndices.splice(indexOfIndex, 1)
            setCheckedIndices(nextCheckedIndices)
        } else {
            closeAndRestoreFocus()
            setSelectedIndex(index)
            if (typeof onChange === 'function') onChange(items[index], index)
        }
    }

    const handleToggle = () => {
        setOpen((prevOpen) => !prevOpen)
    }

    const handleClose = (event) => {
        if (anchorRef.current && anchorRef.current.contains(event.target)) {
            return
        }

        setOpen(false)
    }

    const activeIndex = forceIndex != null ? forceIndex : selectedIndex
    const activeItem = items[activeIndex]
    let name = activeItem.label || activeItem.name
    if (truncateDelimiter && activeItem.label == null) {
        name = name.split(truncateDelimiter)
        name = name[name.length - 1]
    }

    if (forceName) name = forceName

    return (
        <>
            <ButtonGroup
                className={clsx(c.SplitButton, className, {
                    [c.contained]: variant != 'outlined',
                })}
                variant={variant || 'contained'}
                color="secondary"
                size="small"
                disabled={disabled}
                aria-label={groupAriaLabel}
            >
                <Button aria-label={ariaLabel} startIcon={startIcon} onClick={handleClick}>
                    {name}
                </Button>
                <Button
                    className={c.arrow}
                    color="secondary"
                    size="small"
                    aria-controls={open ? menuId : undefined}
                    aria-expanded={open}
                    aria-label={optionsAriaLabel}
                    aria-haspopup="menu"
                    onClick={handleToggle}
                    ref={anchorRef}
                >
                    <ArrowDropDownIcon />
                </Button>
            </ButtonGroup>
            <Popper
                className={c.popper}
                open={open}
                anchorEl={anchorRef.current}
                placement="bottom-end"
                transition
                disablePortal
            >
                {({ TransitionProps, placement }) => (
                    <Grow
                        {...TransitionProps}
                        style={{
                            transformOrigin:
                                placement === 'bottom' ? 'center top' : 'center bottom',
                        }}
                    >
                        <Paper>
                            <ClickAwayListener onClickAway={handleClose}>
                                <MenuList
                                    id={menuId}
                                    className={c.menu}
                                    aria-label={optionsAriaLabel}
                                    autoFocusItem={open}
                                    onKeyDown={handleMenuKeyDown}
                                >
                                    {items.flatMap((item, index) => {
                                        let delimitedName
                                        let delimitedPath
                                        if (truncateDelimiter && item.label == null) {
                                            let lastIndex = item.name.lastIndexOf('.')
                                            if (lastIndex != -1) {
                                                delimitedName = item.name.substr(lastIndex + 1)
                                                delimitedPath = item.name.substr(0, lastIndex + 1)
                                            }
                                        }
                                        const isActive =
                                            index === activeIndex && type !== 'checklist'
                                        const isChecked = checkedIndices.includes(index)
                                        // An array, not fragments: MenuList can only manage direct children
                                        return [
                                            item.groupLabel != null && index > 0 && (
                                                <li
                                                    key={`divider-${index}`}
                                                    className={c.groupDivider}
                                                    role="separator"
                                                />
                                            ),
                                            item.groupLabel != null && (
                                                <GroupLabel
                                                    key={`label-${index}`}
                                                    className={c.groupLabel}
                                                >
                                                    {item.groupLabel}
                                                </GroupLabel>
                                            ),
                                            <MenuItem
                                                key={index}
                                                role={
                                                    type === 'checklist'
                                                        ? 'menuitemcheckbox'
                                                        : 'menuitemradio'
                                                }
                                                aria-checked={
                                                    type === 'checklist' ? isChecked : isActive
                                                }
                                                className={clsx(c.menuli, {
                                                    [c.menuliActive]: isActive,
                                                })}
                                                selected={isActive}
                                                onClick={(event) =>
                                                    handleMenuItemClick(event, index)
                                                }
                                            >
                                                <div className={c.menuliLeft}>
                                                    {type === 'checklist' && (
                                                        <Checkbox
                                                            className={c.checkbox}
                                                            color="default"
                                                            checked={isChecked}
                                                            size="medium"
                                                            // Display only: the menu item is the control
                                                            inputProps={{ disabled: true }}
                                                            aria-hidden
                                                        />
                                                    )}
                                                    {delimitedPath && delimitedName ? (
                                                        <>
                                                            <div className={c.delimitedPath}>
                                                                {delimitedPath}
                                                            </div>
                                                            <div className={c.menuName}>
                                                                {delimitedName}
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <div
                                                            className={clsx(c.menuName, {
                                                                [c.menuNameBold]:
                                                                    type !== 'checklist' || isChecked,
                                                            })}
                                                        >
                                                            {item.label || item.name}
                                                        </div>
                                                    )}
                                                </div>
                                                {item.subname != null && (
                                                    <div className={c.menuliSubname}>
                                                        {item.subname}
                                                    </div>
                                                )}
                                            </MenuItem>,
                                        ].filter(Boolean)
                                    })}
                                </MenuList>
                            </ClickAwayListener>
                        </Paper>
                    </Grow>
                )}
            </Popper>
        </>
    )
}
