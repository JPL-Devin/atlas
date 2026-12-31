import React, { Component } from 'react'
import AstroMap from '../../js/AstroMap'
import AstroControlManager from '../../js/AstroControlManager'
import { sAKeys, sASet } from '../../../core/redux/actions/subscribableActions'

import ConsoleProjectionButtons from '../presentational/ConsoleProjectionButtons.jsx'
import ConsoleSpecialLayers from '../presentational/ConsoleSpecialLayers.jsx'
import ConsoleCoordinates from '../presentational/ConsoleCoordinates.jsx'

/**
 * Component that uses back end JS files to invoke and display the
 * map. The container handles update events and is the root element
 * for the map.
 *
 *
 * @class MapContainer
 * @extends {Component}
 */
export default class MapContainer extends Component {
    /**
     *
     * @param {*} props target - target body name
     */
    constructor(props) {
        super(props)
        this.state = {}
        this.resizeInterval = null

        this.firstUpdate = false
    }

    /**
     * Invoked when the component is successfully mounted to the DOM, then
     * handles all of the map initialization and creation.
     */
    componentDidMount() {
        this.componentDidUpdate()
        //let controlManager = new AstroControlManager(map);
        //controlManager.addTo(map);
    }

    /**
     * Invoked after the component's state has changed when the
     * target selector passes down a new target name from props.
     */
    componentDidUpdate(oldProps = {}) {
        if (this.props.firstOpen && (!this.firstUpdate || oldProps.target != this.props.target)) {
            this.controlManager?.removeDrawControl()
            // remove old map container and append new container to its parent
            let oldContainer = document.getElementById('map-container')
            let parent = oldContainer.parentNode
            let newContainer = document.createElement('div')
            parent.removeChild(oldContainer)
            newContainer.setAttribute('id', 'map-container')
            parent.appendChild(newContainer)

            // remove disabled classes from projection buttons so that the css is reset to default
            document.getElementById('projectionNorthPole').classList.remove('disabled')
            document.getElementById('projectionCylindrical').classList.remove('disabled')
            document.getElementById('projectionSouthPole').classList.remove('disabled')

            // create new map with updated target
            window.CartoCosmosMap = new AstroMap('map-container', this.props.target, {})

            this.controlManager = new AstroControlManager(window.CartoCosmosMap)
            this.controlManager.addTo(window.CartoCosmosMap)
            this.controlManager.setSearchBounds(this.props.searchBounds?.toJS())

            clearInterval(this.resizeInterval)
            this.resizeInterval = setInterval(() => {
                window.CartoCosmosMap.invalidateSize()
            }, 30)
            this.firstUpdate = true
            sASet(sAKeys.MAP_READY, window.CartoCosmosMap)
        } else if (oldProps.searchBounds !== this.props.searchBounds) {
            this.controlManager?.setSearchBounds(this.props.searchBounds?.toJS())
        }
    }

    componentWillUnmount() {
        clearInterval(this.resizeInterval)
        this.controlManager?.removeDrawControl()
        if (this.firstUpdate) window.CartoCosmosMap = null
    }

    render() {
        return (
            <div id="map-wrapper">
                <div id="additional-map-tools">
                    <ConsoleProjectionButtons key={this.props.target} />
                    <ConsoleSpecialLayers />
                    <ConsoleCoordinates />
                </div>
                <div id="map-container" />
            </div>
        )
    }
}
