import React from 'react'
import PropTypes from 'prop-types'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Close from '@mui/icons-material/Close'

const DOCS = 'https://www.elastic.co/guide/en/elasticsearch/reference/7.10/regexp-syntax.html'

const COMMON_EXAMPLES = [
    ['Everything', '.*', 'Matches every Atlas URI with the current filters.'],
    ['IMG extension', '.*\\.IMG', 'Matches URIs ending in .IMG.'],
    ['Sol 00090–00300', '.*\\/00<090-300>\\/.*', 'Matches files or directories inside those Sol directories.'],
]

const QUICK_EXAMPLES = [
    ['XML labels', '.*[.]xml', false],
    ['Document directories', '.*/document', true],
    ['IMG files', '.*[.]IMG', false],
]

const STANDARD_OPERATORS = [
    ['.', 'Matches any single character.', [['ab.', 'aba, abb, abz, …']]],
    ['?', 'Repeats the preceding character or group zero or one times (optional).', [['abc?', 'ab or abc']]],
    ['+', 'Repeats the preceding character or group one or more times.', [['ab+', 'ab, abb, abbb, …']]],
    ['*', 'Repeats the preceding character or group zero or more times.', [
        ['ab*', 'a, ab, abb, abbb, …'], ['.*', 'Any string, including the empty string'],
    ]],
    ['{…}', 'Sets an exact count or the minimum and maximum number of repetitions.', [
        ['a{2}', 'aa'], ['a{2,4}', 'aa, aaa, or aaaa'], ['a{2,}', 'Two or more a characters'],
    ]],
    ['|', 'Matches either complete alternative. Use a group to limit the alternatives to part of a pattern.', [
        ['abc|xyz', 'abc or xyz'],
    ]],
    ['( … )', 'Groups part of the expression so it can be treated as a single unit.', [
        ['abc(def)?', 'abc or abcdef, but not abcd'],
    ]],
    ['[ … ]', 'Matches one of the characters in the brackets. A hyphen denotes a range unless it is first, last, or escaped. A caret at the start negates the class.', [
        ['[abc]', 'a, b, or c'],
        ['[a-c]', 'a, b, or c'],
        ['[-abc]', '-, a, b, or c'],
        ['[abc-]', 'a, b, c, or -'],
        ['[^abc]', 'Any character except a, b, or c'],
        ['[^a-c]', 'Any character except a, b, or c'],
        ['[^-abc]', 'Any character except -, a, b, or c'],
        ['[^abc-]', 'Any character except a, b, c, or -'],
    ]],
]

const OPTIONAL_OPERATORS = [
    ['~', 'Negates the shortest following pattern.', [['a~bc', 'adc or aec, but not abc']]],
    ['<…>', 'Matches a numeric range. If both bounds have the same number of digits, matches must have that width.', [
        ['foo<1-100>', 'foo1, foo2, …, foo99, foo100'],
        ['foo<01-100>', 'foo01, foo02, …, foo99, foo100'],
    ]],
    ['&', 'Matches only if both the left and right patterns match (AND).', [['aaa.+&.+bbb', 'aaabbb']]],
    ['@', 'Matches any entire string. Combine it with & and ~ to express “everything except.”', [
        ['@&~(abc.+)', 'Everything except terms beginning with abc and followed by at least one character'],
    ]],
]

function OperatorTable({ label, rows }) {
    return <table className="regex-help-operators" aria-label={label}>
        <thead><tr><th scope="col">Operator</th><th scope="col">Meaning and examples</th></tr></thead>
        <tbody>{rows.map(([operator, meaning, examples]) => (
            <tr key={operator}>
                <th scope="row"><code>{operator}</code></th>
                <td>{meaning}
                    <ul>{examples.map(([pattern, matches]) => (
                        <li key={pattern}><code>{pattern}</code> — {matches}</li>
                    ))}</ul>
                </td>
            </tr>
        ))}</tbody>
    </table>
}

OperatorTable.propTypes = { label: PropTypes.string.isRequired, rows: PropTypes.array.isRequired }

