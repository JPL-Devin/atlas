import { test, expect } from '@playwright/test'

import {
    getDisplayName,
    getDisplayNames,
    getShortDisplayName,
    MISSIONS_TO_BODIES,
} from '../../src/core/constants'

test('maps the indexed Cassini mission code to Saturn and its moons', () => {
    const cassini = MISSIONS_TO_BODIES.cas
    expect(cassini).toBe(MISSIONS_TO_BODIES.cassini)
    expect(cassini.main).toBe('Saturn')
    expect(cassini.moons).toContain('dione')
})

test('maps the indexed Mars 2020 mission code to Mars', () => {
    expect(MISSIONS_TO_BODIES.m20).toBe(MISSIONS_TO_BODIES.mars_2020)
    expect(MISSIONS_TO_BODIES.m20.main).toBe('Mars')
})

test.describe('display names', () => {
    test('splits existing string mappings into short and long names', () => {
        expect(getDisplayNames('msl')).toEqual({
            short: 'MSL',
            long: 'MSL - Mars Science Laboratory',
        })
    })

    test('uses explicit short and long names', () => {
        expect(getDisplayNames('scalpss').short).toBe('SCALPSS')
        expect(getDisplayNames('scalpss').long).toContain('Plume-Surface')
    })

    test('falls back to the raw key', () => {
        expect(getDisplayNames('unknown_key')).toEqual({
            short: 'unknown_key',
            long: 'unknown_key',
        })
    })

    test('returns short names for glossless mappings', () => {
        expect(getShortDisplayName('phx')).toBe('Phoenix')
        expect(getDisplayName('phx')).toBe('Phoenix')
    })

    test('keeps spacecraft names distinct from mission prefixes', () => {
        expect(getShortDisplayName('opportunity')).toBe('Opportunity')
        expect(getShortDisplayName('spirit')).toBe('Spirit')
        expect(getDisplayName('spirit')).toBe('MER - Spirit')
    })
})
