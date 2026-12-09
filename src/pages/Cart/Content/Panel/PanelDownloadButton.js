import Button from '@mui/material/Button'
import { styled } from '@mui/material/styles'

export default styled(Button)(({ theme }) => ({
    width: '100%',
    minHeight: 48,
    borderRadius: 8,
    fontSize: 15,
    fontWeight: 700,
    textTransform: 'none',
    '& .MuiButton-startIcon': { marginRight: 8 },
    '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.accent.secondary}`, outlineOffset: 2 },
}))
