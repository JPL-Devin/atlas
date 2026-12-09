import fileSaver from 'file-saver'
import { downloadFilename } from './archiveLayout'

export const createExportFiles = (method, timestamp, extension, header = '', save = fileSaver.saveAs, limit = 500000) => {
    let rows = []
    let parts = 0
    let savedRows = 0
    let savedBytes = 0
    const filename = downloadFilename(method, timestamp, extension)
    const flush = () => {
        if (!rows.length) {return}
        const nextPart = parts + 1
        const name = nextPart === 1 ? filename : downloadFilename(method, `${timestamp}_part${nextPart}`, extension)
        const blob = new Blob([header, rows.join('')], { type: 'text/plain;charset=utf-8' })
        save(blob, name, { autoBom: false })
        parts = nextPart
        savedRows += rows.length
        savedBytes += blob.size
        rows = []
    }
    return {
        append(row) {
            rows.push(row)
            if (rows.length === limit) {flush()}
        },
        finish() {
            flush()
            return parts ? filename : null
        },
        savedFilename: () => parts ? filename : null,
        stats: () => ({ written: savedRows, savedBytes }),
    }
}
