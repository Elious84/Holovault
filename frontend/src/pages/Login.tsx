// Connexion et création de compte.
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuthMutations, useMe } from '../api/queries';
import { Button, Field, Panel, Segmented, inputCls } from '../components/ui/primitives';
import { useToast } from '../components/ui/Toasts';

export default function Login() {
  const me = useMe();
  const { login, register } = useAuthMutations();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ email: '', password: '', displayName: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/collection';
  const toast = useToast();

  if (me.data?.user) return <Navigate to={from} replace />;
  const pending = login.isPending || register.isPending;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setMessage(null);
    try {
      const r = mode === 'login' ? await login.mutateAsync({ email: form.email, password: form.password }) : await register.mutateAsync(form);
      toast(`Bienvenue ${r.user.display_name} !`, '👋');
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setMessage(err.message);
        if (err.details) setErrors(err.details);
      } else setMessage('Erreur inattendue');
    }
  };

  return (
    <div className="mx-auto max-w-md animate-rise">
      <div className="mb-6 text-center">
        <span className="pokeball mx-auto block size-14" />
        <h1 className="mt-4 font-display text-4xl tracking-wide">{mode === 'login' ? 'Connexion' : 'Créer un compte'}</h1>
        <p className="mt-1.5 text-muted">Ta collection, tes prix d'achat et tes alertes, enregistrés dans la base locale.</p>
      </div>
      <Panel>
        <div className="mb-5 flex justify-center">
          <Segmented label="Mode" value={mode} onChange={(m) => { setMode(m); setMessage(null); setErrors({}); }} options={[{ id: 'login', label: 'Se connecter' }, { id: 'register', label: 'Créer un compte' }]} />
        </div>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          {mode === 'register' && (
            <Field label="Pseudo" error={errors.displayName}>
              <input className={inputCls} autoComplete="nickname" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required minLength={2} maxLength={40} />
            </Field>
          )}
          <Field label="Email" error={errors.email}>
            <input className={inputCls} type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Mot de passe" error={errors.password} hint={mode === 'register' ? '10 caractères minimum, lettres et chiffres ou symboles' : undefined}>
            <input className={inputCls} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </Field>
          {message && (
            <p role="alert" className="rounded-xl border border-ball/40 bg-ball/10 px-3 py-2 text-sm">
              {message}
            </p>
          )}
          <Button type="submit" variant="primary" disabled={pending}>
            {mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
          </Button>
        </form>
      </Panel>
      <p className="mt-4 text-center text-xs text-dim">Mot de passe haché (scrypt), session dans un cookie sécurisé. Aucune donnée n'est envoyée à un service tiers.</p>
    </div>
  );
}
