import { buildEnv } from './runtimeConfig'

const instances = {
    atlas: {
        appTitle: 'Atlas',
        presetPickerMode: 'advanced',
        presetPickerLabel: 'Select a filter preset',
        enableCart: true,
        enableArchiveExplorer: true,
        enableMap: true,
        enableAddFilters: true,
        enableAdvancedFilters: true,
        addFilterButtonVariant: 'contained',
        enableRecordCitation: false,
        defaultDownloadProduct: 'src',
        defaultSortField: 'gather.machine_learning.novelty.score',
        defaultSortDirection: 'desc',
        aboutTitle: 'Atlas',
        feedbackEmail: 'pds.img.help@jpl.nasa.gov',
        aboutDescription:
            'The Cartography and Imaging Sciences Node of the Planetary Data System provides a set of applications under the name, "Atlas". These applications allow users to explore, search, and download imaging and data products that have been collected from a variety NASA\'s planetary space missions. Through the use of these tools, users have access to petabytes of imaging data in one central location. This collection of data is updated periodically and is reported within the Latest News section of our home page.',
        defaultFilters: [
            '_text',
            'gather.common.mission',
            'gather.common.spacecraft',
            'gather.common.instrument',
            'gather.common.target',
            'gather.common.product_type',
            'gather.common.kind',
            'gather.time.start_time',
            'gather.flyby_missions.flight_day_number',
            'archive.bundle_id',
            'gather.machine_learning.classification.classifications.class',
            'gather.machine_learning.classification.classifications.confidence',
        ],
        defaultFilterValues: {},
        drawerOrder: 0,
        drawerLabel: 'Atlas',
        showInDrawer: true,
        baseUrl: '',
        indexName: 'atlas',
        dataEndpoint: '/data',
        searchEndpoint: '/search/atlas/_search',
        pitEndpoint: '/search/atlas/_pit',
        scrollEndpoint: '/search/_search/scroll',
        archiveEndpoint: '/search/atlas/_search',
    },
    raws: {
        appTitle: 'Planetary Raws',
        presetPickerMode: 'simple',
        presetPickerLabel: 'Select a mission preset',
        enableCart: false,
        enableArchiveExplorer: false,
        enableMap: false,
        enableAddFilters: true,
        enableAdvancedFilters: false,
        addFilterButtonVariant: 'text',
        enableRecordCitation: true,
        defaultDownloadProduct: 'browse',
        defaultSortField: 'gather.time.start_time',
        defaultSortDirection: 'desc',
        aboutTitle: 'Planetary Raws',
        feedbackEmail: 'pds.img.help@jpl.nasa.gov',
        aboutDescription:
            'Planetary Raws provides access to raw imaging data from NASA planetary missions.',
        defaultFilters: [
            '_text',
            'gather.common.mission',
            'gather.common.spacecraft',
            'gather.common.instrument',
            'gather.common.target',
            'gather.common.product_type',
            'gather.common.kind',
            'gather.time.start_time',
            'archive.bundle_id',
        ],
        defaultFilterValues: {
            'gather.common.product_type': { exclude: ['Movie Frame'] },
        },
        drawerOrder: 1,
        drawerLabel: 'Planetary Raws',
        // Temporarily hidden from other instances' navigation drawers. Set to true to re-enable.
        showInDrawer: false,
        baseUrl: '',
        indexName: 'raws-test',
        dataEndpoint: '/data',
        searchEndpoint: '/search/raws-test/_search',
        pitEndpoint: '/search/raws-test/_pit',
        scrollEndpoint: '/search/_search/scroll',
        archiveEndpoint: '/search/raws-test/_search',
        // Raws top-level `uri` is the product URN; gather.uri is the urn:raws file URI that
        // records, links and the data endpoint use.
        esPaths: {
            source: ['gather', 'uri'],
            uri: ['gather', 'uri'],
        },
    },
}

export const getAppInstanceKey = () => {
    let appInstance = 'atlas'
    if (typeof window !== 'undefined' && window.APP_CONFIG && window.APP_CONFIG.APP_INSTANCE)
        appInstance = window.APP_CONFIG.APP_INSTANCE
    else if (buildEnv.REACT_APP_APP_INSTANCE) appInstance = buildEnv.REACT_APP_APP_INSTANCE
    return instances[appInstance] ? appInstance : 'atlas'
}

export const getAppConfig = () => instances[getAppInstanceKey()] || instances.atlas

export const getAllInstances = () => instances
