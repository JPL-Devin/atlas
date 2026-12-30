import { test, expect } from '@playwright/test'

import { formatMappings } from '../../src/facets/FacetBuilder'
import { buildFilterTreeData } from '../../src/pages/Search/Modals/AddFilterModal/subcomponents/FilterTree/filterTreeData'

const sampleMapping = () =>
    formatMappings({
        mappings: {
            properties: {
                gather: {
                    properties: {
                        common: {
                            properties: {
                                mission: { type: 'keyword' },
                                target: { type: 'keyword' },
                            },
                        },
                    },
                },
                archive: {
                    properties: {
                        file_name: { type: 'keyword' },
                    },
                },
                pds4_label: {
                    properties: {
                        mars2020_science: {
                            properties: {
                                observation_information: {
                                    properties: {
                                        activity_id: { type: 'keyword' },
                                        sequence_id: { type: 'keyword' },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
    })

const findByKey = (nodes, key) => {
    for (const node of nodes) {
        if (node.key === key) return node
        if (node.children) {
            const found = findByKey(node.children, key)
            if (found) return found
        }
    }
    return null
}

test.describe('buildFilterTreeData', () => {
    test('returns empty tree and expandedIds when mapping is missing', () => {
        expect(buildFilterTreeData(null, 'activity_id')).toEqual({ nodes: [], expandedIds: [] })
        expect(buildFilterTreeData({}, '')).toEqual({ nodes: [], expandedIds: [] })
    })

    test('auto-expands all matching ancestor groups for a deeply nested leaf search', () => {
        const mapping = sampleMapping()
        const { nodes, expandedIds } = buildFilterTreeData(mapping, 'activity_id')

        const pds4Group = findByKey(nodes, 'pds4_label')
        const m20Group = findByKey(nodes, 'mars2020_science')
        const obsGroup = findByKey(nodes, 'observation_information')
        const activityItem = findByKey(nodes, 'activity_id')
        const sequenceItem = findByKey(nodes, 'sequence_id')
        const archiveGroup = findByKey(nodes, 'archive')
        const commonGroup = findByKey(nodes, 'common')

        expect(pds4Group.shown).toBe(true)
        expect(m20Group.shown).toBe(true)
        expect(obsGroup.shown).toBe(true)
        expect(activityItem.shown).toBe(true)
        expect(sequenceItem.shown).toBe(false)
        expect(archiveGroup.shown).toBe(false)
        expect(commonGroup.shown).toBe(false)

        expect(expandedIds).toEqual(
            expect.arrayContaining([pds4Group.itemId, m20Group.itemId, obsGroup.itemId])
        )
        expect(expandedIds).not.toContain(archiveGroup.itemId)
        expect(expandedIds).not.toContain(commonGroup.itemId)
    })

    test('expands matched group and all descendant groups when a group name matches', () => {
        const mapping = sampleMapping()
        const { nodes, expandedIds } = buildFilterTreeData(mapping, 'mars2020_science')

        const pds4Group = findByKey(nodes, 'pds4_label')
        const m20Group = findByKey(nodes, 'mars2020_science')
        const obsGroup = findByKey(nodes, 'observation_information')
        const activityItem = findByKey(nodes, 'activity_id')
        const sequenceItem = findByKey(nodes, 'sequence_id')

        expect(expandedIds).toEqual(
            expect.arrayContaining([pds4Group.itemId, m20Group.itemId, obsGroup.itemId])
        )
        expect(activityItem.shown).toBe(true)
        expect(sequenceItem.shown).toBe(true)
    })

    test('omits excluded filters and groups emptied by exclusions', () => {
        const mapping = sampleMapping()
        const excluded = new Set(['archive.file_name'])
        const { nodes, expandedIds } = buildFilterTreeData(mapping, '', excluded)

        expect(findByKey(nodes, 'archive')).toBeNull()
        expect(findByKey(nodes, 'file_name')).toBeNull()
        expect(expandedIds.length).toBeGreaterThan(0)
    })
})
