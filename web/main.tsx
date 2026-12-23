import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@mifos/kasturi/theme.css';
import '@mifos/kasturi/fonts.css';
import '@mifos/kasturi/kasturi.css';
import '@mifos/kasturi/components.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
