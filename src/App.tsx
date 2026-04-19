import { useCallback, useState } from 'react';
import { useI18n } from './i18n/I18nContext';
import { useWallet } from './hooks/useWallet';
import { Onboarding } from './components/Onboarding';
import { Home } from './components/Home';
import { Receive } from './components/Receive';
import { Send, type SendPrefill } from './components/Send';
import { Learn } from './components/Learn';
import { Settings } from './components/Settings';
import { Scanner } from './components/Scanner';
import { Screen } from './components/Screen';
import { UpdateBanner } from './components/UpdateBanner';
import { InstallPrompt } from './components/InstallPrompt';
import { IconReceive, IconSend, IconScan, IconSettings } from './components/icons';

type View = 'home' | 'receive' | 'send' | 'scan' | 'settings' | 'learn';

export function App() {
  const { t } = useI18n();
  const { ready, hasWallet } = useWallet();
  const [view, setView] = useState<View>('home');
  const [sendPrefill, setSendPrefill] = useState<SendPrefill | null>(null);

  const goHome = useCallback(() => setView('home'), []);
  const clearPrefill = useCallback(() => setSendPrefill(null), []);

  const onScanned = useCallback((p: { address: string; amountSats?: bigint }) => {
    setSendPrefill(p);
    setView('send');
  }, []);

  if (!ready) {
    return <div className="center fullscreen muted">…</div>;
  }

  if (!hasWallet) {
    return (
      <div className="app">
        <Header />
        <UpdateBanner />
        <InstallPrompt />
        <main className="main"><Onboarding /></main>
      </div>
    );
  }

  return (
    <div className="app">
      <Header onSettings={() => setView('settings')} />
      <UpdateBanner />
      <InstallPrompt />
      <main className="main"><Home /></main>

      <nav className="tabbar" aria-label="actions">
        <button className="tab" onClick={() => setView('receive')} aria-label={t.tabReceive}>
          <IconReceive size={22} />
        </button>
        <button className="tab tab-fab" onClick={() => setView('scan')} aria-label={t.actionScan}>
          <IconScan size={22} />
        </button>
        <button className="tab" onClick={() => setView('send')} aria-label={t.tabSend}>
          <IconSend size={22} />
        </button>
      </nav>

      {view === 'receive' && (
        <Screen title={t.tabReceive} onClose={goHome}><Receive /></Screen>
      )}
      {view === 'send' && (
        <Screen title={t.tabSend} onClose={goHome}>
          <Send prefill={sendPrefill} onClearPrefill={clearPrefill} onOpenScanner={() => setView('scan')} />
        </Screen>
      )}
      {view === 'scan' && (
        <Screen title={t.scanTitle} onClose={goHome}><Scanner onDetect={onScanned} /></Screen>
      )}
      {view === 'settings' && (
        <Screen title={t.settingsTitle} onClose={goHome}>
          <Settings onOpenLearn={() => setView('learn')} />
        </Screen>
      )}
      {view === 'learn' && (
        <Screen title={t.tabLearn} onClose={goHome}><Learn /></Screen>
      )}
    </div>
  );
}

function Header({ onSettings }: { onSettings?: () => void }) {
  const { t } = useI18n();
  return (
    <header className="header">
      <div className="brand">
        <div className="logo">₿</div>
        <div className="brand-name">{t.appName}</div>
      </div>
      {onSettings && (
        <button className="btn-icon header-settings" onClick={onSettings} aria-label={t.settingsTitle}>
          <IconSettings size={20} />
        </button>
      )}
    </header>
  );
}
