import fields from '../../../../config/fields.json'
import { ES_PATHS, getDisplayName } from '../../../../core/constants'
import { getFieldLabel } from '../../../../core/recordPresentation/resolve'
import { savedCartRegex } from '../cartEntryNavigation'

const object = (value) => value != null && typeof value === 'object' && !Array.isArray(value)
const own = (value, key) => object(value) && Object.hasOwn(value, key)
const only = (value, keys) => object(value) && Object.keys(value).every((key) => keys.includes(key))
const list = (value) => Array.isArray(value) ? value : value == null ? [] : [value]
const scalar = (value) => (typeof value === 'string' && value.trim() !== '') || Number.isFinite(value) || typeof value === 'boolean'
const canonical = (field) => (ES_PATHS[field]?.join?.('.') ?? field).replace(/\.keyword$/, '')
const standardExclusion = (clause) => {
    const [[field, value] = []] = Object.entries(clause?.wildcard ?? {})
    return only(clause, ['wildcard']) && only(clause.wildcard, [field]) && value === '*deprecated*' &&
        ['gather.pds_archive.bundle_id', 'gather.pds_archive.volume_id'].includes(field)
}
const standardExists = (clause) => only(clause, ['exists']) && only(clause.exists, ['field']) && clause.exists.field === 'gather.uri'
const join = (values, type) => new Intl.ListFormat(undefined, { type }).format(values)
const termOps = ['term', 'terms', 'match', 'match_phrase']
const rangeOps = { gt: 'after', gte: 'on or after', lt: 'before', lte: 'on or before' }
const numberRanges = { gt: '>', gte: '≥', lt: '<', lte: '≤' }
const simpleText = /^[A-Za-z0-9 _-]+$/

function readCondition(clause) {
    if (!object(clause) || Object.keys(clause).length !== 1) {return null}
    const [[operator, body]] = Object.entries(clause)
    if (operator === 'query_string' && typeof body?.query === 'string') {
        return { label: 'Advanced search', value: body.query.replace(/^_exists_:gather\.uri AND \((.*)\)$/s, '$1') }
    }
    if (![...termOps, 'range', 'regexp', 'prefix', 'wildcard', 'fuzzy'].includes(operator)) {return null}
    if (!object(body) || Object.keys(body).length !== 1) {return null}
    const [[field, value]] = Object.entries(body)
    const path = canonical(field)
    const label = getFieldLabel(path)
    if (termOps.includes(operator)) {
        const key = operator === 'term' ? 'value' : 'query'
        const values = operator === 'terms' ? (Array.isArray(value) ? value : [])
            : [only(value, [key]) ? value[key] : value]
        if (!values.length || !values.every(scalar)) {return { path, label, value: `Custom ${operator.replace('_', ' ')} condition` }}
        return { path, label, values, value: join(values.map(String), 'disjunction'), kind: 'match' }
    }
    if (operator === 'range' && object(value)) {
        const bounds = Object.entries(value)
        if (bounds.length && bounds.every(([key, limit]) => Object.hasOwn(rangeOps, key) && scalar(limit))) {
            const isDate = Object.hasOwn(fields, path) && fields[path].format === 'datetime'
            const range = bounds.map(([key, limit]) => `${(isDate ? rangeOps : numberRanges)[key]} ${limit}`)
            return { path, label, value: join(range, 'conjunction'), kind: 'range' }
        }
    }
    if (operator === 'regexp') {
        const pattern = object(value) ? value.value : value
        if (typeof pattern === 'string') {
            const text = pattern.startsWith('.*') && pattern.endsWith('.*') ? pattern.slice(2, -2) : ''
            if (simpleText.test(text) && text.trim() && text === text.trim() && (!object(value) ||
                (only(value, ['value', 'case_insensitive']) && (!own(value, 'case_insensitive') || typeof value.case_insensitive === 'boolean')))) {
                return { path, label, value: text, kind: 'contains', caseInsensitive: value.case_insensitive === true }
            }
            return { path, label, value: `Pattern: ${pattern}` }
        }
    }
    return { path, label, value: `Custom ${operator.replaceAll('_', ' ')} condition` }
}

function readRequired(clause) {
    const { bool } = clause ?? {}
    if (!bool) {return readCondition(clause)}
    if (!only(clause, ['bool']) || !only(bool, ['should', 'minimum_should_match']) ||
        (own(bool, 'minimum_should_match') && ![1, '1'].includes(bool.minimum_should_match))) {return null}
    const options = list(bool.should).map(readCondition)
    const first = options[0]
    if (options.length === 1) {return first}
    if (first?.kind !== 'match' || options.some((option) => option?.kind !== 'match' || option.path !== first.path)) {return null}
    const values = options.flatMap((option) => option.values)
    return { ...first, values, value: join(values.map(String), 'disjunction') }
}

