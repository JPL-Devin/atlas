import { test, expect } from '@playwright/test'

import {
    PDS_SEARCH_API_BASE,
    buildPdsContextLink,
    buildPdsProductUrl,
    clearPdsContextCache,
    extractShortPdsDescription,
    fetchPdsContext,
    getCachedPdsContext,
} from '../../src/core/pdsContext'
import missionsConfig from '../../src/config/missions.json'
import spacecraftConfig from '../../src/config/spacecraft.json'
import instrumentsConfig from '../../src/config/instruments.json'
import targetsConfig from '../../src/config/targets.json'

test.describe('extractShortPdsDescription', () => {
    test('keeps short 2-sentence descriptions intact', () => {
        const imp =
            'The Imager for Mars Pathfinder or IMP is a stereo imaging system with color capability provided by twenty-four selectable filters for the two camera channels. It is derived from the descent imager/spectral radiometer (DISR) instrument aboard the Cassini Huygens probe.'
        expect(extractShortPdsDescription(imp)).toBe(imp)
    })

    test('extracts the first sentence from long multi-paragraph instrument descriptions', () => {
        const hirise =
            'The Mars Reconnaissance Orbiter (MRO) High Resolution Imaging Science Experiment (HiRISE) is a remote sensing instrument that acquires orbital observations of the Martian surface. The HiRISE camera is a pushbroom imaging system featuring a 0.5 m aperture telescope with a 12 m focal effective length and 14 CCD detectors capable of generating images of up to 20,000 cross-scan observation pixels.'
        expect(extractShortPdsDescription(hirise)).toBe(
            'The Mars Reconnaissance Orbiter (MRO) High Resolution Imaging Science Experiment (HiRISE) is a remote sensing instrument that acquires orbital observations of the Martian surface.'
        )
    })

    test('strips leading ASCII section headers and citation preambles', () => {
        const amica =
            'Instrument Overview =================== The Asteroid Multi-Band Imaging Camera (AMICA) is one of the Optical Navigation Cameras (ONCs) of the Hayabusa mission. It carries eight filters.'
        expect(extractShortPdsDescription(amica)).toBe(
            'The Asteroid Multi-Band Imaging Camera (AMICA) is one of the Optical Navigation Cameras (ONCs) of the Hayabusa mission. It carries eight filters.'
        )

        const nirs =
            'The following information is taken from Kitazato et al. (2008) and Abe et al. (2010) (Unpublished). Instrument Overview =================== The Near Infrared Spectrometer (NIRS) observes reflected sunlight from asteroid Itokawa.'
        expect(extractShortPdsDescription(nirs)).toBe(
            'The Near Infrared Spectrometer (NIRS) observes reflected sunlight from asteroid Itokawa.'
        )
    })

    test('does not split prematurely on common abbreviations like i.e. or e.g.', () => {
        const ctx =
            'The Context Camera (CTX) on MRO is a Facility Instrument (i.e., government-furnished equipment operated by a science team) built by MSSS. It acquires 6 m/pixel grayscale images.'
        expect(extractShortPdsDescription(ctx)).toBe(
            'The Context Camera (CTX) on MRO is a Facility Instrument (i.e., government-furnished equipment operated by a science team) built by MSSS. It acquires 6 m/pixel grayscale images.'
        )
    })

    test('rejects empty and boilerplate target descriptions', () => {
        expect(extractShortPdsDescription('')).toBeNull()
        expect(extractShortPdsDescription('none')).toBeNull()
        expect(extractShortPdsDescription('N/A')).toBeNull()
        expect(
            extractShortPdsDescription(
                'Satellite of: Saturn; Type of primary: Planet; LID of primary: urn:nasa:pds:context:target:planet.saturn; NAIF ID of primary: 699;'
            )
        ).toBeNull()
        expect(
            extractShortPdsDescription('SIMBAD coordinates J2000: 06 45 08.9 -16 42 58')
        ).toBeNull()
    })

    test('truncates overly long single run-on sentences cleanly at a word boundary', () => {
        const runon = `The instrument ${'measures detailed planetary properties '.repeat(15)}in orbit.`
        const result = extractShortPdsDescription(runon)
        expect(result.length).toBeLessThanOrEqual(385)
        expect(result.endsWith('\u2026')).toBe(true)
    })
})

