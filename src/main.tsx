import { createRoot } from 'react-dom/client'
import './index.css'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import SubtitleIntro from './components/SubtitleIntro'
import SubtitleTranslation from './components/SubtitleTranslation'

// 배포 환경에서 폰트 크기와 UI 요소 조정
const applyProductionScaling = () => {
  // 배포된 도메인에서만 적용
  const isProduction = window.location.hostname !== 'localhost' && 
                      window.location.hostname !== '127.0.0.1';
  
  if (isProduction) {
    // 스케일링 대신 CSS 변수로 폰트 크기 조정
    document.documentElement.style.setProperty('--font-scale', '0.85');
    document.documentElement.style.setProperty('--ui-scale', '0.9');
    
    // 전체 화면 설정
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.width = '100vw';
    document.body.style.height = '100vh';
    
    // #root 요소 스타일 추가
    const rootElement = document.getElementById('root');
    if (rootElement) {
      rootElement.style.width = '100%';
      rootElement.style.height = '100%';
      rootElement.style.margin = '0';
      rootElement.style.padding = '0';
    }
  }
};

// 앱 렌더링 전에 스케일 적용
applyProductionScaling();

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
