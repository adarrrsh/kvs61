import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import './index.css';
import { PAGE_COMPONENTS } from './pages/index.js';
import useContent from './hooks/useContent.js';
import Admin from './admin/Admin.jsx';

// Routes use "#/..." URLs. If someone types "/admin" (without the #), send them to "#/admin".
if (/\/admin\/?$/.test(window.location.pathname) && !window.location.hash) {
  window.location.replace(window.location.pathname.replace(/admin\/?$/, '') + '#/admin');
}

// Public page: loads saved content from the server and renders the page with it.
function LivePage({ pageKey }) {
  const content = useContent();
  const Page = PAGE_COMPONENTS[pageKey];
  return <Page data={content[pageKey]} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* HashRouter so routes work on static hosting (GitHub Pages) without server rewrites */}
    <HashRouter>
      <Routes>
        <Route path="/" element={<LivePage pageKey="home" />} />
        <Route path="/main" element={<LivePage pageKey="main" />} />
        <Route path="/main-triangle" element={<LivePage pageKey="mainTriangle" />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  </StrictMode>
);
