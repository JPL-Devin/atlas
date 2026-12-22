import React, { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { useDispatch } from 'react-redux'
import { useHref, useLocation, useNavigate } from 'react-router-dom'
import { DraggableCore } from 'react-draggable'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Drawer from '@mui/material/Drawer'
import FormControlLabel from '@mui/material/FormControlLabel'
import IconButton from '@mui/material/IconButton'
import Pagination from '@mui/material/Pagination'
import Switch from '@mui/material/Switch'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import AddShoppingCartOutlined from '@mui/icons-material/AddShoppingCartOutlined'
import Check from '@mui/icons-material/Check'
import Close from '@mui/icons-material/Close'
import Code from '@mui/icons-material/Code'
import Download from '@mui/icons-material/Download'
import FolderOutlined from '@mui/icons-material/FolderOutlined'
import HelpOutline from '@mui/icons-material/HelpOutline'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import Link from '@mui/icons-material/Link'
import Search from '@mui/icons-material/Search'
import WarningAmber from '@mui/icons-material/WarningAmber'

import ArchivePreview from '../../components/ArchivePreview/ArchivePreview'
import useArchiveRelated from '../../components/ArchivePreview/useArchiveRelated'
import { recordClickHandlers } from '../../components/ContextMenu/ContextMenu'
import { FileTypeIcon } from '../../components/ProductIcons/ProductIcons'
import { ES_PATHS } from '../../core/constants'
import { streamDownloadFile } from '../../core/downloaders/ZipStream'
import {
    REGEX_HIT_LIMIT,
    REGEX_PAGE_SIZE,
    readRegexSearch,
    regexSearchPath,
    validateRegexPattern,
} from '../../core/regexSearch'
import { addToCart, queryFilexRegex } from '../../core/redux/actions/actions'
import { copyToClipboard, getFilename, getIn, getPDSUrl, humanFileSize } from '../../core/utils'
import './RegexSearch.css'

const EXAMPLES = [
    { title: 'XML labels', pattern: '.*[.]xml' },
    { title: 'Document directories', pattern: '.*/document', includeDirectories: true },
    { title: 'IMG files', pattern: '.*[.]IMG' },
]
const FORMAT = new Intl.NumberFormat('en-US')
const DOCS = 'https://www.elastic.co/guide/en/elasticsearch/reference/7.10/regexp-syntax.html'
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

function RegexComposer({ search, onRun, onHelp, onCopy, inputRef, feedback }) {
    const [pattern, setPattern] = useState(search.pattern)
    const [caseSensitive, setCaseSensitive] = useState(search.caseSensitive)
    const [includeDirectories, setIncludeDirectories] = useState(search.includeDirectories)
    const highlights = useRef(null)
    const warning = validateRegexPattern(pattern)
    const scopeLabel = search.fromCart ? 'Reopened from Cart' : 'Opened from Archive Explorer'

    return <form className="regex-panel regex-composer" onSubmit={(event) => {
        event.preventDefault()
        if (!warning) {onRun({ pattern, caseSensitive, includeDirectories })}
    }}>
        <div className="regex-composer-head">
            <label htmlFor="regex-pattern">URI pattern <span>Lucene regex</span></label>
            <div className="regex-header-actions">
                <Button variant="outlined" startIcon={<Link />} onClick={onCopy}>Copy search link</Button>
                <Button variant="outlined" startIcon={<HelpOutline />} onClick={onHelp}>Regex help</Button>
            </div>
        </div>
        <div className="regex-editor-row">
            <div className={`regex-editor${warning ? ' regex-editor-invalid' : ''}`}>
                <Code fontSize="small" />
                <div className="regex-editor-input">
                    <div ref={highlights} className="regex-highlight" aria-hidden="true">
                        {pattern.split(/(\\.|\[[^\]]*\]|[.*+?{}()|<>~&@]+)/g).map((token, index) =>
                            index % 2 ? <mark key={index}>{token}</mark> : token)}
                    </div>
                    <input ref={inputRef} id="regex-pattern" value={pattern} autoComplete="off" spellCheck={false}
                        placeholder="e.g. .*[.]IMG" aria-invalid={Boolean(warning)} aria-describedby="regex-validation"
                        onChange={(event) => setPattern(event.target.value)}
                        onScroll={(event) => { highlights.current.style.transform = `translateX(-${event.currentTarget.scrollLeft}px)` }}
                    />
                </div>
            </div>
            <Button className="regex-run" type="submit" variant="contained" disableElevation
                startIcon={<Search />} disabled={Boolean(warning) || !pattern.trim()}>Run search</Button>
        </div>
        <div id="regex-validation" className={warning ? 'regex-warning' : 'regex-validation'} aria-live="polite">
            {warning ? <><WarningAmber fontSize="small" /> <strong>Invalid pattern.</strong> {warning}</>
                : pattern.trim() ? <><Check fontSize="small" /> Basic syntax check passed · Atlas validates on search</>
                    : 'Enter a pattern to match the entire Atlas URI.'}
        </div>
        <div className="regex-options">
            {(search.scope || search.fromCart) && <div className="regex-scope">
                <FolderOutlined fontSize="small" /> <strong>{scopeLabel}</strong>
                {search.scope && <code title="Starting location. The pattern determines what matches.">{search.scope}</code>}
            </div>}
            <div className="regex-toggles">
                <FormControlLabel control={<Switch size="small" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />} label="Case sensitive" />
                <FormControlLabel control={<Switch size="small" checked={includeDirectories} onChange={(e) => setIncludeDirectories(e.target.checked)} />} label="Include directories" />
            </div>
        </div>
        <div className="regex-header-status" role="status">{feedback}</div>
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
    const resultsRef = useRef(null)
    const resizeRef = useRef(null)
    const [previewWidth, setPreviewWidth] = useState(DEFAULT_PREVIEW_WIDTH)
    const [attempt, setAttempt] = useState(0)
    const [response, setResponse] = useState(null)
    const [spinnerKey, setSpinnerKey] = useState(null)
    const [selection, setSelection] = useState(null)
    const [help, setHelp] = useState(false)
    const [feedback, setFeedback] = useState('')
    const [addingAll, setAddingAll] = useState(false)
    const theme = useTheme()
    const mobile = useMediaQuery(theme.breakpoints.down('md'))
    const href = useHref(regexSearchPath(search))

    const { pattern, caseSensitive, includeDirectories, page, scope } = search
    const composerKey = JSON.stringify([pattern, caseSensitive, includeDirectories, scope, search.fromCart])
    const requestKey = JSON.stringify([pattern, caseSensitive, includeDirectories, page, attempt])
    const invalid = Boolean(validateRegexPattern(pattern))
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
    useEffect(() => {
        if (!hasQuery) {return}
        const controller = new AbortController()
        const timer = setTimeout(() => setSpinnerKey(requestKey), 350)
        dispatch(queryFilexRegex(pattern, page - 1, {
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
        setAttempt((n) => n + 1)
        if (path !== location.pathname + location.search) {navigate(path)}
    }
    const useExample = (example) => {
        setHelp(false)
        run({ pattern: example.pattern, includeDirectories: Boolean(example.includeDirectories) })
    }
    const changePage = (_, next) => {
        resultsRef.current.scrollIntoView({ block: 'start' })
        navigate(regexSearchPath({ ...search, page: next }))
    }
    const copy = async () => {
        const copied = await copyToClipboard(new URL(href, window.location.href).href)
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
            await dispatch(addToCart('regex', { total: active.data.total, query: active.data.query, scope }))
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
    const resizePreview = (delta) => {
        const panel = resizeRef.current.parentElement
        const maxWidth = Math.max(DEFAULT_PREVIEW_WIDTH, panel.parentElement.clientWidth / 2)
        const width = panel.getBoundingClientRect().width
        setPreviewWidth(Math.max(MIN_PREVIEW_WIDTH, Math.min(maxWidth, width + delta)))
    }
    const resizeHandle = !mobile && (
        <DraggableCore nodeRef={resizeRef} onDrag={(_, { deltaX }) => {
            if (deltaX) {resizePreview(-deltaX)}
        }}>
            <div ref={resizeRef} className="regex-preview-divider" role="separator" tabIndex={0}
                aria-label="Resize preview" aria-orientation="vertical" aria-controls="regex-uri-preview"
                aria-valuemin={MIN_PREVIEW_WIDTH} aria-valuemax={Math.round(maxPreviewWidth)}
                aria-valuenow={Math.round(Math.min(maxPreviewWidth, previewWidth))}
                onKeyDown={(event) => {
                    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {return}
                    event.preventDefault()
                    resizePreview(event.key === 'ArrowLeft' ? 16 : -16)
                }} />
        </DraggableCore>
    )
    const details = selected && <RegexPreview key={JSON.stringify([selected.uri, selected.release])}
        item={selected} mobile={mobile} onClose={close} onAdd={add} onDownload={download} resizeHandle={resizeHandle} />

    return <div className="regex-page">
        <RegexComposer key={composerKey} search={search} inputRef={inputRef} feedback={feedback}
            onRun={run} onCopy={copy} onHelp={() => setHelp(true)} />
        <div className={`regex-workspace${!mobile && selected ? ' regex-with-details' : ''}`}
            style={{ '--regex-preview-width': `${previewWidth}px`, '--regex-preview-default': `${DEFAULT_PREVIEW_WIDTH}px` }}>
            <section ref={resultsRef} className="regex-panel regex-results" aria-labelledby="regex-results-title" aria-busy={loading}>
                <header className="regex-results-head">
                    <div><h2 id="regex-results-title">Results</h2>
                        {visibleData && <span>{FORMAT.format(total)} indexed {total === 1 ? 'match' : 'matches'}</span>}
                    </div>
                    <Button variant="outlined" startIcon={<AddShoppingCartOutlined />}
                        disabled={loading || !active?.data?.total || addingAll} onClick={addAll}>Add all results to Cart</Button>
                </header>
                <div className="regex-result-body">
                    {visibleData && total > 0 ? <>
                        <div className="regex-count-note"><InfoOutlined fontSize="small" />
                            Count is before duplicate URIs are collapsed. Each row shows the latest indexed release.
                        </div>
                        {items.length > 0 ? <ul className="regex-list">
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
                        </ul> : <p className="regex-no-page">No matching URIs on this page.</p>}
                        <footer className="regex-pagination">
                            <div><Pagination count={pages} page={Math.min(page, pages)} size="small" shape="rounded" disabled={loading}
                                onChange={changePage} />
                            <span>{REGEX_PAGE_SIZE} per page</span></div>
                            <p>Browse up to {FORMAT.format(REGEX_HIT_LIMIT)} hits ({REGEX_HIT_LIMIT / REGEX_PAGE_SIZE} pages). Narrow your pattern to reach other matches.</p>
                        </footer>
                    </> : !loading && <div className="regex-empty">
                        {invalid ? <>
                            <WarningAmber /><h3>Search not run</h3><p>Fix the syntax highlighted in the composer and try again.</p>
                        </> : active?.error ? <>
                            <div className="regex-warning" role="alert"><WarningAmber />
                                <div><strong>{active.error === 'timeout' ? 'Search timed out' : 'Search request failed'}</strong>
                                    <p>Atlas could not complete this search. Your pattern and options are unchanged.</p></div>
                            </div>
                            <Button variant="outlined" onClick={() => setAttempt((n) => n + 1)}>Retry search</Button>
                        </> : active?.data ? <>
                            <Search /><h3>No matching URIs</h3><p>Try broadening the pattern or turning on Include directories.</p>
                            <Button variant="outlined" onClick={() => inputRef.current.focus()}>Edit pattern</Button>
                        </> : <>
                            <Code /><h3>Start with a URI pattern</h3><p>Choose an example or enter a regular expression to match archive URIs.</p>
                            <PatternExamples onExample={useExample} />
                        </>}
                    </div>}
                    {loading && spinnerKey === requestKey && <div className="regex-loading">
                        <div className="regex-loading-status" role="status">
                            <CircularProgress size={36} aria-label="Searching archive URIs" />
                            <strong>Searching archive URIs</strong><span>Archive searches can take 15 seconds or longer.</span>
                        </div>
                    </div>}
                </div>
            </section>
            {!mobile && details}
        </div>
        {mobile && <Drawer anchor="bottom" open={Boolean(selected)} onClose={close}>{details}</Drawer>}
        <Dialog className="regex-help-dialog" open={help} onClose={() => setHelp(false)} fullWidth maxWidth="sm" aria-labelledby="regex-help-title">
            <DialogTitle className="regex-help-heading"><span id="regex-help-title">Regex help</span>
                <IconButton aria-label="Close regex help" onClick={() => setHelp(false)}><Close /></IconButton>
            </DialogTitle>
            <DialogContent>
                <p>Lucene matches the entire <code>uri</code> field. Use <code>.*</code> to match any prefix or suffix; start and end anchors are not supported.</p>
                <p>An Atlas archive URI looks like <code>atlas:pds4:mars_2020:perseverance:/bundle/path</code>.</p>
                <p><a href={DOCS} target="_blank" rel="noreferrer">Lucene regular expression syntax</a></p>
                <PatternExamples onExample={useExample} />
            </DialogContent>
        </Dialog>
    </div>
}

PatternExamples.propTypes = { onExample: PropTypes.func.isRequired }
RegexComposer.propTypes = {
    search: PropTypes.object.isRequired, onRun: PropTypes.func.isRequired, onHelp: PropTypes.func.isRequired,
    onCopy: PropTypes.func.isRequired, inputRef: PropTypes.object.isRequired, feedback: PropTypes.string.isRequired,
}
TypeIcon.propTypes = { item: PropTypes.object.isRequired }
RegexPreview.propTypes = {
    item: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired,
    onAdd: PropTypes.func.isRequired, onDownload: PropTypes.func.isRequired, mobile: PropTypes.bool.isRequired,
    resizeHandle: PropTypes.node,
}
