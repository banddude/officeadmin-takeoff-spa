import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './components/theme-provider'
import { initPlatform } from './utils/platformUrl'

// Initialize platform detection before React renders
// This ensures buildProtocolUrl() works synchronously
initPlatform().then(() => {

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <App />
      </ThemeProvider>
    </StrictMode>,
  )
})
