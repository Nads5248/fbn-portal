'use client';
import { useState } from 'react';

export function CopyInvite({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn small" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2500); }
      catch { window.prompt('Copy this invite:', text); }
    }}>{done ? 'Copied' : 'Copy invite'}</button>
  );
}
