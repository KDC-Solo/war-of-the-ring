import '@fontsource/im-fell-english/latin.css';
import '@fontsource/im-fell-english/latin-italic.css';
import './app.css';
import './map.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Safety } from './Safety';

createRoot(document.getElementById('root')!).render(<StrictMode><Safety><App /></Safety></StrictMode>);
