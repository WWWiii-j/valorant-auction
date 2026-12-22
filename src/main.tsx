import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';
import './index.css';
import App from './App';
import { getService } from './lib/serviceFactory';
import { AuthProvider } from './contexts/AuthContext';
import { AuctionProvider } from './contexts/AuctionContext';
import { ToastProvider } from './contexts/ToastContext';

const service = getService();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider service={service}>
          <AuctionProvider service={service}>
            <App />
          </AuctionProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
