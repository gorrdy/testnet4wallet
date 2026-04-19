import { useI18n } from '../i18n/I18nContext';
import { useSw } from '../hooks/useSw';
import { IconRefresh } from './icons';

export function UpdateBanner() {
  const { t } = useI18n();
  const { needRefresh, updateServiceWorker } = useSw();
  if (!needRefresh) return null;
  return (
    <div className="update-banner" role="status">
      <span>{t.newVersion}</span>
      <button className="btn btn-primary sm" onClick={() => void updateServiceWorker(true)}>
        <IconRefresh size={14} />
        {t.update}
      </button>
    </div>
  );
}
