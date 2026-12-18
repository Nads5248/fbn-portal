export const TZ = 'America/Toronto';
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const ymd = (d: Date | string) => dayFmt.format(new Date(d));
export const hm = (d: Date | string) => timeFmt.format(new Date(d));
export const stamp = (d: Date | string) => `${ymd(d)} ${hm(d)}`;

export function addDays(base: Date, n: number) { const d = new Date(base); d.setUTCDate(d.getUTCDate() + n); return d; }

/** "2027-01-05" + "09:30" in Montréal time → the matching UTC instant. */
export function fromLocal(date: string, time: string) {
  const guess = new Date(`${date}T${time || '12:00'}:00Z`);
  const local = new Date(guess.toLocaleString('en-US', { timeZone: TZ }));
  const utc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() + (utc.getTime() - local.getTime()));
}
