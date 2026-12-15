// [공통 파일] 앱 시작점 — 수정은 PR + 팀원 3명 확인 후에만
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router'
import { App } from './ui/App.jsx'
import './ui/styles.css'

// 설치 없이 여는 단일 HTML은 서버가 없어도 주소를 바꿀 수 있게 한다.
const Router = window.location.protocol === 'file:' ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
)
