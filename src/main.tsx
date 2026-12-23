import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

if (
  typeof window !== 'undefined' &&
  window.location.protocol !== 'file:' &&
  'serviceWorker' in navigator &&
  import.meta.env.PROD &&
  !__SINGLE_FILE__
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Gracefully ignore SW registration failures in restricted WebViews
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
