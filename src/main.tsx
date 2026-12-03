import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/encre/fonts';
import './ui/encre/tokens.css';
import './ui/encre/encre.css';
import './ui/app.css';
import { applyTheme } from './ui/theme';
import { Gallery } from './dev/Gallery';
import App from './App';

applyTheme('system');
const showGallery = new URLSearchParams(location.search).has('gallery');

createRoot(document.getElementById('root')!).render(
  <StrictMode>{showGallery ? <Gallery /> : <App />}</StrictMode>,
);
