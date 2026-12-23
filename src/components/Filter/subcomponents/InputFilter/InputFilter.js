import React, { useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { makeStyles } from '@mui/styles'
import PropTypes from 'prop-types'

import Input from '@mui/material/Input'
import Button from '@mui/material/Button'
import ToggleButton from '@mui/material/ToggleButton'
import Tooltip from '@mui/material/Tooltip'

import { setFieldState } from '../../../../core/redux/actions/actions.js'

const useStyles = makeStyles((theme) => ({
    InputFilter: {
        display: 'flex',
        flexFlow: 'column',
        padding: `0px ${theme.spacing(2)}`,
    },
    inputRow: {
        display: 'flex',
        alignItems: 'center',
        gap: theme.spacing(0.75),
    },
    input: {
        flex: 1,
    },
    regexToggle: {
        'minWidth': '30px',
        'height': '26px',
        'padding': '0 6px',
        'fontFamily': 'monospace',
        'fontSize': '12px',
        'fontWeight': 700,
        'lineHeight': 1,
        'textTransform': 'none',
        'color': theme.palette.swatches.grey.grey600,
        'backgroundColor': theme.palette.swatches.grey.grey50,
        'borderColor': theme.palette.swatches.grey.grey300,
        '&:hover': {
            color: theme.palette.swatches.grey.grey800,
            backgroundColor: theme.palette.swatches.grey.grey150,
        },
        '&.Mui-selected': {
            'color': theme.palette.common.white,
            'backgroundColor': theme.palette.accent.main,
            'borderColor': theme.palette.accent.main,
            '&:hover': {
                backgroundColor: theme.palette.accent.secondary,
                borderColor: theme.palette.accent.secondary,
            },
        },
    },
    bottom: {
        marginTop: theme.spacing(2),
    },
    clear: {
        'background': theme.palette.swatches.grey.grey500,
        '&:hover': {
            background: theme.palette.swatches.red.red500,
        },
    },
    submit: {
        width: '80px',
        float: 'right',
    },
}))

const InputFilter = (props) => {
    const { filterKey, facetId, type } = props
    const c = useStyles()

    const dispatch = useDispatch()
    let facet = useSelector((state) => {
        return state.getIn(['activeFilters', filterKey, 'facets', facetId])
    })
    facet = facet ? facet.toJS() : {}

    const supportsRegex = facet.type === 'query_string'

    const stateInput = facet.state?.input || null
    const stateRegex = Boolean(facet.state?.regex)
    const [filterInput, setFilterInput] = useState(stateInput)
    const [isRegex, setIsRegex] = useState(stateRegex)
    const [prevState, setPrevState] = useState({ input: stateInput, regex: stateRegex })

    if (prevState.input !== stateInput || prevState.regex !== stateRegex) {
        setPrevState({ input: stateInput, regex: stateRegex })
        setFilterInput(stateInput)
        setIsRegex(stateRegex)
    }

    const facetName = facet.field_name || filterKey
    const placeholder =
        supportsRegex && isRegex ? 'Search filenames (regex)' : facetName

    const handleClear = () => {
        const current = facet.state?.input
        if (current !== false && current != null) {
            dispatch(
                setFieldState(filterKey, facetId, {
                    input: false,
                })
            )
        }
        setFilterInput(null)
    }

    const handleSubmit = () => {
        const current = facet.state?.input
        const currentRegex = Boolean(facet.state?.regex)
        if (current !== filterInput || (supportsRegex && currentRegex !== isRegex)) {
            dispatch(
                setFieldState(filterKey, facetId, {
                    input: filterInput,
                    ...(supportsRegex ? { regex: isRegex } : {}),
                })
            )
        }
    }

    const handleToggleRegex = () => {
        const nextRegex = !isRegex
        setIsRegex(nextRegex)
        const hasActiveInput =
            typeof facet.state?.input === 'string' && facet.state.input.length > 0
        if (hasActiveInput && filterInput) {
            dispatch(
                setFieldState(filterKey, facetId, {
                    input: filterInput,
                    regex: nextRegex,
                })
            )
        }
    }

    return (
        <div className={c.InputFilter}>
            <div className={c.inputRow}>
                <Input
                    className={c.input}
                    placeholder={placeholder}
                    value={filterInput || ''}
                    type={type}
                    onInput={(e) => {
                        setFilterInput(e.target.value == '' ? null : e.target.value)
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            handleSubmit()
                        }
                    }}
                />
                {supportsRegex && (
                    <Tooltip
                        title={
                            isRegex
                                ? 'Regex mode (OpenSearch regexp). Click for wildcards (* and ?).'
                                : 'Use regular expression (OpenSearch regexp)'
                        }
                        arrow
                    >
                        <ToggleButton
                            className={c.regexToggle}
                            value="regex"
                            size="small"
                            selected={isRegex}
                            onChange={handleToggleRegex}
                            aria-label="Use regular expression"
                        >
                            .*
                        </ToggleButton>
                    </Tooltip>
                )}
            </div>
            <div className={c.bottom}>
                <Button
                    className={c.clear}
                    size="small"
                    variant="contained"
                    onClick={handleClear}
                    disabled={!filterInput}
                >
                    Clear
                </Button>
                <Button
                    className={c.submit}
                    size="small"
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={!filterInput}
                >
                    Search
                </Button>
            </div>
        </div>
    )
}

InputFilter.propTypes = {
    filterKey: PropTypes.string.isRequired,
    facetId: PropTypes.number.isRequired,
    type: PropTypes.string,
}

export default InputFilter
