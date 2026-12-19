'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { setActiveClient } from '@/app/(portal)/actions';
import { Roll } from './Roll';

type Item = { href: string; label: string; count?: number };

export function Rail({ items, clients, active }: { items: Item[]; clients: { id: string; name: string }[]; active: string | null }) {
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <nav className="rail" aria-label="Sections">
      {clients.length > 0 && (
        <div className="switch">
          <p>Working on</p>
          <select value={active ?? ''} disabled={pending} aria-label="Client"
            onChange={(e) => start(async () => { await setActiveClient(e.target.value); router.refresh(); })}>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={`nav ${(i.href === '/' ? path === '/' : path.startsWith(i.href)) ? 'on' : ''}`}>
          <Roll text={i.label} />{i.count ? <i>{i.count}</i> : null}
        </Link>
      ))}
      <Link href="/privacy" className="rail-legal">Privacy policy · Confidentialité</Link>
    </nav>
  );
}
