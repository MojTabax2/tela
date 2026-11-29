import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted, open-source fonts (OFL): UI text and the HUD.
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import { App } from './app/App.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
