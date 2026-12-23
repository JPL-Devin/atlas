import { test, expect } from '@playwright/test'

import {
    buildCartPayload,
    findBestProductForEye,
    getAvailableEyes,
    getAvailableGeometries,
    getGeometryDescription,
    getGroupQuery,
    getProductTypeMeta,
    getRecordGroupId,
    getSisCategoryDescription,
    groupAndDeduplicateProducts,
    normalizeGroupHits,
    parseM20FilenameTraits,
    splitFilenameByDiff,
    splitM20FilenameHighlight,
} from '../../src/core/recordGroups'
import { getVisibleViewTabs } from '../../src/pages/Record/viewTabs'

const makeHit = ({
    uri,
    fileName,
    productType = 'RAD',
    eye = 'left',
    kind = 'regular',
    size = 1024,
    releaseId = 5,
    related = { browse: { uri: `${uri}.png` } },
}) => ({
    _source: {
        uri,
        release_id_num: releaseId,
        archive: { size },
        gather: {
            common: {
                mission: 'mars_2020',
                product_type: productType,
                instrument: 'mastcam-z',
                kind,
            },
            pds_archive: {
                file_name: fileName,
                bundle_id: 'mars2020_mastcamz_ops_calibrated',
                related,
            },
            ancillary: {
                group_id: '466_0708310369_776_26_756_zcam_110',
                eye_type: eye,
            },
        },
    },
})

test('getRecordGroupId returns group_id only for mars_2020 records', () => {
    const m20 = {
        gather: {
            common: { mission: 'mars_2020' },
            ancillary: { group_id: '466_0708310369_776_26_756_zcam_110' },
        },
    }
    const msl = {
        gather: {
            common: { mission: 'msl' },
            ancillary: { group_id: 'some_msl_group' },
        },
    }
    const m20NoGroup = {
        gather: {
            common: { mission: 'mars_2020' },
            ancillary: {},
        },
    }

    expect(getRecordGroupId(m20)).toBe('466_0708310369_776_26_756_zcam_110')
    expect(getRecordGroupId(msl)).toBeNull()
    expect(getRecordGroupId(m20NoGroup)).toBeNull()
})

test('getGroupQuery filters by mars_2020 and group_id with minimal _source', () => {
    const dsl = getGroupQuery('466_0708310369_776_26_756_zcam_110')
    expect(dsl.query.bool.filter).toEqual([
        { term: { 'gather.common.mission': 'mars_2020' } },
        { term: { 'gather.ancillary.group_id': '466_0708310369_776_26_756_zcam_110' } },
    ])
    expect(dsl._source).toContain('uri')
    expect(dsl._source).toContain('gather.pds_archive.related')
    expect(dsl._source).not.toContain('pds4_label')
    expect(getGroupQuery('')).toBeNull()
})

test('getProductTypeMeta resolves M20 SIS categories and primary flags', () => {
    const rad = getProductTypeMeta('RAD')
    expect(rad.category).toBe('Radiometric')
    expect(rad.isPrimary).toBe(true)

    const xyz = getProductTypeMeta('XYZ')
    expect(xyz.category).toBe('XYZ')
    expect(xyz.isPrimary).toBe(true)

    const fdr = getProductTypeMeta('FDR')
    expect(fdr.category).toBe('FDR')
    expect(fdr.isPrimary).toBe(true)

    const unknown = getProductTypeMeta('QQQ')
    expect(unknown.category).toBe('Other')
    expect(unknown.isPrimary).toBe(false)

    expect(getGeometryDescription('raw')).toContain('Raw geometry')
    expect(getGeometryDescription('linearized')).toContain('Linearized')
})

