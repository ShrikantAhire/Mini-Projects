import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/900.css';
import '@fontsource/anton/400.css';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);
