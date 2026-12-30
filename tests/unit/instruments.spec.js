import { test, expect } from '@playwright/test'

import {
    getInstrumentInfo,
    getInstrumentInfos,
    getInstrumentsForRecord,
} from '../../src/core/blurbs'
import { getSharedMissionKey } from '../../src/config/recordDetail'
import instrumentsConfig from '../../src/config/instruments.json'

test.describe('the instruments registry', () => {
    test('every mission entry has required fields and unique keys within its mission', () => {
        const missionKeys = Object.keys(instrumentsConfig.missions)
        expect(missionKeys.length).toBeGreaterThanOrEqual(23)

        missionKeys.forEach((mission) => {
            const entries = instrumentsConfig.missions[mission]
            expect(Array.isArray(entries), mission).toBe(true)
            expect(entries.length, mission).toBeGreaterThan(0)

            const seenIds = new Set()
            const seenKeys = new Set()
            entries.forEach((entry) => {
                expect(entry.id, `${mission}`).toBeTruthy()
                expect(seenIds.has(entry.id), `${mission}:${entry.id}`).toBe(false)
                seenIds.add(entry.id)

                expect(entry.name, `${mission}:${entry.id}`).toBeTruthy()
                expect(entry.fullName, `${mission}:${entry.id}`).toBeTruthy()
                expect(entry.type, `${mission}:${entry.id}`).toBeTruthy()
                expect(entry.blurb, `${mission}:${entry.id}`).toBeTruthy()
                expect(Array.isArray(entry.keys) && entry.keys.length > 0, `${mission}:${entry.id}`).toBe(
                    true
                )

                entry.keys.forEach((key) => {
                    const upper = String(key).toUpperCase()
                    expect(seenKeys.has(upper), `${mission}:${key}`).toBe(false)
                    seenKeys.add(upper)
                })
            })
        })
    })
})

test.describe('getInstrumentInfo', () => {
    test('resolves mission-scoped keys case-insensitively with variant notes', () => {
        const mcz = getInstrumentInfo('mars_2020', 'MCZ_LEFT')
        expect(mcz).not.toBe(null)
        expect(mcz.name).toBe('Mastcam-Z')
        expect(mcz.variantNote).toBe('Left eye')
        expect(mcz.blurb).toMatch(/Perseverance/i)

        const mdisLower = getInstrumentInfo('mess', 'mdis')
        expect(mdisLower).not.toBe(null)
        expect(mdisLower.name).toBe('MDIS')

        const lampLower = getInstrumentInfo('lro', 'lamp')
        expect(lampLower).not.toBe(null)
        expect(lampLower.name).toBe('LAMP')

        const lroc = getInstrumentInfo('lro', 'LROC')
        expect(lroc).not.toBe(null)
        expect(lroc.fullName).toBe('Lunar Reconnaissance Orbiter Camera')

        const sru = getInstrumentInfo('juno', 'SRU')
        expect(sru).not.toBe(null)
        expect(sru.fullName).toBe('Juno Stellar Reference Unit')

        const casNac = getInstrumentInfo('cas', 'ISSNA')
        expect(casNac).not.toBe(null)
        expect(casNac.id).toBe('issna')

        const casWac = getInstrumentInfo('cas', 'ISSWA')
        expect(casWac).not.toBe(null)
        expect(casWac.id).toBe('isswa')

        expect(getInstrumentInfo('msl', 'MAST_RIGHT')?.pdsLid).toBe(
            'urn:nasa:pds:context:instrument:mast_right.msl'
        )
        expect(getInstrumentInfo('mess', 'MDIS-WAC')?.pdsLid).toBe(
            'urn:nasa:pds:context:instrument:mdis-wac.mess'
        )
        expect(getInstrumentInfo('clem', 'B-STAR')?.pdsLid).toBe(
            'urn:nasa:pds:context:instrument:clem1.b-star'
        )
        expect(getInstrumentInfo('scalpss', 'SFL2')?.pdsLid).toBe(
            'urn:nasa:pds:context:instrument:clps_to_19d_bgl.scalpss.sfl2'
        )
        expect(getInstrumentInfo('scalpss', 'LFL1')?.pdsLid).toBe(
            'urn:nasa:pds:context:instrument:clps_to_19d_bgl.scalpss.lfl1'
        )

        const navById = getInstrumentInfo('mars_2020', 'navcam')
        expect(navById).not.toBe(null)
        expect(navById.name).toBe('Navcam')
    })

    test('works with Raws shared mission keys', () => {
        const idc = getInstrumentInfo(getSharedMissionKey('insight', 'raws'), 'IDC')
        expect(idc?.name).toBe('IDC')
        const iss = getInstrumentInfo(getSharedMissionKey('cassini', 'raws'), 'ISS')
        expect(iss?.name).toBe('ISS')
    })

    test('returns null for unknown missions or keys', () => {
        expect(getInstrumentInfo('unknown_mission', 'HIRISE')).toBe(null)
        expect(getInstrumentInfo('mro', 'NONEXISTENT')).toBe(null)
        expect(getInstrumentInfo(null, 'HIRISE')).toBe(null)
    })
})

test.describe('getInstrumentInfos', () => {
    test('returns all matching missions for colliding keys when no mission filter is active', () => {
        const ssiMatches = getInstrumentInfos('SSI')
        expect(ssiMatches.map((m) => m.mission).sort()).toEqual(['go', 'phx'])

        const nirMatches = getInstrumentInfos('NIR')
        expect(nirMatches.map((m) => m.mission).sort()).toEqual(['clem', 'lcro'])

        const navMatches = getInstrumentInfos('NAVCAM_LEFT')
        expect(navMatches.map((m) => m.mission).sort()).toEqual(['mars_2020', 'msl'])
    })

    test('narrows colliding keys when active missions are provided', () => {
        const phxSsi = getInstrumentInfos('SSI', ['phx'])
        expect(phxSsi.length).toBe(1)
        expect(phxSsi[0].mission).toBe('phx')
        expect(phxSsi[0].fullName).toMatch(/Surface Stereoscopic Imager/i)

        const goSsi = getInstrumentInfos('SSI', ['go'])
        expect(goSsi.length).toBe(1)
        expect(goSsi[0].mission).toBe('go')
        expect(goSsi[0].fullName).toMatch(/Solid-State Imaging/i)
    })

    test('resolves unique keys directly without a mission filter', () => {
        const hirise = getInstrumentInfos('HIRISE')
        expect(hirise.length).toBe(1)
        expect(hirise[0].mission).toBe('mro')
        expect(hirise[0].name).toBe('HiRISE')
    })
})

test.describe('getInstrumentsForRecord', () => {
    test('deduplicates multiple keys belonging to the same instrument', () => {
        const resolved = getInstrumentsForRecord('mars_2020', ['MCZ_LEFT', 'MCZ_RIGHT'])
        expect(resolved.length).toBe(1)
        expect(resolved[0].id).toBe('mastcamz')
    })
})
