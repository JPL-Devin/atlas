const csvField = (value) => {
    const text = String(value ?? '')
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
}

export const csvRow = (...fields) => fields.map(csvField).join(',') + '\r\n'
