# FBN Portal

Client portal for framebynadeem. Clients approve content, answer questionnaires, pick video ideas, see their stats and invoices, and message the studio. Nadeem and Andrew manage every client from one place, and approved posts publish to Instagram and Facebook on their own.

Stack: Next.js 14 (App Router, server actions) · Supabase (Postgres, Auth, Storage) · Meta Graph API · deploys to Vercel.

## What's in it

| Area | Clients | Studio (Nadeem, Andrew) |
|---|---|---|
| Sign-in | Join with a one-time invite code and any email | Create clients, copy invites, new code, reset access |
| Overview | This week's timeline, what needs them, latest stats | All clients: timeline, approvals, flags, messages, billing |
| Content | Approve or ask for changes | Create posts with a library file, move stages, retry, mark live |
| Messages | One thread with the studio | Same thread, both admins see it |
| Questionnaires | Answer the studio's, send their own | Same, the other way |
| Ideas | Pick ("Make this" → becomes a request) or pass; ask for ideas | Suggest ideas, answer requests |
| Performance | Followers, engagement, reach, daily chart | Same, per client |
| Library | Upload photos and videos | Same; files attach to posts |
| Billing | See invoices, pay through a link | Create invoices, mark paid |
| Accounts | Connect Facebook + Instagram | Same |
| Crawler | — | Flags unanswered questions, unread DMs, missing or failed posts, expired access; turns standout posts into ideas |
| Activity | — | Every action, by whom |

## Setup

### 1. Supabase (about 15 minutes)
1. Create a project at supabase.com. Pick the Canada (Central) region.
2. SQL Editor: run `supabase/migrations/0001_init.sql`, then `0002_phase2_3.sql`, then `0003_retention.sql` (deletes crawler flags after 30 days), then `0004_offboarding.sql` (lets people and clients be deleted cleanly), then `0005_multi_account.sql` (several accounts per client, account picking per post, super admin and person-filmed roles).
3. Authentication → Sign In / Providers → Email: turn off "Allow new users to sign up". Clients join through invite codes (the server creates their account), so nobody gets in without one.
4. Authentication → Users → Add user, once for Nadeem and once for Andrew (tick "Auto confirm"). Then in the SQL Editor:
   ```sql
   select make_admin('nadeem@framebynadeem.ca');
   select make_admin('andrew@framebynadeem.ca');
   ```

### 2. Environment variables
Copy `.env.example` to `.env.local` (local) and add the same values in Vercel → Settings → Environment Variables. Generate the two secrets with:
```
openssl rand -base64 32   # TOKEN_ENCRYPTION_KEY
openssl rand -hex 32      # CRON_SECRET
```
Never change `TOKEN_ENCRYPTION_KEY` after accounts are connected. Every saved connection would stop working and have to be reconnected.

### 3. Deploy
Push to GitHub, import the repo in Vercel, add the variables, deploy. Point `portal.framebynadeem.ca` at it (Vercel → Domains) and set `APP_URL` to match.

### 4. Meta app (needed for publishing, stats, comments and DMs)
1. developers.facebook.com → My Apps → Create app → type **Business**. Use the framebynadeem Business portfolio.
2. Add the products **Facebook Login for Business** and **Instagram** (the "API setup with Facebook login" option).
3. Facebook Login → Settings → Valid OAuth Redirect URIs: `https://portal.framebynadeem.ca/api/meta/callback`
4. App settings → Basic: App domain `portal.framebynadeem.ca`, privacy policy URL `https://www.framebynadeem.ca/fr/confidentialite`, and a data deletion instructions URL. Copy the App ID and App Secret into the environment variables.
5. **Use it right away in development mode.** Until Meta approves the app, only people with a role on it can connect. Add Andrew, yourself and your current client as testers (App roles → Roles). Publishing and the crawler then work for those accounts.
6. **App Review, before opening it to every client.** Request these permissions, each with a short screen recording of the portal using it:
   `pages_show_list, pages_read_engagement, pages_manage_posts, pages_read_user_content, pages_messaging, instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_insights, instagram_manage_messages, business_management`.
   Meta also requires **Business Verification**, which needs the registered business name. Review usually takes from a few days to a few weeks.

Each client's Instagram has to be a professional account (Business or Creator) linked to their Facebook Page, and whoever clicks Connect must be an admin of that Page.

### 5. Schedules
- **Crawler:** `vercel.json` runs it daily at 11:00 UTC (6–7 am in Montréal). Vercel sends `CRON_SECRET` automatically.
- **Publishing:** posts should go out within minutes of their time, and Vercel's free plan only allows daily jobs, so run publishing from Supabase every 5 minutes instead. SQL Editor:
  ```sql
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  select cron.schedule('fbn-publish', '*/5 * * * *', $$
    select net.http_get(
      url := 'https://portal.framebynadeem.ca/api/cron/publish',
      headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'));
  $$);
  ```

## How publishing works
- A post goes out when the client has approved it (stage Scheduled), its time has passed, and its platform is connected.
- The job claims due posts in one statement, so two runs can't post the same thing twice.
- Instagram needs a photo or video from the library. Videos publish as Reels; if Instagram is still processing one, the job picks it back up on the next run.
- Facebook can post text only, a photo, or a video.
- If something fails, the post moves to "Didn't go out" with the reason, the crawler logs it, and both admins get notified. Try again or Mark live (posted by hand) from there.

## Known limits
- **TikTok:** posting by hand for now. TikTok's posting API needs its own app audit; the portal tracks those posts and lets you mark them live.
- **Carousels:** a Carousel post publishes its one attached file. Multi-image carousels would need several files per post.
- **DMs:** the crawler flags unread conversations. Replying still happens in Instagram or Messenger.
- **Card payments:** invoices take a Stripe payment link you paste in. Payments aren't detected automatically; mark them paid.

## Security
- Row-level security on every table: a client's session can only read its own business, and changes posts only through `approve_post`, `request_changes` and `plan_idea`.
- Meta tokens are encrypted (AES-256-GCM) before they're stored, in a table no browser session can read. The Facebook Login state is signed and tied to the user who started it.
- Invite codes are `FBN-XXXX-XXXX`, single use, and claimed atomically.
- The cron endpoints need `CRON_SECRET`.

## Layout
```
supabase/migrations/       0001 schema + security, 0002 phase 2–3 additions
src/lib/jobs.ts            publishing + crawler
src/lib/meta.ts            Meta Graph API (login, publish, stats, comments, DMs)
src/lib/connect.ts         saving a connected Page + Instagram (encrypted token)
src/lib/crypto.ts          token encryption, signed login state
src/app/api/meta/          Facebook Login start + callback
src/app/api/cron/          publish + crawl endpoints
src/app/(portal)/          every page behind sign-in; actions.ts + more-actions.ts are the server actions
```