test('parseM20FilenameTraits reads geometry, thumbnail flag, and SIS §19.3 sort key', () => {
    const raw = parseM20FilenameTraits(
        'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ02.IMG'
    )
    expect(raw.geometry).toBe('raw')
    expect(raw.isThumbnailFromName).toBe(false)
    expect(raw.sortKey).toBe('1100LMJ02'.slice(-8))

    const lin = parseM20FilenameTraits(
        'ZLF_0466_0708310369_776RASLN0260756ZCAM08486_1100LMJ03.IMG'
    )
    expect(lin.geometry).toBe('linearized')
    expect(lin.isThumbnailFromName).toBe(false)
    expect(lin.sortKey > raw.sortKey).toBe(true)

    const thumb = parseM20FilenameTraits(
        'ZLF_0466_0708310369_776EDR_T0260756ZCAM08486_1100LMJ01.IMG'
    )
    expect(thumb.isThumbnailFromName).toBe(true)

    expect(
        splitM20FilenameHighlight('ZLF_0466_0708310369_776RASLN0260756ZCAM08486_1100LMJ03.IMG')
    ).toEqual({
        prefix: 'ZLF_0466_0708310369_776',
        productType: 'RAS',
        geometry: 'L',
        thumbnail: 'N',
        suffix: '0260756ZCAM08486_1100LMJ03.IMG',
    })
    expect(splitM20FilenameHighlight('short_name.img')).toBeNull()
    expect(getSisCategoryDescription('Radiometric')).toContain('Radiometrically calibrated')
})

