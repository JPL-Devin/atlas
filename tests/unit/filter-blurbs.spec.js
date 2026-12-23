import { test, expect } from '@playwright/test'
import missionsConfig from '../../src/config/missions.json' with { type: 'json' }
import spacecraftConfig from '../../src/config/spacecraft.json' with { type: 'json' }
import productTypesConfig from '../../src/config/productTypes.json' with { type: 'json' }
import kindsConfig from '../../src/config/kinds.json' with { type: 'json' }
import objectTypesConfig from '../../src/config/objectTypes.json' with { type: 'json' }
import targetsConfig from '../../src/config/targets.json' with { type: 'json' }
import {
    getMissionBlurb,
    getSpacecraftBlurb,
    getProductTypeBlurbs,
    getTargetBlurbs,
    getFilterBlurbInfos,
} from '../../src/core/blurbs.js'

test.describe('filterBlurbs registry', () => {
    test('every mission, spacecraft, kind, objectType, target, and productType entry has required fields', () => {
        Object.entries(missionsConfig).forEach(([key, entry]) => {
            expect(entry.name, `mission ${key} name`).toBeTruthy()
            expect(entry.blurb, `mission ${key} blurb`).toBeTruthy()
        })

        Object.entries(spacecraftConfig).forEach(([key, entry]) => {
            expect(entry.name, `spacecraft ${key} name`).toBeTruthy()
            expect(entry.mission, `spacecraft ${key} mission`).toBeTruthy()
            expect(entry.blurb, `spacecraft ${key} blurb`).toBeTruthy()
        })

        ;[
            ['kinds', kindsConfig],
            ['objectTypes', objectTypesConfig],
            ['targets', targetsConfig],
        ].forEach(([section, config]) => {
            Object.entries(config).forEach(([key, entry]) => {
                expect(entry.name, `${section} ${key} name`).toBeTruthy()
                expect(entry.blurb, `${section} ${key} blurb`).toBeTruthy()
            })
        })

        Object.entries(productTypesConfig).forEach(([key, entry]) => {
            if (entry.byMission) {
                const missions = Object.keys(entry.byMission)
                if (entry.default) {
                    expect(entry.default.name, `${key} default name`).toBeTruthy()
                    expect(entry.default.blurb, `${key} default blurb`).toBeTruthy()
                    expect(missions.length, `productType ${key} byMission`).toBeGreaterThanOrEqual(1)
                } else {
                    expect(missions.length, `productType ${key} byMission`).toBeGreaterThan(1)
                }
                missions.forEach((m) => {
                    expect(entry.byMission[m].name, `${key}/${m} name`).toBeTruthy()
                    expect(entry.byMission[m].blurb, `${key}/${m} blurb`).toBeTruthy()
                })
            } else {
                expect(entry.name, `productType ${key} name`).toBeTruthy()
                expect(entry.blurb, `productType ${key} blurb`).toBeTruthy()
            }
        })
    })

    test('resolves missions and spacecraft case-insensitively', () => {
        const m = getMissionBlurb('MARS_2020')
        expect(m).not.toBeNull()
        expect(m.name).toBe('Mars 2020')

        const sc = getSpacecraftBlurb('PERSEVERANCE')
        expect(sc).not.toBeNull()
        expect(sc.name).toBe('Perseverance')
        expect(sc.mission).toBe('mars_2020')
    })

    test('resolves product types case-insensitively and narrows cross-mission collisions', () => {
        const edr = getProductTypeBlurbs('edr')
        expect(edr.length).toBe(1)
        expect(edr[0].fullName).toBe('Experiment Data Record')

        const ruhAll = getProductTypeBlurbs('RUH')
        expect(ruhAll.map((r) => r.mission).sort()).toEqual(['mars_2020', 'nsyt'])

        const ruhM20 = getProductTypeBlurbs('RUH', ['mars_2020'])
        expect(ruhM20.length).toBe(1)
        expect(ruhM20[0].blurb).toContain('Helicopter')

        const ruhNsyt = getProductTypeBlurbs('RUH', ['nsyt'])
        expect(ruhNsyt.length).toBe(1)
        expect(ruhNsyt[0].blurb).toContain('HP3')

        const bidrDefault = getProductTypeBlurbs('BIDR')
        expect(bidrDefault.length).toBe(1)
        expect(bidrDefault[0].blurb).not.toMatch(/Cassini/i)
        const bidrMgn = getProductTypeBlurbs('BIDR', ['mgn'])
        expect(bidrMgn.length).toBe(1)
        expect(bidrMgn[0].blurb).toMatch(/Magellan/i)

        const xyzDefault = getProductTypeBlurbs('XYZ')
        expect(xyzDefault.length).toBe(1)
        expect(xyzDefault[0].blurb).not.toMatch(/Site frame/i)
        const xyzM20 = getProductTypeBlurbs('XYZ', ['mars_2020'])
        expect(xyzM20.length).toBe(1)
        expect(xyzM20[0].blurb).toMatch(/Site frame/i)

        const csms = getSpacecraftBlurb('csms')
        expect(csms?.fullName).toBe('Mars Pathfinder Lander')
    })

    test('getFilterBlurbInfos dispatches across all seven supported filter keys', () => {
        expect(getFilterBlurbInfos('gather.common.mission', 'mro').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.spacecraft', 'curiosity').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.product_type', 'RDR').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.instrument', 'CTX').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.kind', 'thumbnail').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.object_type', 'image_mosaic').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.target', 'mars').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.target', 'KIVIUQ').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.target', 'orientale basin').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.target', 'SIRIUS').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.target', 'PLAQUE').length).toBe(1)
        expect(getFilterBlurbInfos('gather.common.target', 'C/ISON (2012 S1)').length).toBe(1)
        expect(getTargetBlurbs(['Moon', 'Earth']).map((t) => t.name)).toEqual(['Moon', 'Earth'])
        expect(getTargetBlurbs('Moon, Earth').map((t) => t.name)).toEqual(['Moon', 'Earth'])
        expect(getTargetBlurbs('Moon, OBSCURE_CRATER_99').map((t) => t.name)).toEqual(['Moon'])
        expect(getFilterBlurbInfos('gather.common.target', 'OBSCURE_CRATER_99')).toEqual([])
        expect(getFilterBlurbInfos('gather.common.filter', 'RED')).toEqual([])
    })
})
