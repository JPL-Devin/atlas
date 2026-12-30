import {
    ATLAS_URI_PREFIX, REGEX_SEGMENT_LABELS, composeRegexSegment, composeRegexSuffix, parseRegexDraft,
} from '../../core/regexSearch'

const META = /[.?+*|{}[\]()"#@&<>~^$\\]/
const CLASS = /^\[\^?(?:[a-z0-9]-[a-z0-9]|[a-z0-9_. /])+\]/i
const REPEAT = /^\{(\d+)(?:(,)(\d*))?\}/
const SIMPLE_REPEATS = { '?': 'zero or one time', '*': 'zero or more times', '+': 'one or more times' }

function section(text, kind, label, description, example) {
    return { text, kind, label, description, example }
}

function fallback(text) {
    return section(text, 'operator', 'Custom regex',
        'This expression uses syntax that cannot be explained reliably here. See Regex help for its matching rules.')
}

export function explainSegment(segment, index) {
    const text = composeRegexSegment(segment)
    const label = REGEX_SEGMENT_LABELS[index]
    if (segment.mode === 'omit') {
        return section(text, 'uri', label + ' · Skipped',
            'Adds nothing for this field, so the path regex follows :/ directly.')
    }
    if (segment.mode === 'any') {
        return section(text, 'uri', label + ' · Any',
            'Matches zero or more characters. This wildcard can also cross URI separators.', 'mars_2020')
    }
    if (segment.mode === 'custom') {
        return section(text, 'uri', label + ' · Custom regex',
            'Uses your custom expression for this field. The parentheses keep it together as one group.',
            '(a|b) → a or b')
    }
    return section(text, 'uri', label + ' · Exact',
        'Matches the literal value for this field. Regex metacharacters in exact values are escaped.', segment.value)
}

function repetition(text, repeat) {
    if (!repeat) {
        return section(text, 'operator', 'Quantifier',
            'Repeats the preceding character, class, or group ' + SIMPLE_REPEATS[text] + '.',
            { '?': 'colou?r → color or colour', '*': 'ab* → a or abbb', '+': 'ab+ → ab or abbb' }[text])
    }
    const [, min, comma, max] = repeat
    const times = !comma ? 'exactly ' + min + ' times'
        : max ? 'between ' + min + ' and ' + max + ' times' : 'at least ' + min + ' times'
    return section(text, 'operator', 'Quantifier', 'Repeats the preceding character, class, or group ' + times + '.',
        !comma ? 'a{2} → aa' : max ? 'a{2,3} → aa or aaa' : 'a{2,} → two or more a characters')
}

export function explainExpression(expression) {
    const sections = []
    const stack = [{ atom: false, repeat: false }]
    for (let i = 0; i < expression.length;) {
        const char = expression[i]
        const frame = stack[stack.length - 1]
        const rest = expression.slice(i)
        let next
        if (char === '(') {
            stack.push({ start: i++, atom: false, repeat: false })
            continue
        }
        if (char === ')') {
            if (stack.length === 1 || !frame.atom) {return [fallback(expression)]}
            stack.pop()
            next = frame.alternation
                ? section(expression.slice(frame.start, i + 1), 'operator', 'Alternation',
                    'Matches one of the alternatives separated by | inside this group.', '(xml|lbl) → xml or lbl')
                : section(expression.slice(frame.start, i + 1), 'operator', 'Group',
                    'Treats the expression in parentheses as a single unit.', '(ab){2} → abab')
            stack[stack.length - 1].atom = true
            stack[stack.length - 1].repeat = true
            if (stack.length === 1) {sections.push(next)}
            i++
            continue
        }
        if (char === '|') {
            if (stack.length === 1 || !frame.atom) {return [fallback(expression)]}
            frame.alternation = true
            frame.atom = frame.repeat = false
            i++
            continue
        }
        if (char === '\\') {
            const escaped = rest[1]
            if (!escaped || !/[.?+*|{}[\]()"#@&<>~^$/\\:-]/.test(escaped)) {return [fallback(expression)]}
            next = section(rest.slice(0, 2), 'operator', 'Escape',
                'The backslash makes the next character literal.', escaped)
        } else if (char === '[') {
            const value = CLASS.exec(rest)?.[0]
            if (!value || [...value.matchAll(/([a-z0-9])-([a-z0-9])/gi)].some(([, low, high]) => low > high)) {
                return [fallback(expression)]
            }
            next = value === '[.]' ? section(value, 'operator', 'Literal dot',
                'Matches the period itself, not any character.', '.')
                : value.startsWith('[^') ? section(value, 'operator', 'Negated character class',
                    'Matches one character not listed in the brackets.', '[^a] → b')
                    : section(value, 'operator', 'Character class',
                        'Matches one character from the set or range in the brackets.', value[1])
        } else if (Object.hasOwn(SIMPLE_REPEATS, char) || char === '{') {
            const repeat = char === '{' ? REPEAT.exec(rest) : null
            if (!frame.repeat || (char === '{' && (!repeat || +repeat[1] > 2147483647
                || (repeat[3] && (+repeat[3] < +repeat[1] || +repeat[3] > 2147483647))))) {
                return [fallback(expression)]
            }
            next = repetition(repeat ? repeat[0] : char, repeat)
            frame.repeat = false
            if (stack.length === 1) {sections.push(next)}
            i += next.text.length
            continue
        } else if (char === '.') {
            next = rest.startsWith('.*') ? section('.*', 'operator', 'Wildcard',
                'Matches zero or more characters, including slashes. It can span path separators.', 'browse/labels')
                : section('.', 'operator', 'Any character', 'Matches exactly one character.', 'a')
        } else if (META.test(char)) {
            return [fallback(expression)]
        } else {
            let end = i + 1
            while (end < expression.length && !META.test(expression[end])) {end++}
            const literal = expression.slice(i, end)
            next = section(literal, 'literal', 'Literal text', 'Matches these characters as written.', literal)
        }
        frame.atom = true
        frame.repeat = next.label !== 'Wildcard'
        if (stack.length === 1) {sections.push(next)}
        i += next.text.length
    }
    return stack.length === 1 ? sections : [fallback(expression)]
}

export function explainRegex({ segments, remainder }) {
    const prefix = section(ATLAS_URI_PREFIX, 'prefix', 'Fixed prefix',
        'The editor adds this prefix to every Atlas search pattern.', 'atlas:pds4:…')
    if (!segments) {
        const suffix = composeRegexSuffix(null, remainder)
        const parsed = parseRegexDraft(suffix)
        if (parsed.segments) {
            const sections = explainRegex(parsed)
            if (sections.slice(1).map(({ text }) => text).join('') === suffix) {return sections}
        }
        return [prefix, ...explainExpression(suffix)]
    }
    const sections = [prefix]
    segments.forEach((segment, index) => {
        if (index > 0) {sections.push({ text: index === 3 ? ':/' : ':' })}
        if (segment.mode !== 'omit') {sections.push(explainSegment(segment, index))}
    })
    return [...sections, ...explainExpression(remainder)]
}
