import React, { useEffect, useState, useRef } from 'react'
import OpenSeadragon from 'openseadragon'
import PropTypes from 'prop-types'

import clsx from 'clsx'

import { makeStyles } from '@mui/styles'
import IconButton from '@mui/material/IconButton'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import HomeIcon from '@mui/icons-material/Home'
import RotateLeftIcon from '@mui/icons-material/RotateLeft'
import RotateRightIcon from '@mui/icons-material/RotateRight'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'

import { getExtension, getPDSUrl, getRedirectedUrl } from '../../core/utils'
import { IMAGE_EXTENSIONS } from '../../core/constants'

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader'

import ViewerLoading from '../ViewerLoading/ViewerLoading'

import './Three.css'

let objloader

const useStyles = makeStyles((theme) => ({
    ThreeViewer: {
        width: '100%',
        height: '100%',
        background: theme.palette.swatches.grey.grey150,
        position: 'relative',
    },
    ThreeContainer: {
        width: '100% !important',
        height: '100% !important',
    },
    uiOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        padding: theme.spacing(1),
        boxSizing: 'border-box',
    },
    topLeft: {
        paddingTop: theme.spacing(1),
    },
    bottomRight: {
        paddingBottom: theme.spacing(2),
    },
    // Same look as the image viewer's controls.
    button: {
        'display': 'flex !important',
        'alignItems': 'center',
        'justifyContent': 'center',
        'boxSizing': 'border-box',
        'width': '34px',
        'height': '34px',
        'fontSize': '19px',
        'pointerEvents': 'all',
        'background': theme.palette.swatches.grey.grey100,
        'color': theme.palette.swatches.grey.grey700,
        'border': `1px solid ${theme.palette.swatches.grey.grey200}`,
        'padding': 0,
        'margin': theme.spacing(0, 1),
        'borderRadius': 0,
        '&:hover': {
            background: theme.palette.swatches.grey.grey150,
            color: theme.palette.swatches.grey.grey800,
        },
    },
    gap: {
        marginBottom: theme.spacing(2),
    },
    joiner: {
        borderBottom: 'none',
    },
    srOnly: {
        position: 'absolute',
        width: '1px',
        height: '1px',
        overflow: 'hidden',
        clip: 'rect(0 0 0 0)',
        whiteSpace: 'nowrap',
    },
}))

const ROTATE_STEP = Math.PI / 12
const ZOOM_STEP = 1.6

