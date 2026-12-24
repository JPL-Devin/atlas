import React, { Fragment, useEffect, useId, useState } from 'react'
import PropTypes from 'prop-types'
import axios from 'axios'
import Autocomplete from '@mui/material/Autocomplete'
import CircularProgress from '@mui/material/CircularProgress'
import FormHelperText from '@mui/material/FormHelperText'
import TextField from '@mui/material/TextField'

import { domain, endpoints, ES_PATHS } from '../../core/constants'
import { ATLAS_URI_PREFIX, validateRegexSegment } from '../../core/regexSearch'
import { getHeader } from '../../core/utils'

const labels = ['Standard', 'Mission', 'Spacecraft', 'Bundle / volume']
const { archive } = ES_PATHS
const fields = [archive.pds_standard, archive.mission, archive.spacecraft].map(path => path.join('.'))
const bundle = archive.bundle_id.join('.')
const volume = archive.volume_id.join('.')
const any = { mode: 'any' }
const custom = { mode: 'custom', value: '' }
const omit = { mode: 'omit' }
const exact = value => ({ mode: 'exact', value })

function labelFor({ mode, value }) {
    if (mode === 'any') {return 'Any (.*)'}
    if (mode === 'custom') {return 'Custom regex…'}
    if (mode === 'omit') {return 'Skip bundle / volume'}
    return value
}

function renderSegmentOption({ key, className, ...props }, option) {
    return <li key={key} {...props} className={className +
        (option.mode === 'exact' ? '' : ' regex-segment-option regex-segment-option-' + option.mode)}>
        {option.mode === 'any' ? <>Any <code>(.*)</code></> : labelFor(option)}
    </li>
}

