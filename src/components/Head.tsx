import { Reveal } from './Roll';
export function Head({ crumb, title, lede, error, ok }: { crumb: string; title: string; lede?: string; error?: string; ok?: string }) {
  return (
    <>
      <div className="crumb">{crumb.toUpperCase()}</div>
      <Reveal text={title} />
      {lede && <p className="lede">{lede}</p>}
      {error && <div className="banner" role="alert">{error}</div>}
      {ok && <div className="ok-banner" role="status">{ok}</div>}
    </>
  );
}
