// Compte : profil, adresse email, mot de passe, déconnexion, suppression.
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuthMutations, useMe } from '../api/queries';
import { Button, ErrorState, Field, Panel, SectionHeader, Skeleton, inputCls } from '../components/ui/primitives';
import { useToast } from '../components/ui/Toasts';
import { date } from '../lib/format';

export default function Account() {
  const me = useMe();
  const m = useAuthMutations();
  const toast = useToast();
  const navigate = useNavigate();
  const user = me.data?.user;
  const [profile, setProfile] = useState<{ displayName: string; email: string; currentPassword: string } | null>(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [del, setDel] = useState('');
  const [errors, setErrors] = useState<Record<string, Record<string, string>>>({});

  if (me.isLoading) return <Skeleton className="h-64" />;
  if (me.isError) return <ErrorState error={me.error} retry={() => me.refetch()} />;
  if (!user) return <Navigate to="/connexion" state={{ from: '/compte' }} replace />;
  const p = profile ?? { displayName: user.display_name, email: user.email, currentPassword: '' };

  const fail = (key: string) => (err: unknown) => {
    if (err instanceof ApiError) {
      setErrors((e) => ({ ...e, [key]: err.details ?? { _: err.message } }));
      toast(err.message, '⚠️', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-3xl animate-rise">
      <SectionHeader icon="👤" title="Mon compte" sub={`Membre depuis le ${date(user.created_at)}`} action={<Button size="sm" onClick={() => m.logout.mutate(undefined, { onSuccess: () => navigate('/') })}>Se déconnecter</Button>} />

      <Panel>
        <h2 className="mb-4 text-lg font-bold">Profil</h2>
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setErrors((x) => ({ ...x, profile: {} }));
            m.updateProfile.mutate(
              { displayName: p.displayName, email: p.email, currentPassword: p.currentPassword || undefined },
              { onSuccess: () => { toast('Profil mis à jour', '✅'); setProfile(null); }, onError: fail('profile') },
            );
          }}
        >
          <Field label="Pseudo" error={errors.profile?.displayName}>
            <input className={inputCls} value={p.displayName} onChange={(e) => setProfile({ ...p, displayName: e.target.value })} />
          </Field>
          <Field label="Email" error={errors.profile?.email}>
            <input className={inputCls} type="email" value={p.email} onChange={(e) => setProfile({ ...p, email: e.target.value })} />
          </Field>
          {p.email.trim().toLowerCase() !== user.email && (
            <Field label="Mot de passe actuel" hint="Requis pour changer d'adresse email">
              <input className={inputCls} type="password" autoComplete="current-password" value={p.currentPassword} onChange={(e) => setProfile({ ...p, currentPassword: e.target.value })} />
            </Field>
          )}
          <div className="md:col-span-2">
            <Button type="submit" variant="primary" size="sm" disabled={m.updateProfile.isPending}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Panel>

      <Panel className="mt-5">
        <h2 className="mb-1 text-lg font-bold">Mot de passe</h2>
        <p className="mb-4 text-sm text-muted">Changer de mot de passe déconnecte tes autres appareils.</p>
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            m.changePassword.mutate(pw, { onSuccess: () => { toast('Mot de passe modifié', '🔐'); setPw({ currentPassword: '', newPassword: '' }); }, onError: fail('pw') });
          }}
        >
          <Field label="Mot de passe actuel">
            <input className={inputCls} type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          </Field>
          <Field label="Nouveau mot de passe" error={errors.pw?.newPassword} hint="10 caractères minimum, lettres et chiffres ou symboles">
            <input className={inputCls} type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
          </Field>
          <div className="md:col-span-2">
            <Button type="submit" size="sm" disabled={m.changePassword.isPending || !pw.currentPassword || !pw.newPassword}>
              Changer le mot de passe
            </Button>
          </div>
        </form>
      </Panel>

      <Panel className="mt-5 border-ball/30">
        <h2 className="mb-1 text-lg font-bold">Supprimer mon compte</h2>
        <p className="mb-4 text-sm text-muted">Supprime définitivement ton compte, ta collection et tes alertes. Cette action est irréversible.</p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!window.confirm('Supprimer définitivement ton compte et ta collection ?')) return;
            m.deleteAccount.mutate({ password: del }, { onSuccess: () => { toast('Compte supprimé', '👋'); navigate('/'); }, onError: fail('del') });
          }}
        >
          <div className="min-w-64 flex-1">
            <Field label="Mot de passe pour confirmer">
              <input className={inputCls} type="password" autoComplete="current-password" value={del} onChange={(e) => setDel(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" variant="danger" size="sm" disabled={!del || m.deleteAccount.isPending}>
            Supprimer mon compte
          </Button>
        </form>
      </Panel>
    </div>
  );
}
