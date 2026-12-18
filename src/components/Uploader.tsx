'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { addAsset } from '@/app/(portal)/more-actions';

/** Uploads straight from the browser to storage (files can be large), then records each one. */
export function Uploader({ clientId }: { clientId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const router = useRouter();
  async function upload(files: FileList) {
    const sb = supabaseBrowser();
    let done = 0, failed: string[] = [];
    for (const f of Array.from(files)) {
      setStatus(`Uploading ${f.name} (${done + 1} of ${files.length})…`);
      const safe = f.name.replace(/[^\w.\-]+/g, '_');
      const path = `${clientId}/${crypto.randomUUID()}-${safe}`;
      const { error } = await sb.storage.from('assets').upload(path, f, { contentType: f.type });
      if (error) { failed.push(f.name); continue; }
      try { await addAsset(path, f.name); done++; } catch { failed.push(f.name); }
    }
    setStatus(failed.length ? `Uploaded ${done}. These didn't go through: ${failed.join(', ')}. Only images and videos under 500 MB are accepted.` : `Uploaded ${done} file${done === 1 ? '' : 's'}.`);
    if (input.current) input.current.value = '';
    router.refresh();
  }
  return (
    <div style={{ marginBottom: 16 }}>
      <label className="btn ghost" style={{ display: 'inline-block' }}>Upload photos or videos
        <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => e.target.files?.length && upload(e.target.files)} />
      </label>
      <p className="mute" role="status" style={{ fontSize: 13 }}>{status}</p>
    </div>
  );
}