export default function RegexHelp({ open, onClose, onLoadExample }) {
    return <Dialog className="regex-help-dialog" open={open} onClose={onClose} fullWidth maxWidth="md" aria-labelledby="regex-help-title">
        <DialogTitle id="regex-help-heading" className="regex-help-heading"><span id="regex-help-title">Regex help</span>
            <IconButton aria-label="Close regex help" onClick={onClose}><Close /></IconButton>
        </DialogTitle>
        <DialogContent dividers className="regex-help-content">
            <p>A regular expression (regex) uses operators to match patterns in data.
                Atlas uses Elasticsearch’s Lucene regular expression engine to match the entire <code>uri</code> field.
                See the <a href={DOCS} target="_blank" rel="noreferrer">Lucene regular expression syntax</a> reference.</p>
            <h3>Quick and common examples</h3>
            <p>The editor supplies the <code>atlas:</code> prefix. These examples use the full regex editor because they
                match across URI fields. Load a pattern, then select <strong>Run search</strong>.</p>
            <ul className="regex-help-examples">{COMMON_EXAMPLES.map(([title, pattern, description]) => (
                <li key={pattern}>
                    <Button variant="outlined" onClick={() => onLoadExample(pattern)}>{title}<code>{pattern}</code></Button>
                    <span>{description}</span>
                </li>
            ))}</ul>
            <div className="regex-examples">{QUICK_EXAMPLES.map(([title, pattern, directories]) => (
                <Button key={pattern} variant="outlined" onClick={() => onLoadExample(pattern, directories)}>
                    {title}<code>{pattern}</code>
                </Button>
            ))}</div>

            <h3>Atlas URI structure</h3>
            <p>Each file and directory has a unique Atlas URI across PDS standards:</p>
            <p><code>atlas:{'{standard}:{mission}:{spacecraft}:/{bundleName?}{restOfPath?}'}</code></p>
            <p>Use the Standard, Mission, Spacecraft, and Bundle / volume fields to pick exact values, select
                <strong> Any</strong> (<code>.*</code>), or select <strong>Custom regex…</strong> and type directly in the field.
                Any can match across URI separators. To omit the bundle or volume, choose <strong>Skip bundle / volume</strong>.
                For a path inside a selected bundle, start the remaining path with <code>/</code>.
                The composed regex shows the exact pattern sent to Atlas.</p>
            <ul>
                <li><strong>standard:</strong> <code>pds3</code> or <code>pds4</code>.</li>
                <li><strong>mission:</strong> the standardized mission name.</li>
                <li><strong>spacecraft:</strong> the standardized spacecraft name.</li>
                <li><strong>bundleName:</strong> the volume or bundle name. Only a mission-spacecraft root URI omits it:
                    {' '}<code>atlas:{'{standard}:{mission}:{spacecraft}:'}/</code>.</li>
                <li><strong>restOfPath:</strong> the remaining file or directory path. Only root and bundle directories omit it.
                    Directory URIs do not end with <code>/</code>, except for the mission-spacecraft root above.</li>
            </ul>
            <p>For example: <code>atlas:pds4:mars_2020:perseverance:/bundle/path</code>.
                Choose <code>pds4</code>, <code>mars_2020</code>, <code>perseverance</code> and <code>bundle</code>,
                then enter <code>/path</code>. In the full regex editor, you can match either PDS standard by grouping the alternatives:
                {' '}<code>(pds3:.*|pds4:.*)</code>.</p>

            <h3>Reserved characters</h3>
            <p>All Unicode characters are supported. These characters are reserved as operators: <code>{'. ? + * | { } [ ] ( ) " \\'}</code>.
                Depending on the enabled optional operators, <code># @ &amp; &lt; &gt; ~</code> may also be reserved.</p>
            <p>To match a reserved character literally, precede it with a backslash or put the literal text in double quotes:</p>
            <ul>
                <li><code>{'\\@'}</code> matches a literal <code>@</code>.</li>
                <li><code>{'\\\\'}</code> matches a literal backslash.</li>
                <li><code>{'"john@smith.com"'}</code> matches the literal text <code>john@smith.com</code>.</li>
            </ul>

            <h3>Standard operators</h3>
            <OperatorTable label="Standard operators" rows={STANDARD_OPERATORS} />
            <h3>Optional operators</h3>
            <OperatorTable label="Optional operators" rows={OPTIONAL_OPERATORS} />
            <h3>Unsupported operators</h3>
            <p>Lucene does not support the <code>^</code> (start) or <code>$</code> (end) anchors.
                The whole URI must match. Use <code>.*</code> before or after a fragment to match surrounding text.</p>
        </DialogContent>
    </Dialog>
}

RegexHelp.propTypes = {
    open: PropTypes.bool.isRequired,
    onClose: PropTypes.func.isRequired,
    onLoadExample: PropTypes.func.isRequired,
}
