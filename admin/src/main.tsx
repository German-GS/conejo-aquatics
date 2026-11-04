import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AvisoMantenimiento } from './components/AvisoMantenimiento'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <AvisoMantenimiento />
  </StrictMode>,
)