test('groupAndDeduplicateProducts collapses instances by SIS §19.3 and sorts by category', () => {
    const hits = [
        makeHit({
            uri: 'atlas:xyz',
            fileName: 'ZLF_0466_0708310369_776XYZLN0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'XYZ',
            eye: 'left',
        }),
        makeHit({
            uri: 'atlas:rad-v1',
            fileName: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'RAD',
            eye: 'left',
        }),
        makeHit({
            uri: 'atlas:rad-v2',
            fileName: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ02.IMG',
            productType: 'RAD',
            eye: 'left',
        }),
        makeHit({
            uri: 'atlas:rad-right',
            fileName: 'ZRF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ02.IMG',
            productType: 'RAD',
            eye: 'right',
        }),
        makeHit({
            uri: 'atlas:edr-thumb',
            fileName: 'ZLF_0466_0708310369_776EDR_T0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'EDR',
            eye: 'left',
            kind: 'thumbnail',
        }),
    ]

    const items = normalizeGroupHits(hits)
    expect(getAvailableEyes(items)).toEqual(['left', 'right'])
    expect(getAvailableGeometries(items)).toEqual(['raw', 'linearized'])

    const dedupedLeft = groupAndDeduplicateProducts(items, {
        eye: 'left',
        includeThumbnails: false,
    })
    // Radiometric comes before XYZ in SIS Table 17-2; RAD collapses v1+v2 to v2 and keeps both instances.
    expect(dedupedLeft.map((i) => [i.productType, i.uri, i.instanceCount])).toEqual([
        ['RAD', 'atlas:rad-v2', 2],
        ['XYZ', 'atlas:xyz', 1],
    ])
    expect(dedupedLeft[0].instances.map((inst) => inst.uri)).toEqual([
        'atlas:rad-v2',
        'atlas:rad-v1',
    ])

    // splitFilenameByDiff marks only the differing characters across sibling instances.
    const radPeers = dedupedLeft[0].instances.map((inst) => inst.filename)
    expect(splitFilenameByDiff(radPeers[0], radPeers)).toEqual([
        { text: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ0', diff: false },
        { text: '2', diff: true },
        { text: '.IMG', diff: false },
    ])

    // If the user is currently viewing v1, keep v1 as the representative.
    const viewingV1 = groupAndDeduplicateProducts(items, {
        eye: 'left',
        includeThumbnails: false,
        currentUri: 'atlas:rad-v1',
    })
    expect(viewingV1.find((i) => i.productType === 'RAD').uri).toBe('atlas:rad-v1')

    // Including thumbnails surfaces EDR first in SIS order.
    const withThumbs = groupAndDeduplicateProducts(items, {
        eye: 'left',
        includeThumbnails: true,
    })
    expect(withThumbs.map((i) => i.productType)).toEqual(['EDR', 'RAD', 'XYZ'])

    // When right & left eye tie on sortKey in the same bucket (e.g. missing eye_type), left eye wins.
    const monoStereoPair = normalizeGroupHits([
        makeHit({
            uri: 'atlas:fdr-right',
            fileName: 'ZRF_0466_0708310369_776FDR_N0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'FDR',
            eye: '',
        }),
        makeHit({
            uri: 'atlas:fdr-left',
            fileName: 'ZLF_0466_0708310369_776FDR_N0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'FDR',
            eye: '',
        }),
    ])
    const dedupedPair = groupAndDeduplicateProducts(monoStereoPair)
    expect(dedupedPair).toHaveLength(1)
    expect(dedupedPair[0].uri).toBe('atlas:fdr-left')
    expect(dedupedPair[0].instances.map((inst) => inst.uri)).toEqual([
        'atlas:fdr-left',
        'atlas:fdr-right',
    ])
})

test('findBestProductForEye picks matching productType and geometry in target eye', () => {
    const items = normalizeGroupHits([
        makeHit({
            uri: 'atlas:rad-left-raw',
            fileName: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'RAD',
            eye: 'left',
        }),
        makeHit({
            uri: 'atlas:rad-right-raw',
            fileName: 'ZRF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'RAD',
            eye: 'right',
        }),
        makeHit({
            uri: 'atlas:rad-right-lin',
            fileName: 'ZRF_0466_0708310369_776RADLN0260756ZCAM08486_1100LMJ01.IMG',
            productType: 'RAD',
            eye: 'right',
        }),
    ])
    const leftRaw = items.find((i) => i.uri === 'atlas:rad-left-raw')
    expect(findBestProductForEye(items, leftRaw, 'right').uri).toBe('atlas:rad-right-raw')
})

test('buildCartPayload preserves related files and populates related.src', () => {
    const [item] = normalizeGroupHits([
        makeHit({
            uri: 'atlas:rad-v2',
            fileName: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ02.IMG',
            size: 2048,
            releaseId: 7,
        }),
    ])
    expect(buildCartPayload(item)).toEqual({
        uri: 'atlas:rad-v2',
        release_id: 7,
        related: {
            browse: { uri: 'atlas:rad-v2.png' },
            src: { uri: 'atlas:rad-v2', size: 2048 },
        },
    })
})

test('normalizeGroupHits keeps newest release_id_num when duplicate URIs appear out of order', () => {
    const items = normalizeGroupHits([
        makeHit({
            uri: 'atlas:rad-dup',
            fileName: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ01.IMG',
            releaseId: 3,
        }),
        makeHit({
            uri: 'atlas:rad-dup',
            fileName: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ01.IMG',
            releaseId: 9,
        }),
        makeHit({
            uri: 'atlas:rad-dup',
            fileName: 'ZLF_0466_0708310369_776RAD_N0260756ZCAM08486_1100LMJ01.IMG',
            releaseId: 5,
        }),
    ])
    expect(items).toHaveLength(1)
    expect(items[0].releaseId).toBe(9)

    const query = getGroupQuery('466_0708310369_776_26_756_zcam_110')
    expect(query.sort).toEqual([{ release_id_num: 'desc' }])
    expect(query.collapse).toEqual({ field: 'uri' })
})

test('getVisibleViewTabs includes product group tab only when hasGroup is true', () => {
    const record = {}
    expect(getVisibleViewTabs(record)).toEqual(['overview', 'product label', 'atlas metadata'])
    expect(getVisibleViewTabs(record, { hasGroup: true })).toEqual([
        'overview',
        'product label',
        'atlas metadata',
        'product group',
    ])
})
