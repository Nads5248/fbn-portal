'use client';
import { useFormState, useFormStatus } from 'react-dom';
import { join } from './actions';

function Submit() { const { pending } = useFormStatus(); return <button className="btn" disabled={pending}>{pending ? 'Creating your account…' : 'Create my account'}</button>; }

export function JoinForm() {
  const [state, action] = useFormState(join, {} as { error?: string });
  return (
    <form action={action} className="form">
      <label>Invite code from the studio<input type="text" name="code" placeholder="FBN-XXXX-XXXX" autoComplete="off" required style={{ textTransform: 'uppercase' }} /></label>
      <label>Your name<input type="text" name="name" autoComplete="given-name" required /></label>
      <label>Email you want to use<input type="text" name="email" autoComplete="email" inputMode="email" required /></label>
      <label>Choose a password<input type="password" name="password" autoComplete="new-password" placeholder="At least 8 characters" required style={{ width: '100%' }} /></label>
      <p className="err" role="alert">{state.error}</p>
      <Submit />
    </form>
  );
}