function conditionGroups(query) {
    const groups = new Map()
    let incomplete = false
    const visit = (clause, depth) => {
        if (depth >= 12 || !object(clause)) {incomplete = true; return}
        if (object(clause.bool)) {
            if (!only(clause.bool, ['must', 'filter', 'should', 'must_not', 'minimum_should_match'])) {incomplete = true}
            for (const key of ['must', 'filter', 'should', 'must_not']) {
                list(clause.bool[key]).forEach((child) => {
                    if (depth === 0 && (key === 'must_not' ? standardExclusion(child) :
                        ['must', 'filter'].includes(key) && standardExists(child))) {return}
                    visit(child, depth + 1)
                })
            }
        } else if (object(clause.nested?.query)) {
            visit(clause.nested.query, depth + 1)
        } else {
            const condition = readCondition(clause)
            if (!condition) {incomplete = true; return}
            const key = condition.path ?? condition.label
            const group = groups.get(key) ?? { label: condition.label, values: [] }
            const value = condition.kind === 'contains'
                ? `Contains “${condition.value}”${condition.caseInsensitive ? ' (ignoring case)' : ''}`
                : condition.value
            if (!group.values.includes(value)) {group.values.push(value)}
            groups.set(key, group)
        }
    }
    if (query != null) {visit(query, 0)}
    return { groups: [...groups.values()], incomplete }
}

const sentencePart = (condition) => {
    const { path, label, kind, value, values, caseInsensitive } = condition
    if (kind === 'range') {return `${label.toLowerCase()} ${value}`}
    if (kind === 'contains') {return `${label.toLowerCase()} containing “${value}”${caseInsensitive ? ' (ignoring case)' : ''}`}
    const names = values.map((item) => fields[path].format === 'vocabulary' ? getDisplayName(String(item)) : String(item))
    return `${label.toLowerCase()} matching ${join(names.map((name) => `“${name}”`), 'disjunction')}`
}

export function describeSavedSearch(query) {
    const { bool } = query ?? {}
    if (only(query, ['bool']) && only(bool, ['must', 'filter', 'must_not']) && list(bool.must_not).every(standardExclusion)) {
        const required = [...list(bool.must), ...list(bool.filter)].filter((clause) => !standardExists(clause))
        const conditions = required.map(readRequired)
        if (conditions.length && conditions.every((condition) => condition?.kind && Object.hasOwn(fields, condition.path))) {
            return { summary: `Finds products with ${join(conditions.map(sentencePart), 'conjunction')}.`, conditions }
        }
    }
    return conditionGroups(query)
}

const regexToken = /(?:\.\*|\[0-9\]\+|\\\.|[a-z0-9_:/-]+)/iy

function tokenizePattern(pattern) {
    if (pattern.length > 240) {return null}
    const tokens = []
    for (let index = 0; index < pattern.length;) {
        regexToken.lastIndex = index
        const token = regexToken.exec(pattern)?.[0]
        if (!token) {return null}
        const literal = token === '\\.' ? '.' : token
        if (token === '.*') {
            tokens.push({ token, description: 'Any number of characters, including none.', sample: 'sample' })
        } else if (token === '[0-9]+') {
            tokens.push({ token, description: 'One or more digits from 0 to 9.', sample: '001' })
        } else {
            const previous = tokens.at(-1)
            if (previous?.literal) {
                previous.token += token
                previous.sample += literal
                previous.description = `The literal text “${previous.sample}”.`
            } else {
                tokens.push({ token, description: `The literal text “${literal}”.`, sample: literal, literal: true })
            }
        }
        index += token.length
    }
    return tokens.length && tokens.filter(({ token }) => token === '.*').length <= 2 ? tokens : null
}

export function explainSavedRegex(query) {
    const regex = savedCartRegex(query)
    if (!regex) {return null}
    const { bool } = query
    const clauses = list(bool.must)
    const regexp = clauses.find((clause) => clause?.regexp?.uri)?.regexp.uri
    const exact = only(query, ['bool']) && only(bool, ['must']) &&
        clauses.filter((clause) => own(clause, 'regexp')).length === 1 &&
        clauses.every((clause) => (only(clause, ['regexp']) && only(clause.regexp, ['uri'])) ||
            (only(clause, ['match']) && only(clause.match, ['archive.fs_type']) && clause.match['archive.fs_type'] === 'file')) &&
        (typeof regexp === 'string' || (only(regexp, ['value', 'case_insensitive']) &&
            (!own(regexp, 'case_insensitive') || typeof regexp.case_insensitive === 'boolean')))
    if (!exact) {return { pattern: regex.pattern }}
    const tokens = tokenizePattern(regex.pattern)
    if (!tokens) {return regex}
    const match = tokens.map(({ sample }) => sample).join('')
    const validator = new RegExp(`^(?:${regex.pattern})$`, regex.caseSensitive ? '' : 'i')
    const nonMatch = [`${match}~`, `~${match}`, 'other_file.txt'].find((value) => !validator.test(value))
    return { ...regex, tokens, examples: match && nonMatch && validator.test(match) ? { match, nonMatch } : null }
}
