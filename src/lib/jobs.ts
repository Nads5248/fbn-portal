/**
 * Background jobs, run by cron (see README) or the "Run now" button.
 * They use the service role, so they only ever run on the server.
 */
import { supabaseAdmin } from './supabase/admin';
import { unseal } from './crypto';
import { MetaError, publishInstagram, publishFacebook, igSnapshot, fbSnapshot, unreadConversations, stillLive } from './meta';
import { ymd } from './time';

type Db = ReturnType<typeof supabaseAdmin>;
type Account = { id: string; client_id: string; platform: string; external_id: string; page_id: string | null; handle: string | null; token: string };
const HOUR = 3600_000;
const clip = (s: string, n = 120) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const label = (p: string) => p === 'instagram' ? 'Instagram' : p === 'facebook' ? 'Facebook' : p;

async function accounts(db: Db, clientId?: string): Promise<Account[]> {
  let q = db.from('social_accounts').select('id, client_id, platform, external_id, page_id, handle, social_tokens(access_token)');
  if (clientId) q = q.eq('client_id', clientId);
  const { data } = await q;
  return (data ?? []).flatMap((a: any) => {
    const t = Array.isArray(a.social_tokens) ? a.social_tokens[0] : a.social_tokens;
    return t?.access_token ? [{ ...a, token: unseal(t.access_token) }] : [];
  });
}

async function notifyAdmins(db: Db, clientId: string | null, body: string, link: string) {
  const { data } = await db.from('profiles').select('id').eq('role', 'admin');
  if (data?.length) await db.from('notifications').insert(data.map((a) => ({ recipient_id: a.id, client_id: clientId, body, link })));
}
async function notifyClient(db: Db, clientId: string, body: string, link: string) {
  const { data } = await db.from('profiles').select('id').eq('client_id', clientId).eq('role', 'client');
  if (data?.length) await db.from('notifications').insert(data.map((a) => ({ recipient_id: a.id, client_id: clientId, body, link })));
}
const log = (db: Db, clientId: string | null, body: string) => db.from('activity_log').insert({ client_id: clientId, actor_id: null, body });

/** Adds an alert unless one with the same reference already exists. Returns true if it was new. */
async function alert(db: Db, clientId: string, kind: string, body: string, ref: string) {
  const { data } = await db.from('crawler_alerts').upsert({ client_id: clientId, kind, body, external_ref: ref }, { onConflict: 'external_ref', ignoreDuplicates: true }).select('id');
  return (data?.length ?? 0) > 0;
}

