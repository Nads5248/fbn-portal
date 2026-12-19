import Link from 'next/link';
import { getMe, getActiveClient } from '@/lib/session';
import { Rail } from '@/components/Rail';

export const dynamic = 'force-dynamic';

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { sb, me } = await getMe();
  const admin = me.role === 'admin';

  if (!admin && !me.client_id) {
    return (
      <div className="notice-page"><div className="panel">
        <h2>Your account isn&apos;t linked to a business</h2>
        <p className="mute">Your access may have been reset. Ask the studio for a new invite code, then join again with it.</p>
        <form action="/auth/signout" method="post"><button className="btn ghost">Sign out</button></form>
      </div></div>
    );
  }

  const active = await getActiveClient();
  const none = Promise.resolve({ count: 0 });
  const [{ data: clients }, { count: unread }, { count: waiting }, { count: toAnswer }, { count: flags }, { count: asks }] = await Promise.all([
    sb.from('clients').select('id, name').is('archived_at', null).order('name'),
    sb.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null),
    active ? sb.from('posts').select('id', { count: 'exact', head: true }).eq('client_id', active).in('stage', admin ? ['changes_requested', 'failed'] : ['awaiting_approval']) : none,
    active ? sb.from('questionnaires').select('id', { count: 'exact', head: true }).eq('client_id', active).is('answers', null).neq('from_party', admin ? 'admin' : 'client') : none,
    admin ? sb.from('crawler_alerts').select('id', { count: 'exact', head: true }).is('handled_at', null) : none,
    admin && active ? sb.from('idea_requests').select('id', { count: 'exact', head: true }).eq('client_id', active).is('answered_at', null) : none,
  ]);
  const business = clients?.find((c) => c.id === active)?.name;

  const items = [
    { href: '/', label: admin ? 'All clients' : 'Overview' },
    { href: '/content', label: 'Content', count: waiting ?? 0 },
    { href: '/messages', label: 'Messages' },
    { href: '/questionnaires', label: 'Questionnaires', count: toAnswer ?? 0 },
    { href: '/ideas', label: 'Ideas', count: asks ?? 0 },
    { href: '/performance', label: 'Performance' },
    { href: '/library', label: 'Library' },
    { href: '/billing', label: 'Billing' },
    { href: '/accounts', label: admin ? 'Accounts' : 'Connected accounts' },
    { href: '/updates', label: 'Updates', count: unread ?? 0 },
    ...(admin ? [{ href: '/crawler', label: 'Crawler', count: flags ?? 0 }, { href: '/clients', label: 'Clients' }, { href: '/activity', label: 'Activity' }] : []),
  ];

  return (
    <>
      <header className="top">
        <Link href="/" className="brand" style={{ textDecoration: 'none' }}><div className="mark" />FBN PORTAL <span>by framebynadeem</span></Link>
        <div className="grow" />
        <div className="who">{me.name} <span className="mute">· {admin ? 'Studio' : business}</span></div>
        <form action="/auth/signout" method="post"><button className="btn ghost small">Sign out</button></form>
      </header>
      <div className="shell">
        <Rail items={items} clients={admin ? clients ?? [] : []} active={active} />
        <main className="main">{children}</main>
      </div>
    </>
  );
}
