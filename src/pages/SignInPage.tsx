import { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { useOrders } from '../context/OrdersContext';
import { AUTHORIZED_EMAIL } from '../firebase';

export function SignInPage() {
  const { signIn, signInWithGoogle, sendPasswordReset, authError } = useOrders();
  const [email, setEmail] = useState(AUTHORIZED_EMAIL);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const displayError = errorMsg || authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetNotice(null);
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Please enter your work email and password.');
      return;
    }

    setSubmitting(true);
    const res = await signIn(email, password, rememberDevice);
    setSubmitting(false);

    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleGoogleSignIn = async () => {
    setResetNotice(null);
    setErrorMsg(null);
    setSubmitting(true);
    const res = await signInWithGoogle();
    setSubmitting(false);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg(null);
    setResetNotice(null);
    const res = await sendPasswordReset(email);
    if (res.ok) {
      setResetNotice(
        `Password reset email sent to ${AUTHORIZED_EMAIL}.`
      );
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center p-6 md:p-page-margin gap-gutter-lg bg-gradient-to-br from-light-surface via-light-surface-variant/60 to-light-primary/15 overflow-hidden">
      {/* Large Watermark Logo Behind Card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
      >
        <BrandLogo
          decorative
          className="w-[880px] max-w-[85vw] h-auto object-contain opacity-10 select-none"
        />
      </div>

      {/* Centered Auth Card */}
      <main className="relative z-10 w-full max-w-md bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-8 flex flex-col gap-6">
        <header className="flex flex-col items-start gap-4">
          <BrandLogo className="h-9 w-auto object-contain" />
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-light-on-surface text-balance">
              Sign in to Order Management
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              Access wholesale purchase orders, dispatch schedules, and party accounts.
            </p>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">
              Work email
            </span>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={AUTHORIZED_EMAIL}
              required
              disabled={submitting}
              className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="font-label text-label-md text-light-on-surface"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => void handlePasswordReset()}
                className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative flex items-center">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Enter your password"
                required
                disabled={submitting}
                className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest pl-3 pr-10 py-2 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:text-light-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary cursor-pointer"
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  aria-hidden="true"
                >
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          {resetNotice && (
            <p
              role="status"
              className="rounded-DEFAULT bg-success-container text-on-success-container px-3 py-2 font-body text-body-sm"
            >
              {resetNotice}
            </p>
          )}

          {displayError && (
            <p
              role="alert"
              className="rounded-DEFAULT bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-body-sm"
            >
              {displayError}
            </p>
          )}

          <label className="inline-flex items-center gap-2 cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              disabled={submitting}
              className="rounded-sm border-light-outline text-light-primary focus:ring-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Keep me signed in on this device
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 ease-out cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="font-label text-label-lg">
              {submitting ? 'Signing in...' : 'Sign in'}
            </span>
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-light-outline-variant" />
            <span className="px-3 font-body text-body-sm text-light-on-surface-variant">
              or
            </span>
            <div className="flex-grow border-t border-light-outline-variant" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 ease-out cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span className="font-label text-label-lg">Continue with Google</span>
          </button>
        </form>
      </main>

      <footer className="relative z-10 text-center text-body-sm text-light-on-surface-variant">
        <span>Glitera Ceramic · Wholesale Order Management</span>
      </footer>
    </div>
  );
}