const ThreeViewer = ({ url, release_id, supplemental, settings, name, onLoadFailed }) => {
    const c = useStyles()

    supplemental = supplemental || []

    const canvas = useRef()
    const view = useRef(null)
    const [status, setStatus] = useState('loading')

    useEffect(() => {
        let mounted = true
        let resize

        const fail = () => {
            if (!mounted) {
                return
            }
            setStatus('error')
            if (typeof onLoadFailed === 'function') {
                onLoadFailed()
            }
        }

        const makeSceneWithModel = async () => {
            let errored = false

            const renderer = new THREE.WebGLRenderer({ canvas: canvas.current })
            renderer.setPixelRatio(window.devicePixelRatio)
            renderer.setSize(canvas.current.offsetWidth, canvas.current.offsetHeight)
            renderer.setClearColor(0xe7e7e7)

            const fov = 45
            const aspect = canvas.current.offsetWidth / canvas.current.offsetHeight
            const near = 0.01
            const far = 1000
            const camera = new THREE.PerspectiveCamera(fov, aspect, near, far)
            camera.position.set(0, 5, 0)

            const controls = new OrbitControls(camera, canvas.current)
            controls.target.set(0, 0, 0)
            controls.update()
            view.current = { camera, controls, near, far }

            const scene = new THREE.Scene()

            const grid = new THREE.GridHelper(64, 32, 0xb9b9bd, 0xd1d1d1)
            scene.add(grid)

            //Light
            const light = new THREE.AmbientLight(0xffffff)
            scene.add(light)

            const manager = new THREE.LoadingManager()
            manager.onProgress = function (item, loaded, total) {
                return
            }

            let textureUrl
            supplemental.forEach((s) => {
                if (IMAGE_EXTENSIONS.includes(getExtension(s), true)) textureUrl = s
            })
            textureUrl = await getRedirectedUrl(getPDSUrl(textureUrl, release_id)).catch((err) => {
                errored = true
            })
            if (errored) return fail()

            const textureLoader = new THREE.TextureLoader(manager)
            const texture = textureLoader.load(textureUrl)
            texture.magFilter = THREE.NearestFilter
            texture.minFilter = THREE.LinearMipMapLinearFilter

            //Model
            const onError = function (xhr) {
                console.log('error', xhr)
                fail()
            }
            const loader = new OBJLoader(manager)

            url = await getRedirectedUrl(url).catch((err) => {
                errored = true
            })
            if (errored) return fail()

            loader.load(
                url,
                function (object) {
                    let model = object
                    model.traverse(function (child) {
                        if (child instanceof THREE.Mesh) {
                            child.material.map = texture
                        }
                    })
                    model.rotation.x = Math.PI / 2

                    // Center obj bbox to world center
                    const box = new THREE.Box3().setFromObject(model)
                    const size = box.getSize(new THREE.Vector3()).length()
                    const center = box.getCenter(new THREE.Vector3())

                    model.position.x += model.position.x - center.x
                    model.position.y += model.position.y - center.y
                    model.position.z += model.position.z - center.z

                    camera.position.set(0, size * 1.3, 0)
                    camera.lookAt(center)

                    controls.update()
                    controls.saveState()

                    scene.add(model)
                    if (mounted) {
                        setStatus('ready')
                    }
                },
                undefined,
                onError
            )

            resize = () => {
                if (renderer != undefined) {
                    camera.aspect = canvas.current.offsetWidth / canvas.current.offsetHeight
                    camera.updateProjectionMatrix()
                    renderer.setSize(canvas.current.offsetWidth, canvas.current.offsetHeight)
                }
            }
            window.addEventListener('resize', resize)

            const render = () => {
                renderer.render(scene, camera)
                controls.update()
                if (mounted) requestAnimationFrame(render)
            }

            requestAnimationFrame(render)
        }

        makeSceneWithModel().catch((err) => {
            console.error(err)
            fail()
        })

        return () => {
            mounted = false
            window.removeEventListener('resize', resize)
        }
    }, [])

    // OrbitControls is pointer-only, so the buttons move the camera on the same orbit.
    const orbit = (dTheta, dPhi, scale) => {
        if (!view.current) {
            return
        }
        const { camera, controls, near, far } = view.current
        const offset = camera.position.clone().sub(controls.target)
        const spherical = new THREE.Spherical().setFromVector3(offset)
        spherical.theta += dTheta
        spherical.phi += dPhi
        spherical.radius = Math.min(Math.max(spherical.radius * scale, near * 2), far / 2)
        spherical.makeSafe()
        camera.position.copy(controls.target).add(offset.setFromSpherical(spherical))
        camera.lookAt(controls.target)
        controls.update()
    }

    const label = name ? `3D model of ${name}` : '3D model'
    const disabled = status !== 'ready'

    return (
        <div className={c.ThreeViewer}>
            <canvas
                id="three"
                className={c.ThreeContainer}
                ref={canvas}
                role="img"
                aria-label={label}
            ></canvas>
            <div className={c.uiOverlay}>
                <div className={c.topLeft}>
                    <IconButton
                        className={clsx(c.button, c.gap)}
                        title="Home"
                        aria-label="model view home"
                        disabled={disabled}
                        onClick={() => view.current && view.current.controls.reset()}
                        size="large"
                    >
                        <HomeIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        className={clsx(c.button, c.joiner)}
                        title="Rotate Left"
                        aria-label="model view rotate left"
                        disabled={disabled}
                        onClick={() => orbit(-ROTATE_STEP, 0, 1)}
                        size="large"
                    >
                        <RotateLeftIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        className={clsx(c.button, c.gap)}
                        title="Rotate Right"
                        aria-label="model view rotate right"
                        disabled={disabled}
                        onClick={() => orbit(ROTATE_STEP, 0, 1)}
                        size="large"
                    >
                        <RotateRightIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        className={clsx(c.button, c.joiner)}
                        title="Tilt Up"
                        aria-label="model view tilt up"
                        disabled={disabled}
                        onClick={() => orbit(0, -ROTATE_STEP, 1)}
                        size="large"
                    >
                        <KeyboardArrowUpIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        className={clsx(c.button, c.gap)}
                        title="Tilt Down"
                        aria-label="model view tilt down"
                        disabled={disabled}
                        onClick={() => orbit(0, ROTATE_STEP, 1)}
                        size="large"
                    >
                        <KeyboardArrowDownIcon fontSize="inherit" />
                    </IconButton>
                </div>
                <div className={c.bottomRight}>
                    <IconButton
                        className={clsx(c.button, c.joiner)}
                        title="Zoom In"
                        aria-label="model view zoom in"
                        disabled={disabled}
                        onClick={() => orbit(0, 0, 1 / ZOOM_STEP)}
                        size="large"
                    >
                        <AddIcon fontSize="inherit" />
                    </IconButton>
                    <IconButton
                        className={c.button}
                        title="Zoom Out"
                        aria-label="model view zoom out"
                        disabled={disabled}
                        onClick={() => orbit(0, 0, ZOOM_STEP)}
                        size="large"
                    >
                        <RemoveIcon fontSize="inherit" />
                    </IconButton>
                </div>
            </div>
            <ViewerLoading hidden={status !== 'loading'} />
            <div className={c.srOnly} role="status">
                {status === 'loading'
                    ? 'Loading 3D model'
                    : status === 'ready'
                      ? '3D model loaded'
                      : '3D model could not be loaded'}
            </div>
        </div>
    )
}

ThreeViewer.propTypes = {}

ThreeViewer.propTypes = {
    url: PropTypes.string,
    release_id: PropTypes.string,
    supplemental: PropTypes.array,
    settings: PropTypes.object,
    name: PropTypes.string,
    onLoadFailed: PropTypes.func,
}

export default ThreeViewer
