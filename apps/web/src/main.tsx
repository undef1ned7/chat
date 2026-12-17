import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/shared/locales/i18n';
import '@/shared/config/environment';
import { App } from './app/app';
import './app/styles/index.css';
const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
