import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

export function Learn() {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="stack">
      {t.learnItems.map((item, i) => (
        <div key={i} className="card">
          <button className="btn btn-link faq-head" onClick={() => setOpen(open === i ? null : i)}>
            <span>{item.q}</span>
            <span className="chev">{open === i ? '−' : '+'}</span>
          </button>
          {open === i && <p className="faq-body">{item.a}</p>}
        </div>
      ))}
    </div>
  );
}
