import Link from 'next/link';
import { addDays, hm, ymd } from '@/lib/time';
import { needsDecision } from '@/lib/stages';

export type TimelinePost = { id: string; client_id: string; scheduled_for: string; caption: string; platform: string; stage: string };
const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** The week as an edit timeline: yesterday → five days out, red playhead at now. */
export function Timeline({ posts, names }: { posts: TimelinePost[]; names?: Record<string, string> }) {
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => ymd(addDays(now, i - 1)));
  const minutes = Number(hm(now).slice(0, 2)) * 60 + Number(hm(now).slice(3));
  const playhead = ((1 + minutes / 1440) / 7) * 100;
  return (
    <div className="seq">
      <div className="seq-head"><span className="mono">SEQUENCE — {days[0]} → {days[6]}</span><span className="mono mute">Red edge = needs a decision</span></div>
      <div className="seq-grid">
        {days.map((d, i) => {
          const dow = DOW[new Date(d + 'T12:00:00Z').getUTCDay()];
          const clips = posts.filter((p) => ymd(p.scheduled_for) === d).sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for));
          return (
            <div key={d} className={`day ${i === 1 ? 'today' : ''}`}>
              <div className="tick">{dow} {d.slice(8)}</div>
              {clips.map((p) => (
                <Link key={p.id} href={names ? `/go?c=${p.client_id}&to=${encodeURIComponent('/content?stage=' + p.stage)}` : `/content?stage=${p.stage}`}
                  className={`clip ${needsDecision(p.stage) ? 'wait' : ''} ${p.stage === 'live' ? 'live' : ''}`} style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
                  <span className="mono">{hm(p.scheduled_for)} {p.platform.slice(0, 2).toUpperCase()}{names ? ` · ${names[p.client_id]?.split(' ')[0] ?? ''}` : ''}</span>
                  {p.caption.length > 46 ? p.caption.slice(0, 46) + '…' : p.caption}
                </Link>
              ))}
            </div>
          );
        })}
        <div className="playhead" style={{ left: `${playhead}%` }} aria-hidden />
      </div>
    </div>
  );
}
