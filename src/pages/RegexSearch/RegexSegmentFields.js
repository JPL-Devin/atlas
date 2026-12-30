import React, { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import axios from 'axios'
import Autocomplete from '@mui/material/Autocomplete'
import CircularProgress from '@mui/material/CircularProgress'
import Paper from '@mui/material/Paper'

import { domain, endpoints, ES_PATHS } from '../../core/constants'
import { explainSegment } from '../../core/regexExplain'
import { ATLAS_URI_PREFIX, REGEX_SEGMENT_LABELS as labels, validateRegexSegment } from '../../core/regexSearch'
import { getHeader } from '../../core/utils'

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

function SuggestionPaper({ note, children, ...props }) {
    // Keeps focus in the input so reading the note does not close the list.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    return <Paper {...props}><div className="regex-cell-note" onMouseDown={event => event.preventDefault()}>{note}</div>
        {children}</Paper>
}

SuggestionPaper.propTypes = { note: PropTypes.node, children: PropTypes.node }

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
            'values_' + i, { terms: { field, size: 500, order: { _key: 'asc' }, ...(include && { include }) } },
        ])),
    }
}

export default function RegexSegmentFields({ segments, onChange, cache, explain }) {
    const [menu, setMenu] = useState(null)
    const [response, setResponse] = useState(null)
    const index = menu?.index
    // A complete unfiltered list is filtered in the browser instead of re-queried per keystroke.
    const unfiltered = menu && JSON.stringify(facetQuery(segments, index))
    const query = menu && (cache.get(unfiltered)?.complete ? unfiltered
        : JSON.stringify(facetQuery(segments, index, menu.filter?.trim())))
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
                    const aggregations = Object.values(data.aggregations)
                    const values = [...new Set(aggregations
                        .flatMap(aggregation => aggregation.buckets.map(bucket => bucket.key))
                        .filter(value => typeof value === 'string'))].sort((x, y) => x.localeCompare(y))
                    const complete = aggregations.every(aggregation => aggregation.sum_other_doc_count === 0)
                    const next = { query, values, complete }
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
        <span className="regex-prefix" id="regex-prefix">{ATLAS_URI_PREFIX}</span>
        {segments.map((segment, i) => {
            const open = index === i
            const editingRegex = segment.mode === 'custom'
            const mode = segment.mode === 'exact' && !segment.value.trim() ? 'empty' : segment.mode
            const part = explainSegment(segment, i)
            const values = i === 0 ? ['pds3', 'pds4', ...(open ? result?.values ?? [] : [])]
                : open ? result?.values ?? [] : []
            const matches = open ? values.filter(value => value.toLowerCase().includes((menu.filter ?? '').trim().toLowerCase())) : values
            const options = [any, custom, ...(i === 3 ? [omit] : []),
                ...[...new Set(matches)].map(exact)]
            if (segment.mode === 'exact' && !options.some(option => option.value === segment.value)) {
                options.push(segment)
            }
            const note = <><strong>{part.label}</strong> {part.description}
                {open && result?.error && <em role="alert">Suggestions unavailable. Use Custom regex… to type a value.</em>}</>
            return <Autocomplete key={labels[i]} disableClearable selectOnFocus={!editingRegex}
                className={`regex-cell regex-cell-${mode}${validateRegexSegment(segment) ? ' regex-cell-invalid' : ''}`}
                handleHomeEndKeys={!editingRegex}
                value={segment} options={options} open={open} filterOptions={items => items}
                inputValue={editingRegex ? segment.value : (open && menu.filter != null ? menu.filter : labelFor(segment))}
                getOptionLabel={labelFor} isOptionEqualToValue={(a, b) => a.mode === b.mode &&
                    (a.mode !== 'exact' || a.value === b.value)}
                PaperComponent={SuggestionPaper} componentsProps={{ paper: { note }, popper: { className: 'regex-cell-popper', placement: 'bottom-start' } }}
                onPointerEnter={event => {
                    if (!open && event.pointerType === 'mouse') {explain.show(part, event.currentTarget, 'hover')}
                }}
                onPointerLeave={explain.leave}
                onOpen={(event) => {
                    if (editingRegex && event.type === 'change') {return}
                    explain.close()
                    setResponse(null)
                    setMenu(current => current?.index === i ? current : { index: i, filter: null })
                }}
                onClose={() => setMenu(current => current?.index === i ? null : current)}
                onInputChange={(_, value, reason) => {
                    if (reason === 'input') {
                        explain.close()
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
                renderInput={params => <div ref={params.InputProps.ref} className="regex-cell-field">
                    <label {...params.InputLabelProps}>{labels[i]}</label>
                    <input {...params.inputProps} spellCheck={false}
                        aria-invalid={Boolean(validateRegexSegment(segment))}
                        placeholder={editingRegex ? 'Enter a regex' : undefined} />
                    {open && loading && <CircularProgress size={14} aria-label={'Loading ' + labels[i] + ' suggestions'} />}
                </div>}
            />
        })}
    </>
}

RegexSegmentFields.propTypes = {
    segments: PropTypes.array.isRequired,
    onChange: PropTypes.func.isRequired,
    cache: PropTypes.instanceOf(Map).isRequired,
    explain: PropTypes.object.isRequired,
}
