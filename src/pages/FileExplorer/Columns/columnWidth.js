import { getIn, getFilename, abbreviateNumber } from '../../../core/utils'
import { getShortDisplayName } from '../../../core/constants'

export const INITIAL_COLUMN_WIDTH = 220
export const MIN_COLUMN_WIDTH = 220
export const VOLUME_COLUMN_WIDTH = 230
export const MIN_VOLUME_COLUMN_WIDTH = 230

export const BODY_FONT = "14px 'PublicSans', sans-serif"
export const DIRECTORY_HEADER_FONT = "12px 'PublicSans', sans-serif"
export const VOLUME_HEADER_FONT = "700 15px 'PublicSans', sans-serif"

// Horizontal chrome per row/header (margins, padding, icons, 48px large IconButtons, 14px scrollbar, buffer)
const FILTER_ROW_CHROME = 92
const VOLUME_ROW_CHROME = 132
const DIRECTORY_FILE_ROW_CHROME = 174
const DIRECTORY_FOLDER_ROW_CHROME = 126
const DIRECTORY_HEADER_CHROME = 132
const VOLUME_HEADER_CHROME = 158
const FILTER_HEADER_CHROME = 32

let cachedMeasureContext = null

function getMeasureContext() {
    if (cachedMeasureContext !== null) {return cachedMeasureContext}
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
        cachedMeasureContext = false
        return cachedMeasureContext
    }
    const canvas = document.createElement('canvas')
    cachedMeasureContext =
        canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') || false : false
    return cachedMeasureContext
}

export function createTextMeasurer(defaultFont = BODY_FONT) {
    const ctx = getMeasureContext()
    if (ctx) {
        return (text, font = defaultFont) => {
            if (!text) {return 0}
            ctx.font = font
            return Math.ceil(ctx.measureText(String(text)).width)
        }
    }
    return (text) => (text ? Math.ceil(String(text).length * 9.5) : 0)
}

function getVolumeHeaderText(content, pdsStandard) {
    if (!content || content.length === 0) {
        return pdsStandard === 'pds3' ? 'Volumes' : 'Bundles'
    }
    const hasBundles = content.some((item) => item.type === 'bundle')
    const hasVolumes = content.some((item) => item.type === 'volume' || !item.type)
    if (hasBundles && hasVolumes) {return 'Bundles / Volumes'}
    if (hasBundles) {return 'Bundles (PDS4)'}
    return 'Volumes (PDS3)'
}

function measureWidestCandidate(candidates, measureText, font) {
    if (candidates.length === 0) {return 0}

    let itemsToMeasure = candidates
    if (candidates.length > 500) {
        let maxLen = 0
        for (let i = 0; i < candidates.length; i++) {
            const len = candidates[i].text.length
            if (len > maxLen) {maxLen = len}
        }
        const threshold = Math.floor(maxLen * 0.6)
        itemsToMeasure = candidates.filter((item) => item.text.length >= threshold)
    }

    let widest = 0
    for (let i = 0; i < itemsToMeasure.length; i++) {
        const item = itemsToMeasure[i]
        const textWidth = measureText(item.text, font)
        const extraWidth = item.extraText ? measureText(item.extraText, font) : 0
        const totalWidth = textWidth + extraWidth + item.chrome
        if (totalWidth > widest) {widest = totalWidth}
    }
    return widest
}

/**
 * Computes the pixel width for an Archive Explorer column so filenames and
 * headers fit without truncation alongside icons, action buttons, and scrollbar.
 */
export function computeColumnWidth({
    type,
    content,
    prevNames,
    prevActiveKey,
    displayName,
    pdsStandard,
    measureText = createTextMeasurer(),
}) {
    const minWidth = type === 'volume' ? MIN_VOLUME_COLUMN_WIDTH : MIN_COLUMN_WIDTH
    if (!Array.isArray(content)) {return minWidth}

    let bestWidth = minWidth

    if (type === 'filter') {
        if (displayName) {
            bestWidth = Math.max(
                bestWidth,
                measureText(displayName, VOLUME_HEADER_FONT) + FILTER_HEADER_CHROME
            )
        }
        const candidates = content.map((item) => ({
            text: getShortDisplayName(getIn(item, 'key', '')),
            extraText: abbreviateNumber(getIn(item, 'doc_count', 0)),
            chrome: FILTER_ROW_CHROME,
        }))
        bestWidth = Math.max(bestWidth, measureWidestCandidate(candidates, measureText, BODY_FONT))
        return Math.ceil(bestWidth)
    }

    if (type === 'volume') {
        const headerText = getVolumeHeaderText(content, pdsStandard)
        bestWidth = Math.max(
            bestWidth,
            measureText(headerText, VOLUME_HEADER_FONT) + VOLUME_HEADER_CHROME
        )
        const candidates = content.map((item) => ({
            text: getFilename(getIn(item, 'key', '')),
            chrome: VOLUME_ROW_CHROME,
        }))
        bestWidth = Math.max(bestWidth, measureWidestCandidate(candidates, measureText, BODY_FONT))
        return Math.ceil(bestWidth)
    }

    // Directory column
    const headerText =
        prevNames && prevNames.length > 0
            ? prevNames.map((n) => n.title).join('/')
            : prevActiveKey || ''
    if (headerText) {
        bestWidth = Math.max(
            bestWidth,
            measureText(headerText, DIRECTORY_HEADER_FONT) + DIRECTORY_HEADER_CHROME
        )
    }

    const collapsedItemText =
        prevNames && prevNames.length > 0 ? prevNames.map((n) => n.name).join('/') : null

    const candidates = content.map((item) => {
        const name = collapsedItemText ?? getIn(item, '_source.archive.name', getIn(item, 'key', ''))
        const isFile = getIn(item, '_source.archive.fs_type') === 'file'
        return {
            text: String(name ?? ''),
            chrome: isFile ? DIRECTORY_FILE_ROW_CHROME : DIRECTORY_FOLDER_ROW_CHROME,
        }
    })
    bestWidth = Math.max(bestWidth, measureWidestCandidate(candidates, measureText, BODY_FONT))
    return Math.ceil(bestWidth)
}
