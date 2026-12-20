/** Thin wrapper over the Meta Graph API: Facebook Login, publishing, and what the crawler reads. */
const VERSION = process.env.META_GRAPH_VERSION || 'v25.0';
const GRAPH = `https://graph.facebook.com/${VERSION}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class MetaError extends Error {
  constructor(message: string, public code?: number, public expired = false) { super(message); }
}

export async function graph<T = any>(path: string, params: Record<string, string | undefined>, method: 'GET' | 'POST' = 'GET'): Promise<T> {
  const body = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as [string, string][]);
  const res = await fetch(method === 'GET' ? `${GRAPH}${path}?${body}` : `${GRAPH}${path}`,
    method === 'GET' ? { cache: 'no-store' } : { method, body, cache: 'no-store' });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    throw new MetaError(e.error_user_msg || e.message || `Meta returned ${res.status}`, e.code, e.code === 190);
  }
  return json as T;
}

/** Everything the portal needs. Each one must be approved in Meta's App Review before real clients can connect. */
export const SCOPES = [
  'pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_read_user_content',
  'instagram_basic', 'instagram_content_publish', 'instagram_manage_comments', 'instagram_manage_insights', 'instagram_manage_messages',
  'business_management',
];

const app = () => ({ client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET! });

export function loginUrl(state: string, redirectUri: string) {
  return `https://www.facebook.com/${VERSION}/dialog/oauth?` +
    new URLSearchParams({
      client_id: app().client_id, redirect_uri: redirectUri, state, response_type: 'code',
      // Facebook Login for Business apps ask for permissions through a saved configuration.
      ...(process.env.META_LOGIN_CONFIG_ID
        ? { config_id: process.env.META_LOGIN_CONFIG_ID, override_default_response_type: 'true' }
        : { scope: SCOPES.join(',') }),
    });
}

/** Code → short-lived user token → long-lived user token (~60 days). Page tokens derived from it don't expire. */
export async function exchangeCode(code: string, redirectUri: string) {
  const short = await graph('/oauth/access_token', { ...app(), redirect_uri: redirectUri, code });
  const long = await graph('/oauth/access_token', { ...app(), grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token });
  return long.access_token as string;
}

export type MetaPage = { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } };
export async function listPages(userToken: string): Promise<MetaPage[]> {
  const r = await graph('/me/accounts', { access_token: userToken, fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '100' });
  return r.data ?? [];
}

/* ---------- publishing ---------- */
type Media = { mediaUrl: string | null; isVideo: boolean; caption: string };
export type IgResult = { done: true; id: string } | { done: false; container: string };

/** Instagram needs a container first; videos take time to process, so this can hand back an unfinished container to resume next run. */
export async function publishInstagram(igId: string, token: string, m: Media, container?: string): Promise<IgResult> {
  if (!m.mediaUrl) throw new MetaError('Instagram posts need a photo or video. Attach one from the library.');
  const id = container ?? (await graph(`/${igId}/media`, m.isVideo
    ? { media_type: 'REELS', video_url: m.mediaUrl, caption: m.caption, access_token: token }
    : { image_url: m.mediaUrl, caption: m.caption, access_token: token }, 'POST')).id;
  for (let i = 0; i < (m.isVideo ? 8 : 5); i++) {
    const s = await graph(`/${id}`, { fields: 'status_code', access_token: token });
    if (s.status_code === 'FINISHED') {
      const p = await graph(`/${igId}/media_publish`, { creation_id: id, access_token: token }, 'POST');
      return { done: true, id: p.id };
    }
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new MetaError('Instagram could not process this file. Check its format and size.');
    await sleep(m.isVideo ? 5000 : 1500);
  }
  return { done: false, container: id };
}

export async function publishFacebook(pageId: string, token: string, m: Media): Promise<string> {
  if (!m.mediaUrl) return (await graph(`/${pageId}/feed`, { message: m.caption, access_token: token }, 'POST')).id;
  if (m.isVideo) return (await graph(`/${pageId}/videos`, { file_url: m.mediaUrl, description: m.caption, access_token: token }, 'POST')).id;
  const r = await graph(`/${pageId}/photos`, { url: m.mediaUrl, caption: m.caption, access_token: token }, 'POST');
  return r.post_id ?? r.id;
}

