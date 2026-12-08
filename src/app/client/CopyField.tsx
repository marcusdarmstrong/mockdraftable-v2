'use client';

import { useId, useState } from 'react';

import { Button } from '../ui/Button.tsx';
import { cx } from '../ui/cx.ts';

import field from '../ui/forms.module.css';
import styles from './CopyField.module.css';

export function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, 1500);
  };
  return (
    <div className={styles.root}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.row}>
        <textarea
          className={cx(field.input, styles.code)}
          id={id}
          readOnly
          rows={3}
          value={value}
          onFocus={(e) => {
            e.target.select();
          }}
        />
        <Button
          // If clipboard access is denied, the textarea is still selectable.
          onClick={() => {
            copy().catch(console.error);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </div>
  );
}
