import { createRoot } from 'react-dom/client'
import './index.css'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import SubtitleIntro from './components/SubtitleIntro'
import SubtitleTranslation from './components/SubtitleTranslation'

createRoot(document.getElementById('root')!).render(
  <AuthProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SubtitleIntro />} />
        <Route path="/subtitle-translation" element={<SubtitleTranslation />} />
      </Routes>
    </BrowserRouter>
  </AuthProvider>
)