test.describe('fetchPdsContext', () => {
    const originalFetch = global.fetch

    test.afterEach(() => {
        global.fetch = originalFetch
        clearPdsContextCache()
    })

    test('fetches from pds.nasa.gov Search API, extracts description, and caches', async () => {
        let calls = 0
        let requestedUrl = ''
        global.fetch = async (url) => {
            calls += 1
            requestedUrl = url
            return {
                ok: true,
                json: async () => ({
                    properties: {
                        'pds:Instrument.pds:description': [
                            'First sentence about IMP. Second sentence with details. Third sentence that should be dropped because it is extra detail beyond two sentences and pushes length over the tooltip cap.',
                        ],
                    },
                }),
            }
        }

        const lid = 'urn:nasa:pds:context:instrument:imp.mpfl'
        expect(buildPdsContextLink(lid)).toBe(
            `${PDS_SEARCH_API_BASE}/${encodeURIComponent(lid)}`
        )
        expect(buildPdsProductUrl(lid)).toContain(PDS_SEARCH_API_BASE)

        const first = await fetchPdsContext(lid)
        const second = await fetchPdsContext(lid)

        expect(calls).toBe(1)
        expect(requestedUrl).toBe(buildPdsProductUrl(lid))
        expect(first).toEqual({
            description: 'First sentence about IMP. Second sentence with details.',
        })
        expect(second).toEqual(first)
        expect(getCachedPdsContext(lid)).toEqual(first)
    })

    test('falls back silently to null on CORS or network failure', async () => {
        let calls = 0
        global.fetch = async () => {
            calls += 1
            throw new TypeError('Failed to fetch')
        }

        const lid = 'urn:nasa:pds:context:instrument:hirise.mro'
        const first = await fetchPdsContext(lid)
        const second = await fetchPdsContext(lid)

        expect(calls).toBe(1)
        expect(first).toBeNull()
        expect(second).toBeNull()
    })
})

test.describe('config pdsLid metadata', () => {
    const checkEntry = (entry, label) => {
        if (entry.pdsLid) {
            expect(entry.pdsLid, label).toMatch(/^urn:[a-z0-9_-]+:[a-z0-9_-]+:context:/)
        }
        if (entry.variantPdsLids) {
            Object.entries(entry.variantPdsLids).forEach(([k, lid]) => {
                expect(lid, `${label}:${k}`).toMatch(/^urn:[a-z0-9_-]+:[a-z0-9_-]+:context:/)
            })
        }
        expect(entry.sourceUrl, `${label} must not store deprecated context-pds4 sourceUrl`).toBeUndefined()
    }

    test('all configured pdsLid fields are well-formed and no context-pds4 URLs remain', () => {
        Object.entries(missionsConfig).forEach(([k, v]) => checkEntry(v, `mission:${k}`))
        Object.entries(spacecraftConfig).forEach(([k, v]) => checkEntry(v, `spacecraft:${k}`))
        Object.entries(targetsConfig).forEach(([k, v]) => checkEntry(v, `target:${k}`))
        Object.entries(instrumentsConfig.missions).forEach(([m, arr]) => {
            arr.forEach((v) => checkEntry(v, `instrument:${m}:${v.id}`))
        })

        expect(missionsConfig.mpf.pdsLid).toBe('urn:nasa:pds:context:investigation:mission.mars_pathfinder')
        expect(missionsConfig.ch1.pdsLid).toBe('urn:isro:isda:context:investigation:mission.ch1')
        expect(spacecraftConfig.csms.pdsLid).toBe('urn:nasa:pds:context:instrument_host:spacecraft.mpfl')
        expect(targetsConfig.MARS.pdsLid).toBe('urn:nasa:pds:context:target:planet.mars')
    })
})
