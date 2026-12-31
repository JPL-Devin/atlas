import { test, expect } from '@playwright/test'

import { cartEntryDisplay } from '../../src/pages/Cart/Content/cartEntryDisplay'

test('labels directory entries by their Atlas PDS standard', () => {
    expect(
        cartEntryDisplay('directory', {
            uri: 'atlas:pds3:mess:messenger:/MSGRMDS_4001/BDR/',
        }).pdsStandard
    ).toBe('pds3')
    expect(
        cartEntryDisplay('directory', {
            uri: 'atlas:pds4:mess:messenger:/MSGRMDS_4001/BDR/',
        }).pdsStandard
    ).toBe('pds4')
})

test('does not label file entries or directory entries without an Atlas PDS prefix', () => {
    expect(
        cartEntryDisplay('file', {
            uri: 'atlas:pds4:mess:messenger:/MSGRMDS_4001/BDR/H01/IMAGE.IMG',
        }).pdsStandard
    ).toBeUndefined()
    expect(
        cartEntryDisplay('directory', {
            uri: '/MSGRMDS_4001/BDR/',
        }).pdsStandard
    ).toBeUndefined()
})
