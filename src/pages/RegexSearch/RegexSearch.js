import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useDispatch } from 'react-redux'
import { useHref, useLocation, useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Pagination from '@mui/material/Pagination'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import AddShoppingCartOutlined from '@mui/icons-material/AddShoppingCartOutlined'
import Code from '@mui/icons-material/Code'
import DataObject from '@mui/icons-material/DataObject'
import Download from '@mui/icons-material/Download'
import Folder from '@mui/icons-material/Folder'
import FolderOutlined from '@mui/icons-material/FolderOutlined'
import HelpOutline from '@mui/icons-material/HelpOutline'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import Link from '@mui/icons-material/Link'
import Search from '@mui/icons-material/Search'
import Spellcheck from '@mui/icons-material/Spellcheck'
import ViewColumnOutlined from '@mui/icons-material/ViewColumnOutlined'
import WarningAmber from '@mui/icons-material/WarningAmber'

import ArchivePreview from '../../components/ArchivePreview/ArchivePreview'
import useArchiveRelated from '../../components/ArchivePreview/useArchiveRelated'
import { recordClickHandlers } from '../../components/ContextMenu/ContextMenu'
import { FileTypeIcon } from '../../components/ProductIcons/ProductIcons'
import { ES_PATHS } from '../../core/constants'
import { streamDownloadFile } from '../../core/downloaders/ZipStream'
import { explainExpression, explainRegex } from '../../core/regexExplain'
import {
    ATLAS_URI_PREFIX,
    REGEX_SEGMENT_LABELS,
    REGEX_HIT_LIMIT,
    REGEX_PAGE_SIZE,
    atlasRegexPattern,
    composeRegexSuffix,
    parseRegexDraft,
    readRegexSearch,
    regexPatternSuffix,
    regexSearchPath,
    validateRegexDraft,
    validateRegexSegment,
} from '../../core/regexSearch'
import { addToCart, queryFilexRegex } from '../../core/redux/actions/actions'
import { copyToClipboard, getFilename, getIn, getPDSUrl, humanFileSize } from '../../core/utils'
import useRegexExplain from './RegexExplain'
import RegexHelp from './RegexHelp'
import RegexSegmentFields from './RegexSegmentFields'
import './RegexSearch.css'

const EXAMPLES = [
    { title: 'XML labels', pattern: '.*[.]xml' },
    { title: 'Document directories', pattern: '.*/document', includeDirectories: true },
    { title: 'IMG files', pattern: '.*[.]IMG' },
]
const FORMAT = new Intl.NumberFormat('en-US')
const DEFAULT_PREVIEW_WIDTH = 512
const MIN_PREVIEW_WIDTH = 320

function PatternExamples({ onExample }) {
    return <div className="regex-examples">
        {EXAMPLES.map((example) => (
            <Button key={example.title} variant="outlined" onClick={() => onExample(example)}>
                {example.title}<code>{example.pattern}</code>
            </Button>
        ))}
    </div>
}

function RegexComposer({ search, mobile, onRun, onCopy, inputRef, feedback, facetCache }) {
    const [draft, setDraft] = useState({ segments: search.segments, remainder: search.remainder })
    const { segments, remainder } = draft
    const [help, setHelp] = useState(false)
    const [caseSensitive, setCaseSensitive] = useState(search.caseSensitive)
    const [includeDirectories, setIncludeDirectories] = useState(search.includeDirectories)
    const explain = useRegexExplain(() => setHelp(true))
    const highlights = useRef(null)
    const pattern = composeRegexSuffix(segments, remainder)
    const warning = validateRegexDraft(segments, remainder)
    const invalidSegment = segments ? segments.findIndex(segment => validateRegexSegment(segment)) : -1
    const canRun = !warning && Boolean(pattern.trim())
    const parts = useMemo(() => segments ? explainExpression(remainder)
        : explainRegex({ segments, remainder }).slice(1), [segments, remainder])
    // The same regex can split more than one way, so an unedited full regex returns to the fields it came from.
    const [fieldsDraft, setFieldsDraft] = useState(null)
    const parsed = segments ? null : fieldsDraft?.pattern === remainder ? fieldsDraft.draft : parseRegexDraft(remainder)
    const fields = parsed?.segments ? parsed : null
    const scopeLabel = search.fromCart ? 'Reopened from Cart' : 'Opened from Archive Explorer'
    const label = segments ? 'Path regex' : 'URI pattern'
    const explainAt = (event, source) => {
        const token = Array.from(highlights.current.children).find(element => {
            const { left, right } = element.getBoundingClientRect()
            return element.dataset.part && event.clientX >= left && event.clientX < right
        })
        const input = event.currentTarget
        // A long token can be scrolled partly out of view, so the popup follows its visible portion.
        const visible = { getBoundingClientRect: () => {
            const bounds = token.getBoundingClientRect()
            const frame = input.getBoundingClientRect()
            const left = Math.max(bounds.left, frame.left)
            return new DOMRect(left, bounds.top, Math.max(0, Math.min(bounds.right, frame.right) - left), bounds.height)
        } }
        if (token) {explain.show(parts[token.dataset.part], token, source, visible)}
        else if (source === 'hover') {explain.leave()}
    }
    const toggles = <div className="regex-toggles">
        <Tooltip title={`Case sensitive (${caseSensitive ? 'on' : 'off'})`} arrow>
            <IconButton type="button" size="small" aria-label="Case sensitive" aria-pressed={caseSensitive}
                onClick={() => setCaseSensitive(current => !current)}>
                <Spellcheck fontSize="inherit" />
            </IconButton>
        </Tooltip>
        <Tooltip title={`Include directories (${includeDirectories ? 'on' : 'off'})`} arrow>
            <IconButton type="button" size="small" aria-label="Include directories" aria-pressed={includeDirectories}
                onClick={() => setIncludeDirectories(current => !current)}>
                <Folder fontSize="inherit" />
            </IconButton>
        </Tooltip>
    </div>

    return <form className="regex-panel regex-composer" onSubmit={(event) => {
        event.preventDefault()
        if (canRun) {onRun({ ...draft, pattern, caseSensitive, includeDirectories })}
    }}>
        <div className="regex-bar">
            <div className={`regex-box${segments ? '' : ' regex-box-full'}${warning ? ' regex-box-invalid' : ''}`}>
                <Code fontSize="small" />
                {segments ? <RegexSegmentFields segments={segments} cache={facetCache} explain={explain}
                    onChange={(next) => setDraft(current => ({ ...current, segments: next }))} />
                    : <span className="regex-prefix" id="regex-prefix">{ATLAS_URI_PREFIX}</span>}
                <div className={`regex-cell regex-cell-path${warning && invalidSegment < 0 ? ' regex-cell-invalid' : ''}`}>
                    <label htmlFor="regex-pattern">{label}</label>
                    <div className="regex-editor-input">
                        <div ref={highlights} className="regex-highlight" aria-hidden="true">
                            {parts.map((part, index) => part.label
                                ? <span key={index} data-part={index} className={`regex-explain-token regex-explain-${part.kind}`}>{part.text}</span>
                                : <span key={index}>{part.text}</span>)}
                        </div>
                        <input ref={inputRef} id="regex-pattern" value={remainder} autoComplete="off" spellCheck={false}
                            placeholder={segments ? 'e.g. /browse/.*[.]xml' : 'e.g. .*[.]IMG'}
                            aria-label={segments ? 'Remaining path regex' : 'URI pattern (custom)'}
                            aria-invalid={Boolean(warning)} aria-describedby="regex-prefix regex-validation"
                            onChange={(event) => {
                                const value = event.target.value
                                const suffix = regexPatternSuffix(value)
                                explain.close()
                                if (value !== suffix && (suffix || segments)) {setDraft(parseRegexDraft(value))}
                                else {setDraft(current => ({ ...current, remainder: suffix }))}
                            }}
                            onPointerMove={event => { if (event.pointerType === 'mouse') {explainAt(event, 'hover')} }}
                            onPointerLeave={explain.leave}
                            onPointerUp={event => { if (event.pointerType !== 'mouse') {explainAt(event, 'tap')} }}
                            onScroll={(event) => { highlights.current.style.transform = `translateX(-${event.currentTarget.scrollLeft}px)` }}
                        />
                    </div>
                </div>
                {!mobile && toggles}
            </div>
            {mobile && toggles}
            <Button className="regex-run" type="submit" variant="contained" disableElevation aria-label="Run search"
                endIcon={<Search />} disabled={!canRun}>Search</Button>
            <div className="regex-bar-actions">
                <Tooltip title={segments ? 'Edit full regex' : fields ? 'Use URI fields'
                    : 'This pattern cannot be split into URI fields'} arrow>
                    <span><IconButton type="button" size="small" aria-label={segments ? 'Edit full regex' : 'Use URI fields'}
                        disabled={!segments && !fields}
                        onClick={() => {
                            explain.close()
                            if (segments) {setFieldsDraft({ pattern, draft })}
                            setDraft(segments ? { segments: null, remainder: pattern } : fields)
                        }}>{segments ? <DataObject fontSize="small" /> : <ViewColumnOutlined fontSize="small" />}</IconButton></span>
                </Tooltip>
                <Tooltip title="Copy search link" arrow>
                    <IconButton type="button" size="small" aria-label="Copy search link"
                        onClick={() => onCopy(canRun ? { ...draft, pattern, caseSensitive, includeDirectories } : null)}><Link fontSize="small" /></IconButton>
                </Tooltip>
                <Tooltip title="Regex help" arrow>
                    <IconButton type="button" size="small" aria-label="Regex help" onClick={() => setHelp(true)}><HelpOutline fontSize="small" /></IconButton>
                </Tooltip>
            </div>
        </div>
        {(search.scope || search.fromCart) && <div className="regex-scope">
            <FolderOutlined fontSize="small" /> <strong>{scopeLabel}</strong>
            {search.scope && <code title="Starting location. The pattern determines what matches.">{search.scope}</code>}
        </div>}
        <div className="regex-notices">
            <div id="regex-validation" className="regex-warning" aria-live="polite">
                {warning && <><WarningAmber fontSize="small" />
                    <span><strong>Invalid pattern.</strong> {invalidSegment >= 0 ? REGEX_SEGMENT_LABELS[invalidSegment] + ': ' : segments && 'Path regex: '}{warning}</span></>}
            </div>
            <div className="regex-header-status" role="status">{feedback}</div>
        </div>
        {explain.element}
        <RegexHelp open={help} onClose={() => setHelp(false)} onLoadExample={(suffix) => {
            setDraft(parseRegexDraft(suffix))
            setHelp(false)
        }}>
            <PatternExamples onExample={(example) => {
                setHelp(false)
                setDraft(parseRegexDraft(example.pattern))
                setIncludeDirectories(Boolean(example.includeDirectories))
            }} />
        </RegexHelp>
    </form>
}

function resultItem(hit) {
    const source = hit._source || {}
    const archive = source.archive || {}
    const uri = source.uri || archive.uri
    return {
        uri,
        name: archive.name || getFilename(uri),
        directory: archive.fs_type === 'directory',
        size: archive.size,
        release: getIn(source, ES_PATHS.release_id) ?? archive.release_id_num ?? archive.release_id,
        related: getIn(source, ES_PATHS.related),
        archive,
    }
}

function itemSize(item) {
    return item.directory || item.size == null ? '—' : humanFileSize(item.size)
}

function TypeIcon({ item }) {
    return item.directory ? <FolderOutlined fontSize="small" /> : <FileTypeIcon filename={item.name} fontSize="small" />
}

function RegexPreview({ item, mobile, onClose, onAdd, onDownload, resizeHandle }) {
    const navigate = useNavigate()
    const isFile = item.archive.fs_type === 'file'
    const related = useArchiveRelated(isFile ? item.uri : null, item.release, item.related)
    const preview = { ...item.archive, key: item.name, uri: item.uri }
    if (item.release != null) {preview.release_id_num = item.release}
    return <aside id="regex-uri-preview" className="regex-preview" aria-label="URI details">
        {resizeHandle}
        <ArchivePreview
            preview={preview}
            related={related}
            mission={item.archive.mission}
            isMobile={mobile}
            onClose={onClose}
            closeLabel="Close details"
            viewProps={isFile && related?.uri ? recordClickHandlers(related.uri, navigate, 'back=page') : undefined}
            onAdd={() => onAdd(item)}
            onDownload={isFile ? () => onDownload(item) : undefined}
        />
    </aside>
}

export default function RegexSearch() {
    const dispatch = useDispatch()
    const navigate = useNavigate()
    const location = useLocation()
    const search = readRegexSearch(location.search)
    const inputRef = useRef(null)
    const listRef = useRef(null)
    const resizeOffset = useRef(0)
    const [facetCache] = useState(() => new Map())
    const [previewWidth, setPreviewWidth] = useState(DEFAULT_PREVIEW_WIDTH)
    const [attempt, setAttempt] = useState(0)
    const [response, setResponse] = useState(null)
    const [spinnerKey, setSpinnerKey] = useState(null)
    const [selection, setSelection] = useState(null)
    const [feedback, setFeedback] = useState('')
    const [addingAll, setAddingAll] = useState(false)
    const theme = useTheme()
    const mobile = useMediaQuery(theme.breakpoints.down('md'))

    useEffect(() => {
        if (!feedback || feedback.endsWith('…')) {return}
        const timer = setTimeout(() => setFeedback(''), 6000)
        return () => clearTimeout(timer)
    }, [feedback])
    const href = useHref(regexSearchPath(search))
    const root = useHref('/')

    const { pattern, caseSensitive, includeDirectories, page, scope } = search
    const composerKey = JSON.stringify([pattern, search.segments, search.remainder, caseSensitive, includeDirectories, scope, search.fromCart])
    const requestKey = JSON.stringify([pattern, caseSensitive, includeDirectories, page, attempt])
    const invalid = Boolean(validateRegexDraft(search.segments, search.remainder))
    const hasQuery = Boolean(pattern.trim()) && !invalid
    const loading = hasQuery && response?.key !== requestKey
    const active = hasQuery && !loading ? response : null
    const visibleData = active?.data ?? (loading ? response?.data : null)
    const items = (visibleData?.hits ?? []).map(resultItem).filter((item) => item.uri)
    const visibleKey = loading ? response?.key : requestKey
    const selectedUri = selection?.key === visibleKey ? selection?.uri : mobile ? null : items[0]?.uri
    const selected = items.find((item) => item.uri === selectedUri)
    const total = visibleData?.total ?? 0
    const pages = Math.ceil(Math.min(REGEX_HIT_LIMIT, total) / REGEX_PAGE_SIZE)

    useEffect(() => { document.title = 'Atlas - Regex Search | PDS-IMG' }, [])
    useLayoutEffect(() => { listRef.current.scrollTop = 0 }, [requestKey])
    useEffect(() => {
        if (!hasQuery) {return}
        const controller = new AbortController()
        const timer = setTimeout(() => setSpinnerKey(requestKey), 350)
        dispatch(queryFilexRegex(atlasRegexPattern(pattern), page - 1, {
            caseSensitive,
            includeDirectories,
            signal: controller.signal,
        })).then((data) => {
            if (!controller.signal.aborted) {setResponse({ key: requestKey, data })}
        }).catch((error) => {
            if (!controller.signal.aborted) {
                setResponse({ key: requestKey, error: error.timedOut || error.code === 'ECONNABORTED' ? 'timeout' : 'request' })
            }
        }).finally(() => clearTimeout(timer))
        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [dispatch, hasQuery, pattern, page, caseSensitive, includeDirectories, requestKey])

    const run = (draft) => {
        setFeedback('')
        const path = regexSearchPath({ ...search, ...draft, page: 1 })
        if (path !== location.pathname + location.search) {navigate(path)}
        else {setAttempt((n) => n + 1)}
    }
    const useExample = (example) => {
        run({ ...parseRegexDraft(example.pattern), pattern: example.pattern, includeDirectories: Boolean(example.includeDirectories) })
    }
    const changePage = (_, next) => {
        navigate(regexSearchPath({ ...search, page: next }))
    }
    const copy = async (draft) => {
        if (!draft) {
            setFeedback('Enter a valid pattern to copy a search link.')
            return
        }
        // Copies what the composer shows; the page number only carries over for the search already run.
        const edited = regexSearchPath({ ...search, ...draft, page: 1 }) !== regexSearchPath({ ...search, page: 1 })
        const link = edited ? root.replace(/\/$/, '') + regexSearchPath({ ...search, ...draft, page: 1 }) : href
        const copied = await copyToClipboard(new URL(link, window.location.href).href)
        setFeedback(copied ? 'Search link copied.' : 'Could not copy the link. You can copy it from the address bar.')
    }
    const add = async (item) => {
        setFeedback(item.directory ? 'Adding directory to Cart…' : '')
        try {
            await dispatch(addToCart(item.directory ? 'directory' : 'file', {
                uri: item.uri, release_id: item.release, size: item.size, related: item.related,
            }))
            setFeedback('Item added to Cart.')
        } catch {
            setFeedback('Could not add item to Cart. Try again.')
        }
    }
    const addAll = async () => {
        setAddingAll(true)
        setFeedback('Adding search to Cart…')
        try {
            await dispatch(addToCart('regex', {
                total: active.data.total, query: active.data.query, scope,
                ...(search.segments && { regexDraft: { segments: search.segments, remainder: search.remainder } }),
            }))
            setFeedback('Search added to Cart.')
        } catch {
            setFeedback('Could not add search to Cart. Try again.')
        } finally {
            setAddingAll(false)
        }
    }
    const download = (item) => streamDownloadFile(getPDSUrl(item.uri, item.release), item.name)
    const close = () => setSelection({ key: visibleKey, uri: null })
    const maxPreviewWidth = Math.max(DEFAULT_PREVIEW_WIDTH, window.innerWidth / 2)
    const resizePreview = (workspace, width) => {
        const maxWidth = Math.max(DEFAULT_PREVIEW_WIDTH, workspace.clientWidth / 2)
        setPreviewWidth(Math.max(MIN_PREVIEW_WIDTH, Math.min(maxWidth, width)))
    }
    const resizeWithPointer = (event) => {
        const divider = event.currentTarget
        if (!divider.hasPointerCapture(event.pointerId)) {return}
        const workspace = divider.parentElement.parentElement
        resizePreview(workspace, workspace.getBoundingClientRect().right - event.clientX + resizeOffset.current)
    }
    // A window splitter is a focusable separator with keyboard controls.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex
    const resizeHandle = !mobile && <div className="regex-preview-divider" role="separator" tabIndex={0}
        aria-label="Resize preview" aria-orientation="vertical" aria-controls="regex-uri-preview"
        aria-valuemin={MIN_PREVIEW_WIDTH} aria-valuemax={Math.round(maxPreviewWidth)}
        aria-valuenow={Math.round(Math.min(maxPreviewWidth, previewWidth))}
        onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) {return}
            event.preventDefault()
            const divider = event.currentTarget
            resizeOffset.current = event.clientX - divider.parentElement.getBoundingClientRect().left
            divider.focus({ preventScroll: true })
            divider.setPointerCapture(event.pointerId)
        }}
        onPointerMove={resizeWithPointer} onPointerUp={resizeWithPointer}
        onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {return}
            event.preventDefault()
            const panel = event.currentTarget.parentElement
            const delta = event.key === 'ArrowLeft' ? 16 : -16
            resizePreview(panel.parentElement, panel.getBoundingClientRect().width + delta)
        }} />
    const details = selected && <RegexPreview key={JSON.stringify([selected.uri, selected.release])}
        item={selected} mobile={mobile} onClose={close} onAdd={add} onDownload={download} resizeHandle={resizeHandle} />

    return <div className={mobile ? 'regex-page regex-page-mobile' : 'regex-page'}>
        <RegexComposer key={composerKey} search={search} mobile={mobile} inputRef={inputRef} feedback={feedback} facetCache={facetCache}
            onRun={run} onCopy={copy} />
        <div className={`regex-workspace${!mobile && selected ? ' regex-with-details' : ''}`}
            style={{ '--regex-preview-width': `${previewWidth}px`, '--regex-preview-default': `${DEFAULT_PREVIEW_WIDTH}px` }}>
            <section className="regex-panel regex-results" aria-labelledby="regex-results-title" aria-busy={loading}>
                <header className="regex-results-head">
                    <div><h2 id="regex-results-title">Results</h2>
                        {visibleData && <span>{FORMAT.format(total)} indexed {total === 1 ? 'match' : 'matches'}</span>}
                    </div>
                    <Button variant="outlined" startIcon={<AddShoppingCartOutlined />}
                        disabled={loading || !active?.data?.total || addingAll} onClick={addAll}>Add all results to Cart</Button>
                </header>
                <div className="regex-result-body">
                    <div className="regex-result-scroll" ref={listRef}>
                        {total > 0 && <div className="regex-count-note"><InfoOutlined fontSize="small" />
                            Count is before duplicate URIs are collapsed. Each row shows the latest indexed release.
                        </div>}
                        {total > 0 && items.length > 0 ? <ul className="regex-list">
                                {items.map((item) => <li key={item.uri} className={item.uri === selectedUri ? 'regex-selected' : ''}>
                                    <button className="regex-result-link" type="button" aria-pressed={item.uri === selectedUri}
                                        disabled={loading} onClick={() => setSelection({ key: requestKey, uri: item.uri })}>
                                        <TypeIcon item={item} />
                                        <span><strong>{item.name}</strong><code>{item.uri}</code></span>
                                    </button>
                                    <div className="regex-row-meta">
                                        <span className="regex-tag">{item.directory ? 'Directory' : 'File'}</span>
                                        <span>{itemSize(item)}</span><span className="regex-row-release">Release {item.release ?? '—'}</span>
                                    </div>
                                    <div className="regex-row-actions">
                                        {!item.directory && <Tooltip title="Quick download"><span><IconButton size="small"
                                            aria-label={`Quick download ${item.name}`} disabled={loading} onClick={() => download(item)}><Download fontSize="small" /></IconButton></span></Tooltip>}
                                        <Tooltip title="Add to Cart"><span><IconButton size="small"
                                            aria-label={`Add ${item.name} to Cart`} disabled={loading} onClick={() => add(item)}><AddShoppingCartOutlined fontSize="small" /></IconButton></span></Tooltip>
                                    </div>
                                </li>)}
                        </ul> : total > 0 ? <p className="regex-no-page">No matching URIs on this page.</p>
                        : !loading && <div className="regex-empty">
                            {invalid ? <>
                                <WarningAmber /><h3>Search not run</h3><p>Fix the syntax highlighted in the composer and try again.</p>
                            </> : active?.error ? <>
                                <div className="regex-warning" role="alert"><WarningAmber />
                                    <div><strong>{active.error === 'timeout' ? 'Search timed out' : 'Search request failed'}</strong>
                                        <p>Atlas could not complete this search. Your pattern and options are unchanged.</p></div>
                                </div>
                                <Button variant="outlined" onClick={() => setAttempt((n) => n + 1)}>Retry search</Button>
                            </> : active?.data ? <>
                                <Search /><h3>No matching URIs</h3><p>{includeDirectories ? 'Try broadening the pattern.' : 'Try broadening the pattern or turning on Include directories.'}</p>
                                <Button variant="outlined" onClick={() => inputRef.current.focus()}>Edit pattern</Button>
                            </> : <>
                                <Code /><h3>Start with a URI pattern</h3><p>Choose an example or enter a regular expression to match archive URIs.</p>
                                <PatternExamples onExample={useExample} />
                            </>}
                        </div>}
                    </div>
                    {loading && spinnerKey === requestKey && <div className="regex-loading">
                        <div className="regex-loading-status" role="status">
                            <CircularProgress size={36} aria-label="Searching archive URIs" />
                            <strong>Searching archive URIs</strong><span>Archive searches can take 15 seconds or longer.</span>
                        </div>
                    </div>}
                </div>
                {total > 0 && <footer className="regex-pagination">
                    <div><Pagination count={pages} page={Math.min(page, pages)} size="small" shape="rounded" disabled={loading}
                        onChange={changePage} />
                    <span>{REGEX_PAGE_SIZE} per page</span></div>
                    <p>Browse up to {FORMAT.format(REGEX_HIT_LIMIT)} hits ({REGEX_HIT_LIMIT / REGEX_PAGE_SIZE} pages). Narrow your pattern to reach other matches.</p>
                </footer>}
            </section>
            {!mobile && details}
        </div>
        {mobile && <Drawer anchor="bottom" open={Boolean(selected)} onClose={close}>{details}</Drawer>}
    </div>
}

PatternExamples.propTypes = { onExample: PropTypes.func.isRequired }
RegexComposer.propTypes = {
    search: PropTypes.object.isRequired, mobile: PropTypes.bool.isRequired, onRun: PropTypes.func.isRequired,
    onCopy: PropTypes.func.isRequired, inputRef: PropTypes.object.isRequired, feedback: PropTypes.string.isRequired,
    facetCache: PropTypes.instanceOf(Map).isRequired,
}
TypeIcon.propTypes = { item: PropTypes.object.isRequired }
RegexPreview.propTypes = {
    item: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired,
    onAdd: PropTypes.func.isRequired, onDownload: PropTypes.func.isRequired, mobile: PropTypes.bool.isRequired,
    resizeHandle: PropTypes.node,
}
