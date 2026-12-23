import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight, LogIn, LogOut, Radio, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { InlineError } from '../components/common';
import { BrandMark } from '../components/Brand';

export default function LoginPage() {
  const { viewer, signIn, signOut, service } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLocal = service.mode === 'local';

  const submit = async (e?: FormEvent, overrideEmail?: string, overridePassword?: string) => {
    e?.preventDefault();
    const targetEmail = (overrideEmail ?? email).trim();
    const targetPassword = overridePassword ?? password;
    if (!targetEmail || !targetPassword) {
      setError('Enter both email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(targetEmail, targetPassword);
      const nextViewer = await service.getViewer();
      toast.success(`Signed in as ${nextViewer?.display_name || targetEmail}`);
      if (from) navigate(from, { replace: true });
      else navigate(nextViewer?.role === 'admin' ? '/admin' : '/live', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  if (viewer) {
    return (
      <div className="page-enter mx-auto flex min-h-[65vh] max-w-lg items-center px-4 py-14 sm:px-6">
        <div className="glass w-full rounded-[2rem] p-7 text-center sm:p-9">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F28316]/45 bg-[#E15F03]/15 text-[#F28316]">
            {viewer.role === 'admin' ? <ShieldCheck size={24} /> : <Users size={24} />}
          </div>
          <div className="mt-4 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F28316]">Signed in</div>
          <h1 className="mt-2 font-pixel text-xl uppercase text-[#D7D7D7]">{viewer.display_name}</h1>
          <p className="mt-2 text-sm text-[#D7D7D7]/65">
            {viewer.role === 'admin'
              ? 'You\'ve got full run of the auction desk.'
              : `You're bidding for ${viewer.team_name || 'unassigned team'}.`}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link to={viewer.role === 'admin' ? '/admin' : '/live'} className="btn-primary w-full">
              {viewer.role === 'admin' ? <ShieldCheck size={15} /> : <Radio size={15} />}
              {viewer.role === 'admin' ? 'Open Admin Console' : 'Go to Live Auction'}
            </Link>
            <button
              type="button"
              className="btn-ghost w-full"
              onClick={async () => {
                await signOut();
                toast.info('Signed out.');
              }}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-lg">
        {/* Form Card */}
        <div className="glass rounded-[2rem] p-6 sm:p-8">
          <BrandMark />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-pixel text-2xl uppercase leading-snug text-[#D7D7D7]">Sign in to bid</h1>
            {isLocal && (
              <button
                type="button"
                disabled={busy}
                onClick={() => { void submit(undefined, 'admin@demo.local', 'admin123'); }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F28316]/40 bg-[#E15F03]/15 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#F28316] transition-colors hover:border-[#F28316]/70 hover:bg-[#E15F03]/25 disabled:opacity-50"
              >
                <ShieldCheck size={12} /> Admin login
              </button>
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#D7D7D7]/65">
            Team leaders, sign in to bid for your team. Admins, sign in to run the show.
          </p>

          <form onSubmit={(e) => { void submit(e); }} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/65">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className="field"
                placeholder="leader1@demo.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#D7D7D7]/65">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                className="field"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
            </div>

            <InlineError message={error} />

            <button type="submit" className="btn-primary w-full !min-h-12" disabled={busy}>
              <LogIn size={16} /> {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-6 border-t border-[#D7D7D7]/10 pt-5 text-xs text-[#D7D7D7]/50">
            Just watching?{' '}
            <Link to="/live" className="font-semibold text-[#D7D7D7] hover:text-[#F28316]">
              Watch the live room <ArrowRight size={12} className="inline" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
