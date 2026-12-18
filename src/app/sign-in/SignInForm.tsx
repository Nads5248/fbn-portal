'use client';
import { useFormState, useFormStatus } from 'react-dom';
import { signIn } from './actions';

function Submit() { const { pending } = useFormStatus(); return <button className="btn" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>; }

export function SignInForm() {
  const [state, action] = useFormState(signIn, {} as { error?: string });
  return (
    <form action={action} className="form">
      <label>Email<input type="text" name="email" autoComplete="email" inputMode="email" required /></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required style={{ width: '100%' }} /></label>
      <p className="err" role="alert">{state.error}</p>
      <Submit />
    </form>
  );
}
