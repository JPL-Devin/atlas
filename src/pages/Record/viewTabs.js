import { ES_PATHS } from '../../core/constants'
import { getIn } from '../../core/utils'

// Tab order for the record view; `condition` gates a tab on the record's data.
export const VIEW_TABS = [
    { id: 'overview' },
    { id: 'product label' },
    { id: 'atlas metadata' },
    { id: 'product group', condition: 'group' },
    { id: 'ml classification', condition: ES_PATHS.ml_classification_related },
]

export const getVisibleViewTabs = (recordData, options = {}) =>
    VIEW_TABS.filter((tab) => {
        if (tab.condition == null) {
            return true
        }
        if (tab.condition === 'group') {
            return Boolean(options.hasGroup)
        }
        return getIn(recordData, tab.condition) != null
    }).map((tab) => tab.id)
