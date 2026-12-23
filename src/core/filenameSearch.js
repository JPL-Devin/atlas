export const FILENAME_REGEX_PARAM_SUFFIX = '_regex'

export const buildWildcardPattern = (input) => {
    const withLeading = input.startsWith('*') ? input : `*${input}`
    return withLeading.endsWith('*') ? withLeading : `${withLeading}*`
}

export const buildFilenameQueryClause = (input, { regex = false, field = 'uri' } = {}) => {
    if (regex) {
        return {
            regexp: {
                [field]: {
                    value: `.*${input}.*`,
                    case_insensitive: true,
                },
            },
        }
    }
    return {
        wildcard: {
            [field]: {
                value: buildWildcardPattern(input),
                case_insensitive: true,
            },
        },
    }
}
