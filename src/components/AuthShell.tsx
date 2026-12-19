import Link from 'next/link';
import { Reveal } from './Roll';

export function AuthShell({ tab, children }: { tab: 'in' | 'join'; children: React.ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <div className="brand"><div className="mark" />FBN PORTAL</div>
        <Reveal as="h2" text="Your content, from request to delivery." />
        <div className="rule mono mute"><span className="rec">framebynadeem — Montréal</span><span>00:00:00:00</span></div>
      </div>
      <div className="auth-form">
        <Reveal text={tab === 'in' ? 'Sign in' : 'Join your portal'} />
        <p className="mute" style={{ margin: 0 }}>
          {tab === 'in' ? 'Studio and clients sign in here.' : 'Use the code the studio sent you, with any email you like.'}
        </p>
        <nav className="tabs" aria-label="Sign in or join">
          <Link href="/sign-in" className={tab === 'in' ? 'on' : ''} aria-current={tab === 'in' ? 'page' : undefined}>Sign in</Link>
          <Link href="/join" className={tab === 'join' ? 'on' : ''} aria-current={tab === 'join' ? 'page' : undefined}>I have an invite code</Link>
        </nav>
        {children}
        <p className="auth-legal"><Link href="/privacy">Privacy policy</Link> · <Link href="/confidentialite">Confidentialité</Link></p>
      </div>
    </div>
  );
}
