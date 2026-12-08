'use client';

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { cx } from '../ui/cx.ts';

import text from '../ui/text.module.css';
import styles from './Overlay.module.css';

// A button and the modal <dialog> it opens. Invoker commands open and close it
// (polyfilled in entry.browser.tsx), so that works without React. The browser
// provides Esc to close, the inert page behind it, focus moving in on open and
// back to the trigger on close, top-layer stacking and the ::backdrop.
// closedby="any" adds light dismiss where supported; elsewhere Esc and the
// close button still work. The trigger and dialog are linked by an id private
// to this component; nothing else should look an overlay up in the DOM.
// (Replaces the original Redux modalType state, Modal component, backdrop div
// and Mousetrap bindings.)

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export function Overlay({
  title,
  triggerLabel,
  triggerClassName,
  triggerTitle,
  triggerStyle,
  shortcut,
  children,
}: {
  title: string;
  triggerLabel: ReactNode;
  /** How the trigger button looks (it has no styling of its own beyond a pointer cursor). */
  triggerClassName?: string;
  triggerStyle?: CSSProperties;
  triggerTitle?: string;
  /** A key (e.g. "s") that opens this overlay from anywhere on the page, except while typing. */
  shortcut?: string;
  /**
   * Remounted whenever the overlay closes. Its first focusable element gets
   * focus on open.
   */
  children: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  // Remounting the content on close means every opening starts fresh.
  const [closedCount, setClosedCount] = useState(0);

  useEffect(() => {
    // Client-side navigation keeps this element mounted, so close it ourselves.
    const onNavigate = () => dialog.current?.close();
    if ('navigation' in window) navigation.addEventListener('navigate', onNavigate);
    return () => {
      if ('navigation' in window) navigation.removeEventListener('navigate', onNavigate);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const el = dialog.current;
      if (shortcut === undefined || event.key !== shortcut || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target) || !el || el.open) return;
      event.preventDefault();
      el.showModal();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [shortcut]);

  return (
    <>
      <button
        className={cx(styles.trigger, triggerClassName)}
        style={triggerStyle}
        type="button"
        command="show-modal"
        commandfor={id}
        title={triggerTitle}
      >
        {triggerLabel}
      </button>
      <dialog
        className={styles.dialog}
        ref={dialog}
        id={id}
        closedby="any"
        aria-labelledby={`${id}-title`}
        onClose={() => {
          setClosedCount((n) => n + 1);
        }}
      >
        <div className={styles.frame}>
          <h2 className={styles.title} id={`${id}-title`}>
            {title}
          </h2>
          <div className={styles.body} key={closedCount}>
            {children}
          </div>
          {/* After the content so that showModal() focuses the content first. */}
          <button className={styles.close} type="button" command="close" commandfor={id}>
            <span aria-hidden="true">&times;</span>
            <span className={text.visuallyHidden}>Close</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
