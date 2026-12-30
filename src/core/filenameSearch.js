export const buildWildcardPattern = (input) => {
    const withLeading = input.startsWith('*') ? input : `*${input}`
    return withLeading.endsWith('*') ? withLeading : `${withLeading}*`
}

export const buildFilenameQueryClause = (input, { field = 'uri' } = {}) => ({
    wildcard: {
        [field]: {
            value: buildWildcardPattern(input),
            case_insensitive: true,
        },
    },
})
