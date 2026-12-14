export const controlHeight = { xs: 44, sm: 36 }

export const dialogButton = {
    minHeight: controlHeight,
    px: '10px',
    py: '4px',
    borderRadius: '6px',
    fontSize: 13,
    fontWeight: 700,
    lineHeight: 1.25,
    textTransform: 'none',
    '& .MuiButton-startIcon': { flexShrink: 0, ml: 0, mr: '6px' },
    '& .MuiButton-endIcon': { flexShrink: 0, ml: '6px', mr: 0 },
    '& .MuiButton-startIcon > svg, & .MuiButton-endIcon > svg': { fontSize: 20 },
}

export const dialogIconButton = {
    width: controlHeight,
    height: controlHeight,
    flexShrink: 0,
    p: 0,
    borderRadius: dialogButton.borderRadius,
    '& svg': { fontSize: 20 },
}
