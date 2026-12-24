import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'lenis/dist/lenis.css';
import './index.css';
import App from './App';
import { getServiceOrNull } from './lib/serviceFactory';
import { AuthProvider } from './contexts/AuthContext';
import { AuctionProvider } from './contexts/AuctionContext';
import { ToastProvider } from './contexts/ToastContext';

const service = getServiceOrNull();

function ConfigErrorScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#14110F] px-4 text-[#D7D7D7]">
      <div className="max-w-md rounded-3xl border border-[#E15F03]/40 bg-[#26211F] p-8 text-center shadow-2xl">
        <div className="font-pixel text-xs uppercase tracking-[0.2em] text-[#F28316]">Configuration Required</div>
        <h1 className="mt-3 font-pixel text-lg uppercase text-[#D7D7D7]">Service Unavailable</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#D7D7D7]/70">
          This deployment is missing required backend environment variables (<code>VITE_SUPABASE_URL</code> and{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>). Contact the site administrator.
        </p>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {service ? (
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider service={service}>
            <AuctionProvider service={service}>
              <App />
            </AuctionProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    ) : (
      <ConfigErrorScreen />
    )}
  </StrictMode>,
);
