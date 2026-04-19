import { useEffect, useRef, type ReactNode, type TouchEvent } from 'react';
import { IconX } from './icons';

interface Props {
  title?: string;
  onClose: () => void;
  children: ReactNode;
}

// Close if user drags down past 100px, or past 40px with upward velocity > 0.5 px/ms.
const DRAG_CLOSE_PX = 100;
const DRAG_QUICK_PX = 40;
const DRAG_QUICK_VEL = 0.5;

export function Screen({ title, onClose, children }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const gesture = useRef({ startY: 0, lastY: 0, startT: 0, dragging: false });

  // Lock background scroll while the sheet is mounted. iOS Safari needs
  // position: fixed on <body> to actually stop touch-scrolling through the sheet.
  useEffect(() => {
    const scrollY = window.scrollY || 0;
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
    };
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, []);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    gesture.current = { startY: t.clientY, lastY: t.clientY, startT: Date.now(), dragging: false };
  };

  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    const dy = t.clientY - gesture.current.startY;
    gesture.current.lastY = t.clientY;

    // Only react to downward drags.
    if (dy <= 0) {
      if (gesture.current.dragging && sheetRef.current) {
        sheetRef.current.style.transform = '';
      }
      gesture.current.dragging = false;
      return;
    }
    // Let inner scrollable content scroll first — only dismiss when body is at top.
    if (bodyRef.current && bodyRef.current.scrollTop > 0) return;

    gesture.current.dragging = true;
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
      // Mild resistance after halfway, so it feels elastic without fighting the user.
      const y = dy < 220 ? dy : 220 + (dy - 220) * 0.4;
      sheetRef.current.style.transform = `translateY(${y}px)`;
    }
  };

  const finish = () => {
    const dy = gesture.current.lastY - gesture.current.startY;
    const dt = Math.max(1, Date.now() - gesture.current.startT);
    const vel = dy / dt;
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition = 'transform 240ms cubic-bezier(0.32, 0.72, 0.35, 1)';
    const shouldClose = gesture.current.dragging
      && (dy > DRAG_CLOSE_PX || (dy > DRAG_QUICK_PX && vel > DRAG_QUICK_VEL));
    if (shouldClose) {
      sheet.style.transform = 'translateY(100%)';
      setTimeout(onClose, 230);
    } else {
      sheet.style.transform = '';
    }
    gesture.current.dragging = false;
  };

  return (
    <div
      className="screen-sheet"
      role="dialog"
      aria-modal="true"
      ref={sheetRef}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={finish}
      onTouchCancel={finish}
    >
      <div className="screen-grabber" aria-hidden="true" />
      <div className="screen-head">
        <h2 className="screen-title">{title ?? ''}</h2>
        <button className="btn-icon screen-close" onClick={onClose} aria-label="Close">
          <IconX size={20} />
        </button>
      </div>
      <div className="screen-body" ref={bodyRef}>{children}</div>
    </div>
  );
}
