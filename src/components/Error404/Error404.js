import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import SearchIcon from '@mui/icons-material/Search'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'

import { HASH_PATHS } from '../../core/constants'
import { getAppConfig } from '../../core/appConfig'
import { getPublicUrl } from '../../core/runtimeConfig'
import ghoulPath from '../../media/images/great-galactic-ghoul.png'

// Built with an empty base, so prefix the runtime PUBLIC_URL as the Topbar logo does.
const getGhoulUrl = () => `${getPublicUrl()}/${ghoulPath.replace(/^\//, '')}`

// Fixed seed so the star field is the same on every visit.
const STARS = (() => {
    let seed = 11
    const rand = () => {
        seed = (seed * 16807) % 2147483647
        return seed / 2147483647
    }
    const radii = [0.06, 0.08, 0.08, 0.1, 0.14, 0.2]
    const fills = ['#fff', '#fff', '#fff', '#cfe8ff', '#ffe9c9']
    const groups = [[], [], []]
    for (let i = 0; i < 170; i++) {
        groups[Math.floor(rand() * 3)].push({
            cx: (rand() * 100).toFixed(1),
            cy: (rand() * 56).toFixed(1),
            r: radii[Math.floor(rand() * radii.length)],
            fill: fills[Math.floor(rand() * fills.length)],
            opacity: (0.3 + rand() * 0.7).toFixed(2),
        })
    }
    return groups
})()

const sx = {
    root: {
        position: 'relative',
        flex: '1 0 auto',
        display: 'flex',
        alignItems: 'center',
        overflow: 'hidden',
        background: '#101013',
        color: '#fff',
        fontFamily: '"Inter", "Helvetica", "Arial", sans-serif',
        '@keyframes error404Twinkle': { '50%': { opacity: 0.35 } },
        '@keyframes error404Bob': { '50%': { transform: 'translateY(-10px)' } },
        '@media (max-width: 899.95px)': { flexDirection: 'column', justifyContent: 'center' },
    },
    stars: {
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        '@media (prefers-reduced-motion: no-preference)': {
            '& g:nth-of-type(1)': { animation: 'error404Twinkle 3.2s ease-in-out infinite' },
            '& g:nth-of-type(2)': { animation: 'error404Twinkle 4.6s ease-in-out -1.5s infinite' },
            '& g:nth-of-type(3)': { animation: 'error404Twinkle 6s ease-in-out -3s infinite' },
        },
    },
    message: {
        position: 'relative',
        flex: '0 0 auto',
        padding: '32px clamp(24px, 6vw, 96px)',
        '@media (max-width: 899.95px)': { padding: '32px 24px 8px', alignSelf: 'stretch' },
    },
    heading: { margin: 0, fontWeight: 'inherit' },
    code: {
        display: 'block',
        width: 'fit-content',
        fontSize: 'clamp(72px, 10vw, 160px)',
        fontWeight: 800,
        lineHeight: 0.95,
        letterSpacing: '-0.04em',
        marginLeft: '-0.04em',
        // Every stop keeps at least 3:1 against the background.
        background: 'linear-gradient(115deg, #57B4FF, #288BFF 55%, #1C67E3)',
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
    },
    title: {
        display: 'block',
        fontSize: 'clamp(30px, 4.2vw, 64px)',
        fontWeight: 700,
        lineHeight: 1.15,
        letterSpacing: '-0.02em',
        marginTop: '8px',
    },
    body: { color: '#D1D1D1', fontSize: 'clamp(15px, 1.55vw, 22px)', margin: '12px 0 28px' },
    actions: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
    button: { height: 40, padding: '0 20px', textTransform: 'none', fontWeight: 700, fontSize: 15 },
    primary: {
        background: '#1C67E3',
        color: '#fff',
        '&:hover': { background: '#0B3D91' },
    },
    secondary: {
        color: '#fff',
        borderColor: '#959599',
        '&:hover': { borderColor: '#fff', background: 'rgba(255,255,255,0.08)' },
    },
    stage: {
        position: 'relative',
        flex: 1,
        minWidth: 0,
        alignSelf: 'stretch',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        '@media (max-width: 899.95px)': { flex: '0 1 auto', alignSelf: 'center', padding: '16px 24px 32px' },
    },
    ghoul: {
        display: 'block',
        maxWidth: '100%',
        maxHeight: 'min(72vh, 702px)',
        objectFit: 'contain',
        filter: 'drop-shadow(0 0 22px rgba(40,139,255,.3)) drop-shadow(0 30px 40px rgba(0,0,0,.7))',
        '@media (prefers-reduced-motion: no-preference)': {
            animation: 'error404Bob 6s ease-in-out infinite',
        },
        '@media (max-width: 899.95px)': { maxHeight: '38vh' },
    },
    credit: {
        position: 'absolute',
        right: '16px',
        bottom: '10px',
        margin: 0,
        color: '#8E8E93',
        fontSize: '11px',
        lineHeight: 1.4,
        textAlign: 'right',
        '@media (max-width: 899.95px)': {
            position: 'relative',
            right: 'auto',
            bottom: 'auto',
            alignSelf: 'stretch',
            padding: '0 16px 10px',
        },
    },
}

const Error404 = () => {
    useEffect(() => {
        document.title = `${getAppConfig().appTitle} - Page not found | PDS-IMG`
    }, [])

    return (
        <Box sx={sx.root}>
            <Box
                component="svg"
                sx={sx.stars}
                viewBox="0 0 100 56"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
            >
                {STARS.map((group, i) => (
                    <g key={i}>
                        {group.map((star, j) => (
                            <circle key={j} {...star} />
                        ))}
                    </g>
                ))}
            </Box>
            <Box sx={sx.message}>
                <Box component="h1" sx={sx.heading}>
                    <Box component="span" sx={sx.code}>
                        404
                    </Box>{' '}
                    <Box component="span" sx={sx.title}>
                        Lost to the Ghoul
                    </Box>
                </Box>
                <Box component="p" sx={sx.body}>
                    There is no {getAppConfig().appTitle} page at this address, but the ghoul is so cute!
                </Box>
                <Box sx={sx.actions}>
                    <Button
                        sx={{ ...sx.button, ...sx.primary }}
                        variant="contained"
                        startIcon={<SearchIcon />}
                        component={Link}
                        to={HASH_PATHS.search}
                    >
                        Search images
                    </Button>
                    {getAppConfig().enableArchiveExplorer && (
                        <Button
                            sx={{ ...sx.button, ...sx.secondary }}
                            variant="outlined"
                            startIcon={<FolderOpenIcon />}
                            component={Link}
                            to={HASH_PATHS.fileExplorer}
                        >
                            Archive Explorer
                        </Button>
                    )}
                </Box>
            </Box>
            <Box sx={sx.stage}>
                <Box
                    component="img"
                    sx={sx.ghoul}
                    src={getGhoulUrl()}
                    alt="The Great Galactic Ghoul clutching a spacecraft"
                />
            </Box>
            <Box component="p" sx={sx.credit}>
                The Great Galactic Ghoul by G. W. Burton, from JPL 605-230. Courtesy NASA/JPL-Caltech.
            </Box>
        </Box>
    )
}

export default Error404
