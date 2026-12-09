import fileSaver from 'file-saver'
import { downloadFilename } from './archiveLayout'

export const createExportFiles = (method, timestamp, extension, header = '', save = fileSaver.saveAs, limit = 500000) => {
    let rows = []
    let parts = 0
    const filename = downloadFilename(method, timestamp, extension)
    const flush = () => {
        if (!rows.length) {return}
        const nextPart = parts + 1
        const name = nextPart === 1 ? filename : downloadFilename(method, `${timestamp}_part${nextPart}`, extension)
        save(new Blob([header, rows.join('')], { type: 'text/plain;charset=utf-8' }), name, { autoBom: false })
        parts = nextPart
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
    }
}
