import { cloneElement } from 'react'

/**
 * Masonic renders its windowed items in interval-tree order, which scrambles Tab
 * order and can strand keyboard users partway. Puts them back in result order.
 *
 * @param {React.ReactElement} masonry - element from `useMasonry`, with items keyed by index
 */
export const inResultOrder = (masonry) =>
    cloneElement(masonry, {
        children: [...masonry.props.children].sort((a, b) => Number(a.key) - Number(b.key)),
    })
