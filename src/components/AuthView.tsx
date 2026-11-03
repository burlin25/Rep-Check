import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, LoaderCircle, MoveUpRight } from 'lucide-react';
import { api } from '../lib/api';
import { getSavedAccounts } from '../lib/storage';

interface AuthViewProps {
  onAuthenticated: () => Promise<void>;
}

export default function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasLegacyAccounts] = useState(() => getSavedAccounts().length > 0);
  const submittingRef = useRef(false);
  const isSignup = mode === 'signup';

  function changeMode(nextMode: 'signup' | 'signin') {
    setMode(nextMode);
    setPassword('');
    setError('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    setError('');

    if (isSignup && (!name.trim() || !/^[a-zA-Z0-9_][a-zA-Z0-9_.]{2,23}$/.test(handle.trim()))) {
      setError('Add your name and choose a username with 3–24 letters, numbers, underscores, or dots.');
      return;
    }
    if (!isSignup && !identifier.trim()) {
      setError('Enter your email or username to sign in.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await api(isSignup ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: isSignup
          ? { name: name.trim(), handle: handle.trim().toLowerCase(), email: email.trim(), password }
          : { identifier: identifier.trim(), password },
      });
      await onAuthenticated();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Something went wrong. Please try again.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section className="panel auth-card w-full max-w-[440px] p-6 sm:p-8" aria-labelledby="auth-title">
      <div className="mb-8 flex items-center justify-between">
        <span className="text-[28px] font-extrabold italic tracking-[-0.08em] text-white">repcheck<span className="text-[#ff6257]">.</span></span>
        <MoveUpRight size={21} className="text-[#ff6257]" aria-hidden="true" />
      </div>

      <h1 id="auth-title" className="text-[27px] font-bold leading-tight tracking-tight text-white">
        {isSignup ? 'Your people. Your progress.' : 'Good to have you back.'}
      </h1>
      <p className="muted mt-3 text-sm leading-6">
        {isSignup ? 'Share your workouts, find your crew, and keep showing up together.' : 'Sign in to catch up with your crew and share what you’re working on.'}
      </p>

      <div className="my-6 flex gap-1 rounded-xl bg-black/20 p-1" aria-label="Account options">
        <button type="button" aria-pressed={isSignup} disabled={isSubmitting} onClick={() => changeMode('signup')}
          className={'flex-1 rounded-lg py-2.5 text-sm font-semibold transition-colors ' + (isSignup ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white')}>
          Create account
        </button>
        <button type="button" aria-pressed={!isSignup} disabled={isSubmitting} onClick={() => changeMode('signin')}
          className={'flex-1 rounded-lg py-2.5 text-sm font-semibold transition-colors ' + (!isSignup ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white')}>
          Sign in
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={isSubmitting}>
        <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
          {isSignup ? (
            <>
              <div>
                <label className="field-label" htmlFor="auth-name">Your name</label>
                <input id="auth-name" name="name" className="field" placeholder="How should we call you?" autoComplete="name"
                  value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required />
              </div>
              <div>
                <label className="field-label" htmlFor="auth-handle">Username</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" aria-hidden="true">@</span>
                  <input id="auth-handle" name="username" className="field" style={{ paddingLeft: 34 }} placeholder="yourname" autoComplete="username"
                    autoCapitalize="none" spellCheck={false} value={handle} onChange={(event) => setHandle(event.target.value.replace(/^@/, ''))}
                    pattern="[a-zA-Z0-9_][a-zA-Z0-9_.]{2,23}" title="3–24 letters, numbers, underscores, or dots" minLength={3} maxLength={24} required aria-describedby="handle-help" />
                </div>
                <p id="handle-help" className="mt-1.5 text-xs text-zinc-500">3–24 letters, numbers, underscores, or dots.</p>
              </div>
              <div>
                <label className="field-label" htmlFor="auth-email">Email address</label>
                <input id="auth-email" name="email" type="email" className="field" placeholder="you@example.com" autoComplete="email"
                  autoCapitalize="none" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
              </div>
            </>
          ) : (
            <div>
              <label className="field-label" htmlFor="auth-identifier">Email or username</label>
              <input id="auth-identifier" name="username" className="field" placeholder="you@example.com or @yourname" autoComplete="username"
                autoCapitalize="none" spellCheck={false} value={identifier} onChange={(event) => setIdentifier(event.target.value)} maxLength={254} required />
            </div>
          )}
          <div>
            <label className="field-label" htmlFor="auth-password">Password</label>
            <input id="auth-password" name="password" type="password" className="field" placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
              autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)}
              minLength={isSignup ? 8 : undefined} maxLength={128} required />
          </div>
        </fieldset>

        {error && <p className="error-message" role="alert">{error}</p>}

        <button type="submit" className="button-primary flex w-full items-center justify-center gap-2" disabled={isSubmitting}>
          {isSubmitting ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
          {isSubmitting ? (isSignup ? 'Creating your account…' : 'Signing you in…') : (isSignup ? 'Find your people' : 'Sign in')}
        </button>
      </form>

      {hasLegacyAccounts && (
        <p className="muted mt-5 border-t border-white/[0.07] pt-5 text-xs leading-5">
          Used RepCheck on this browser before? Create a new account to join the shared community. Your previous browser-only profile can’t sign in here.
        </p>
      )}
      <p className="mt-5 text-center text-xs text-zinc-500">A little accountability. A lot of progress.</p>
    </section>
  );
}
