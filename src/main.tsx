import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { I18nProvider } from './i18n/I18nContext';
import { WalletProvider } from './hooks/useWallet';
import { SwProvider } from './hooks/useSw';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <SwProvider>
        <WalletProvider>
          <App />
        </WalletProvider>
      </SwProvider>
    </I18nProvider>
  </StrictMode>,
);