function facetQuery(segments, index, filter) {
    const parents = segments.slice(0, index).flatMap((segment, i) => {
        if (segment.mode === 'exact') {return [{ term: { [fields[i]]: segment.value } }]}
        if (segment.mode === 'custom' && !validateRegexSegment(segment)) {
            return [{ regexp: { [fields[i]]: { value: segment.value, case_insensitive: true } } }]
        }
        return []
    })
    const standard = segments[0].mode === 'exact' && segments[0].value
    const targets = index < fields.length ? [fields[index]]
        : standard === 'pds3' ? [volume] : standard === 'pds4' ? [bundle] : [bundle, volume]
    const include = filter && '.*' + Array.from(filter, char => /[a-z]/i.test(char)
        ? '[' + char.toLowerCase() + char.toUpperCase() + ']'
        : char.replace(/[\\.?+*|{}[\]()"#@&<>~]/g, '\\$&')).join('') + '.*'
    return {
        size: 0,
        track_total_hits: false,
        ...(parents.length && { query: { bool: { filter: parents } } }),
        aggs: Object.fromEntries(targets.map((field, i) => [
            'values_' + i, { terms: { field, size: 30, ...(include && { include }) } },
        ])),
    }
}

export default function RegexSegmentFields({ segments, onChange, cache }) {
    const id = useId()
    const [menu, setMenu] = useState(null)
    const [response, setResponse] = useState(null)
    const index = menu?.index
    const query = menu && JSON.stringify(facetQuery(segments, index, menu.filter?.trim()))
    const cached = query ? cache.get(query) : undefined
    const result = cached ?? (response?.query === query ? response : null)
    const loading = Boolean(query && !result)

    useEffect(() => {
        if (!query || cached) {return}
        const controller = new AbortController()
        const timer = setTimeout(async () => {
            try {
                const { status, data } = await axios.post(domain + endpoints.search, JSON.parse(query), {
                    ...getHeader(), signal: controller.signal, timeout: 15000,
                })
                if (status < 200 || status >= 300 || data?.error || data?.timed_out || data?._shards?.failed ||
                    !Object.keys(JSON.parse(query).aggs).every(key => Array.isArray(data?.aggregations?.[key]?.buckets))) {
                    throw new Error('Atlas URI suggestions unavailable')
                }
                if (!controller.signal.aborted) {
                    const values = [...new Set(Object.values(data.aggregations)
                        .flatMap(aggregation => aggregation.buckets.map(bucket => bucket.key))
                        .filter(value => typeof value === 'string'))]
                    const next = { query, values }
                    if (cache.size >= 60) {cache.delete(cache.keys().next().value)}
                    cache.set(query, next)
                    setResponse(next)
                }
            } catch {
                if (!controller.signal.aborted) {setResponse({ query, error: true })}
            }
        }, 250)
        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [query, cached, cache])

    const update = (i, option, resetChildren) => {
        const next = segments.slice()
        next[i] = option
        if (resetChildren) {
            for (let child = i + 1; child < next.length; child++) {
                if (next[child].mode === 'exact') {next[child] = any}
            }
        }
        onChange(next)
    }

    return <div className="regex-segment-fields">
        <span className="regex-prefix" id="regex-prefix">{ATLAS_URI_PREFIX}</span>
        {segments.map((segment, i) => {
            const open = index === i
            const editingRegex = segment.mode === 'custom'
            const mode = segment.mode === 'exact' && !segment.value.trim() ? 'empty' : segment.mode
            const warning = editingRegex && validateRegexSegment(segment)
            const customHelp = editingRegex ? warning ? 'Custom regex: ' + warning : 'Custom regex · Alternatives are grouped.' : null
            const inlineHelp = editingRegex && (!warning || !segment.value.trim())
            const extraHelp = inlineHelp ? null : customHelp ||
                (open && result?.error ? 'Suggestions unavailable. Use Custom regex… to type a value.' : null)
            const helpId = extraHelp ? `${id}-${i}-help` : undefined
            const values = i === 0 ? ['pds3', 'pds4', ...(open ? result?.values ?? [] : [])]
                : open ? result?.values ?? [] : []
            const matches = open ? values.filter(value => value.toLowerCase().includes((menu.filter ?? '').trim().toLowerCase())) : values
            const options = [any, custom, ...(i === 3 ? [omit] : []),
                ...[...new Set(matches)].map(exact)]
            if (segment.mode === 'exact' && !options.some(option => option.value === segment.value)) {
                options.push(segment)
            }
            const dropdown = <Autocomplete size="small" disableClearable selectOnFocus={!editingRegex}
                className={`regex-segment-mode-${mode}`}
                handleHomeEndKeys={!editingRegex}
                value={segment} options={options} open={open} filterOptions={items => items}
                inputValue={editingRegex ? segment.value : (open && menu.filter != null ? menu.filter : labelFor(segment))}
                getOptionLabel={labelFor} isOptionEqualToValue={(a, b) => a.mode === b.mode &&
                    (a.mode !== 'exact' || a.value === b.value)}
                onOpen={(event) => {
                    if (editingRegex && event.type === 'change') {return}
                    setResponse(null)
                    setMenu(current => current?.index === i ? current : { index: i, filter: null })
                }}
                onClose={() => setMenu(current => current?.index === i ? null : current)}
                onInputChange={(_, value, reason) => {
                    if (reason === 'input') {
                        if (editingRegex) {
                            setMenu(current => current?.index === i ? null : current)
                            update(i, { ...segment, value }, true)
                        } else {
                            setResponse(null)
                            setMenu({ index: i, filter: value })
                        }
                    }
                }}
                onChange={(_, option) => {
                    if (!option) {return}
                    const next = option.mode === 'custom' && segment.mode === 'custom' ? segment : option
                    if (next.mode !== segment.mode || next.value !== segment.value) {
                        update(i, next, true)
                    }
                }}
                renderOption={renderSegmentOption}
                renderInput={params => <TextField {...params} label={labels[i]}
                    error={Boolean(warning)}
                    placeholder={editingRegex ? 'Enter a regex' : undefined}
                    helperText={inlineHelp ? <span aria-live="polite">{customHelp}</span> : null}
                    inputProps={{ ...params.inputProps, spellCheck: false, ...(helpId && { 'aria-describedby': helpId }) }}
                    InputProps={{ ...params.InputProps, endAdornment: <>
                        {open && loading && <CircularProgress size={16} aria-label={'Loading ' + labels[i] + ' suggestions'} />}
                        {params.InputProps.endAdornment}
                    </> }} />}
            />
            return <Fragment key={labels[i]}>
                {dropdown}
                {extraHelp && <FormHelperText id={helpId} className="regex-segment-extra-helper" error={Boolean(warning)}
                    aria-live="polite">{`${labels[i]} — ${extraHelp}`}</FormHelperText>}
            </Fragment>
        })}
    </div>
}

RegexSegmentFields.propTypes = {
    segments: PropTypes.array.isRequired,
    onChange: PropTypes.func.isRequired,
    cache: PropTypes.instanceOf(Map).isRequired,
}
