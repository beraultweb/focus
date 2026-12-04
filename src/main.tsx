import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/encre/fonts';
import './ui/encre/tokens.css';
import './ui/encre/encre.css';
import './ui/app.css';
import { applyTheme } from './ui/theme';
import { Gallery } from './dev/Gallery';
import App from './App';
import { Shell } from './app/Shell';

applyTheme('system');
const params = new URLSearchParams(location.search);
const showGallery = params.has('gallery');
// Dev only: the app screens on local data, without Supabase.
const showDemo = import.meta.env.DEV && params.has('demo');

createRoot(document.getElementById('root')!).render(
  <StrictMode>{showGallery ? <Gallery /> : showDemo ? <Shell /> : <App />}</StrictMode>,
);
