import React, { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import axios from 'axios'
import Autocomplete from '@mui/material/Autocomplete'
import CircularProgress from '@mui/material/CircularProgress'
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
    const [menu, setMenu] = useState(null)
    const [response, setResponse] = useState(null)
    const index = menu?.index
    const query = menu && JSON.stringify(facetQuery(segments, index, menu.filter))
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

    return <>
        <div className="regex-segment-fields">
            <span className="regex-prefix" id="regex-prefix">{ATLAS_URI_PREFIX}</span>
            {segments.map((segment, i) => {
                const open = index === i
                const values = i === 0 ? ['pds3', 'pds4', ...(open ? result?.values ?? [] : [])]
                    : open ? result?.values ?? [] : []
                const matches = open ? values.filter(value => value.toLowerCase().includes(menu.filter.toLowerCase())) : values
                const options = [any, custom, ...(i === 3 ? [omit] : []),
                    ...[...new Set(matches)].map(exact)]
                if (segment.mode === 'exact' && !options.some(option => option.value === segment.value)) {
                    options.push(segment)
                }
                return <Autocomplete key={labels[i]} size="small" disableClearable
                    value={segment} options={options} open={open} filterOptions={items => items}
                    getOptionLabel={labelFor} isOptionEqualToValue={(a, b) => a.mode === b.mode &&
                        (a.mode !== 'exact' || a.value === b.value)}
                    onOpen={() => {
                        setResponse(null)
                        setMenu(current => current?.index === i ? current : { index: i, filter: '' })
                    }}
                    onClose={() => setMenu(current => current?.index === i ? null : current)}
                    onInputChange={(_, value, reason) => {
                        if (reason === 'input') {
                            setResponse(null)
                            setMenu({ index: i, filter: value.trim() })
                        }
                    }}
                    onChange={(_, option) => {
                        if (!option) {return}
                        const next = option.mode === 'custom' && segment.mode === 'custom' ? segment : option
                        if (next.mode !== segment.mode || next.value !== segment.value) {
                            update(i, next, true)
                        }
                        if (next.mode === 'custom') {
                            requestAnimationFrame(() => document.getElementById('regex-custom-' + i)?.focus())
                        }
                    }}
                    renderInput={params => <TextField {...params} label={labels[i]}
                        helperText={open && result?.error ? 'Suggestions unavailable. Use Custom regex… to type a value.' : null}
                        InputProps={{ ...params.InputProps, endAdornment: <>
                            {open && loading && <CircularProgress size={16} aria-label={'Loading ' + labels[i] + ' suggestions'} />}
                            {params.InputProps.endAdornment}
                        </> }} />}
                />
            })}
        </div>
        {segments.map((segment, i) => {
            if (segment.mode !== 'custom') {return null}
            const warning = validateRegexSegment(segment)
            return <div className={'regex-segment-custom' + (warning ? ' regex-segment-custom-invalid' : '')} key={labels[i]}>
                <TextField id={'regex-custom-' + i} size="small" label={labels[i] + ' regex'}
                    value={segment.value} inputProps={{ spellCheck: false, 'aria-invalid': Boolean(warning) }}
                    onChange={event => update(i, { ...segment, value: event.target.value }, true)} />
                <span aria-live="polite">{warning || 'Alternatives are grouped in the composed regex.'}</span>
            </div>
        })}
    </>
}

RegexSegmentFields.propTypes = {
    segments: PropTypes.array.isRequired,
    onChange: PropTypes.func.isRequired,
    cache: PropTypes.instanceOf(Map).isRequired,
}
