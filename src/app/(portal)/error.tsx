'use client';
export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="panel">
      <h2>This page didn&apos;t load</h2>
      <p className="mute">It may be a connection problem. Try again, and if it keeps happening, sign out and back in.</p>
      <button className="btn" onClick={reset}>Try again</button>
    </div>
  );
}