/* ================= publishing ================= */
export async function publishDue() {
  const db = supabaseAdmin();
  // Claim due posts in one statement so overlapping runs can't post twice.
  const { data: due } = await db.from('posts').update({ stage: 'publishing' })
    .eq('stage', 'scheduled').lte('scheduled_for', new Date().toISOString())
    .select('id, client_id, platform, caption, asset_id, external_id, clients(name)');
  const results: { id: string; outcome: string }[] = [];

  for (const p of (due ?? []) as any[]) {
    const platform = String(p.platform).toLowerCase();
    try {
      if (platform === 'tiktok') throw new MetaError("TikTok publishing isn't connected yet. Post it by hand, then mark it live.");
      const acct = (await accounts(db, p.client_id)).find((a) => a.platform === platform);
      if (!acct) throw new MetaError(`${label(platform)} isn't connected for ${p.clients?.name}. They can connect it on the Accounts page.`);

      let mediaUrl: string | null = null, isVideo = false;
      if (p.asset_id) {
        const { data: asset } = await db.from('assets').select('storage_path, name').eq('id', p.asset_id).single();
        if (asset) {
          const { data: signed } = await db.storage.from('assets').createSignedUrl(asset.storage_path, 2 * 3600);
          mediaUrl = signed?.signedUrl ?? null;
          isVideo = /\.(mp4|mov|m4v|webm)$/i.test(asset.name);
        }
      }
      const media = { mediaUrl, isVideo, caption: p.caption };

      let externalId: string;
      if (platform === 'instagram') {
        const resume = p.external_id?.startsWith('container:') ? p.external_id.slice(10) : undefined;
        const r = await publishInstagram(acct.external_id, acct.token, media, resume);
        if (!r.done) { // video still processing: hand back to the queue, resume next run
          await db.from('posts').update({ stage: 'scheduled', external_id: 'container:' + r.container }).eq('id', p.id);
          results.push({ id: p.id, outcome: 'processing' });
          continue;
        }
        externalId = r.id;
      } else {
        externalId = await publishFacebook(acct.external_id, acct.token, media);
      }

      await db.from('posts').update({ stage: 'live', external_id: externalId, change_note: null }).eq('id', p.id);
      await log(db, p.client_id, `Published a post on ${label(platform)}`);
      await notifyClient(db, p.client_id, `Your post went live on ${label(platform)}.`, '/content?stage=live');
      results.push({ id: p.id, outcome: 'live' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error';
      const why = e instanceof MetaError && e.expired ? `${label(platform)} needs to be reconnected for ${p.clients?.name}.` : msg;
      await db.from('posts').update({ stage: 'failed', change_note: why }).eq('id', p.id);
      await alert(db, p.client_id, 'post_check', `A ${label(platform)} post didn't go out: ${why}`, `fail:${p.id}:${Date.now()}`);
      await notifyAdmins(db, p.client_id, `A post for ${p.clients?.name} didn't go out. ${why}`, '/content?stage=failed');
      results.push({ id: p.id, outcome: 'failed: ' + why });
    }
  }
  return results;
}

/* ================= crawler ================= */
export async function crawlAll() {
  const db = supabaseAdmin();
  const now = Date.now();
  const today = ymd(new Date());
  const { data: clients } = await db.from('clients').select('id, name');
  const name = (id: string) => clients?.find((c) => c.id === id)?.name ?? 'a client';
  let flagged = 0, checked = 0;

  for (const a of await accounts(db)) {
    checked++;
    try {
      const snap = a.platform === 'instagram' ? await igSnapshot(a.external_id, a.token, a.handle ?? '')
        : a.platform === 'facebook' ? await fbSnapshot(a.external_id, a.token) : null;
      if (!snap) continue;

      // 1. Stats
      const recent = snap.items.slice(0, 10);
      const avg = recent.length ? recent.reduce((s, i) => s + i.score, 0) / recent.length : 0;
      const engagement = snap.followers ? Math.round((avg / snap.followers) * 10000) / 100 : null;
      await db.from('account_stats').upsert({ client_id: a.client_id, platform: a.platform, captured_on: today,
        followers: snap.followers ?? null, reach: snap.reach, engagement_rate: engagement }, { onConflict: 'client_id,platform,captured_on' });

      // 2. Unanswered questions in comments (posts from the last 7 days, comments from the last 3)
      for (const item of snap.items.filter((i) => i.comments > 0 && now - Date.parse(i.at) < 7 * 24 * HOUR)) {
        for (const c of await snap.comments(item.id)) {
          if (c.answered || now - Date.parse(c.at) > 72 * HOUR || !c.text.includes('?')) continue;
          if (await alert(db, a.client_id, 'comment', `${c.author} asked on ${label(a.platform)}: "${clip(c.text)}"`, `comment:${c.id}`)) flagged++;
        }
      }

      // 3. Unread DMs
      if (a.page_id) {
        try {
          for (const conv of await unreadConversations(a.page_id, a.token, a.platform === 'instagram' ? 'instagram' : 'messenger')) {
            if (await alert(db, a.client_id, 'dm', `${conv.unread_count} unread ${label(a.platform)} message${conv.unread_count > 1 ? 's' : ''} in a conversation.`, `dm:${conv.id}:${conv.updated_time}`)) flagged++;
          }
        } catch (e) { if (e instanceof MetaError && e.expired) throw e; /* messaging permission not granted yet */ }
      }

      // 4. Content ideas from what's working: a recent post well above the account's usual
      const best = [...recent].sort((x, y) => y.score - x.score)[0];
      if (best && recent.length >= 4 && avg > 0 && best.score >= avg * 1.8 && now - Date.parse(best.at) < 30 * 24 * HOUR) {
        const times = Math.round((best.score / avg) * 10) / 10;
        const { data: added } = await db.from('ideas').upsert({ client_id: a.client_id, source: 'crawler', external_ref: `idea:${best.id}`,
          title: `More like your ${label(a.platform)} post from ${ymd(best.at)}`,
          body: `It got ${times}× your usual likes and comments${best.text ? `: "${clip(best.text, 90)}"` : ''}. A follow-up in the same style is a safe bet.` },
          { onConflict: 'external_ref', ignoreDuplicates: true }).select('id');
        if (added?.length) await notifyClient(db, a.client_id, 'There is a new video idea based on what is working for you.', '/ideas');
      }

      // 5. Published posts still up
      const { data: live } = await db.from('posts').select('id, external_id').eq('client_id', a.client_id).eq('platform', label(a.platform))
        .eq('stage', 'live').gte('updated_at', new Date(now - 48 * HOUR).toISOString()).not('external_id', 'is', null);
      for (const p of live ?? []) {
        if (!(await stillLive(p.external_id!, a.token)) && await alert(db, a.client_id, 'post_check', `A post marked live on ${label(a.platform)} can no longer be found. It may have been deleted.`, `gone:${p.id}`)) flagged++;
      }
    } catch (e) {
      if (e instanceof MetaError && e.expired) {
        if (await alert(db, a.client_id, 'account', `${label(a.platform)} access expired for ${name(a.client_id)}. They need to reconnect on the Accounts page.`, `expired:${a.id}:${today}`)) {
          flagged++;
          await notifyClient(db, a.client_id, `Your ${label(a.platform)} connection expired. Reconnect it so we can keep posting.`, '/accounts');
        }
      } else if (await alert(db, a.client_id, 'account', `The crawler couldn't read ${label(a.platform)} for ${name(a.client_id)}: ${clip(e instanceof Error ? e.message : String(e))}`, `error:${a.id}:${today}`)) flagged++;
    }
  }

  // 6. Scheduled posts that should have gone out more than 30 minutes ago
  const { data: late } = await db.from('posts').select('id, client_id').eq('stage', 'scheduled').lt('scheduled_for', new Date(now - 0.5 * HOUR).toISOString());
  for (const p of late ?? []) if (await alert(db, p.client_id, 'post_check', "A scheduled post didn't go out on time. Check that publishing is running.", `late:${p.id}`)) flagged++;

  await log(db, null, `Crawler ran: ${checked} account${checked === 1 ? '' : 's'} checked, ${flagged} new flag${flagged === 1 ? '' : 's'}`);
  if (flagged) await notifyAdmins(db, null, `The crawler flagged ${flagged} new item${flagged === 1 ? '' : 's'}.`, '/crawler');
  return { checked, flagged };
}