/* ---------- what the crawler reads ---------- */
export type Item = { id: string; text: string; at: string; score: number; link?: string; comments: number };
export type Comment = { id: string; author: string; text: string; at: string; answered: boolean };

export async function igSnapshot(igId: string, token: string, handle: string) {
  const prof = await graph(`/${igId}`, { fields: 'followers_count,username', access_token: token });
  const media = await graph(`/${igId}/media`, { fields: 'id,caption,timestamp,like_count,comments_count,permalink', limit: '12', access_token: token });
  let reach: number | null = null;
  try {
    const r = await graph(`/${igId}/insights`, { metric: 'reach', period: 'day', metric_type: 'total_value', access_token: token });
    reach = r.data?.[0]?.total_value?.value ?? r.data?.[0]?.values?.at(-1)?.value ?? null;
  } catch { /* insights can lag for new accounts */ }
  const items: Item[] = (media.data ?? []).map((m: any) => ({ id: m.id, text: m.caption ?? '', at: m.timestamp, score: (m.like_count ?? 0) + (m.comments_count ?? 0), link: m.permalink, comments: m.comments_count }));
  const me = (prof.username ?? handle.replace('@', '')).toLowerCase();
  const comments = async (mediaId: string): Promise<Comment[]> => {
    const r = await graph(`/${mediaId}/comments`, { fields: 'id,text,username,timestamp,replies{username}', limit: '50', access_token: token });
    return (r.data ?? []).map((c: any) => ({ id: c.id, author: '@' + c.username, text: c.text ?? '', at: c.timestamp,
      answered: (c.replies?.data ?? []).some((x: any) => (x.username ?? '').toLowerCase() === me) || (c.username ?? '').toLowerCase() === me }));
  };
  return { followers: prof.followers_count as number, reach, items, comments };
}

export async function fbSnapshot(pageId: string, token: string) {
  const p = await graph(`/${pageId}`, { fields: 'followers_count,fan_count', access_token: token });
  const posts = await graph(`/${pageId}/posts`, { fields: 'id,message,created_time,permalink_url,comments.summary(true).limit(0),reactions.summary(true).limit(0)', limit: '12', access_token: token });
  const items: Item[] = (posts.data ?? []).map((x: any) => ({ id: x.id, text: x.message ?? '', at: x.created_time, link: x.permalink_url,
    score: (x.reactions?.summary?.total_count ?? 0) + (x.comments?.summary?.total_count ?? 0), comments: x.comments?.summary?.total_count ?? 0 }));
  const comments = async (postId: string): Promise<Comment[]> => {
    const r = await graph(`/${postId}/comments`, { fields: 'id,message,from,created_time,comments{from}', limit: '50', access_token: token });
    return (r.data ?? []).map((c: any) => ({ id: c.id, author: c.from?.name ?? 'Someone', text: c.message ?? '', at: c.created_time,
      answered: c.from?.id === pageId || (c.comments?.data ?? []).some((x: any) => x.from?.id === pageId) }));
  };
  return { followers: (p.followers_count ?? p.fan_count) as number, reach: null as number | null, items, comments };
}

export async function unreadConversations(pageId: string, token: string, platform: 'instagram' | 'messenger') {
  const r = await graph(`/${pageId}/conversations`, { platform, fields: 'id,unread_count,updated_time', limit: '25', access_token: token });
  return (r.data ?? []).filter((c: any) => c.unread_count > 0) as { id: string; unread_count: number; updated_time: string }[];
}

/** Is a published post still there? */
export async function stillLive(externalId: string, token: string) {
  try { await graph(`/${externalId}`, { fields: 'id', access_token: token }); return true; }
  catch (e) { if (e instanceof MetaError && e.expired) throw e; return false; }
}
