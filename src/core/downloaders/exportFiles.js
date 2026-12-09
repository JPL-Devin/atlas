import fileSaver from 'file-saver'
import { downloadFilename } from './archiveLayout'

export const createExportFiles = (method, timestamp, extension, header = '', save = fileSaver.saveAs, limit = 500000) => {
    let rows = []
    let parts = 0
    const filename = downloadFilename(method, timestamp, extension)
    const flush = () => {
        if (!rows.length) {return}
        parts++
        const name = parts === 1 ? filename : downloadFilename(method, `${timestamp}_part${parts}`, extension)
        save(new Blob([header, rows.join('')], { type: 'text/plain;charset=utf-8' }), name, { autoBom: false })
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
    }
}
