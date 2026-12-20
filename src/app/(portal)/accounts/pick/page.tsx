import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { unseal } from '@/lib/crypto';
import { listPages } from '@/lib/meta';
import { Head } from '@/components/Head';
import { pickPage } from '../actions';

export default async function Pick({ searchParams }: { searchParams: { error?: string } }) {
  const raw = cookies().get('fbn_meta_pick')?.value;
  if (!raw) redirect('/accounts?error=' + encodeURIComponent('That connection expired. Start again.'));
  const pages = await listPages(JSON.parse(unseal(raw)).token);
  return (
    <>
      <Head crumb="FBN / Accounts" title="Which Pages belong to this business?" error={searchParams.error} lede="You manage more than one Facebook Page. Tick every Page this business should post to. Their linked Instagram accounts come with them." />
      <form action={pickPage} className="panel">
        {pages.map((p, i) => (
          <label key={p.id} className="need" style={{ cursor: 'pointer' }}>
            <span><input type="checkbox" name="page" value={p.id} defaultChecked={i === 0} style={{ marginRight: 10 }} />{p.name}</span>
            <span className="mono mute">{p.instagram_business_account ? `Instagram: @${p.instagram_business_account.username ?? 'linked'}` : 'No Instagram linked'}</span>
          </label>
        ))}
        <div style={{ marginTop: 16 }}><button className="btn">Connect these Pages</button></div>
      </form>
    </>
  );
}
