// Routes de l'application (pages chargées à la demande) et filet de sécurité en cas d'erreur d'affichage.
import { Component, lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { Button, EmptyState, Skeleton } from './components/ui/primitives';

const Admin = lazy(() => import('./pages/Admin'));
const Extensions = lazy(() => import('./pages/Extensions'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Results = lazy(() => import('./pages/Results'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Explore = lazy(() => import('./pages/Explore'));
const CardPage = lazy(() => import('./pages/CardPage'));
const Deals = lazy(() => import("./pages/Deals"));
const Compare = lazy(() => import('./pages/Compare'));
const Collection = lazy(() => import('./pages/Collection'));
const Login = lazy(() => import('./pages/Login'));
const Account = lazy(() => import('./pages/Account'));
const Method = lazy(() => import('./pages/Method'));
const Sources = lazy(() => import('./pages/Sources'));

class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null; key: string }> {
  state = { error: null as Error | null, key: this.props.resetKey };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  static getDerivedStateFromProps(p: { resetKey: string }, s: { key: string; error: Error | null }) {
    return p.resetKey !== s.key ? { error: null, key: p.resetKey } : null;
  }
  render() {
    if (this.state.error)
      return (
        <EmptyState title="Cette page a rencontré un problème" action={<Button onClick={() => location.reload()}>Recharger</Button>}>
          {this.state.error.message}
        </EmptyState>
      );
    return this.props.children;
  }
}

export default function App() {
  const location = useLocation();
  return (
    <AppShell>
      <ErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Routes>
            <Route path="/admin" element={<Admin />} />
            <Route path="/extensions" element={<Extensions />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/resultats" element={<Results />} />
            <Route path="/" element={<Dashboard />} />
            <Route path="/explorer" element={<Explore />} />
            <Route path="/carte/:id" element={<CardPage />} />
            <Route path="/comparer" element={<Compare />} />
            <Route path="/bonnes-affaires" element={<Deals />} />
            <Route path="/collection" element={<Collection />} />
            <Route path="/connexion" element={<Login />} />
            <Route path="/compte" element={<Account />} />
            <Route path="/methode" element={<Method />} />
            <Route path="/sources" element={<Sources />} />
            <Route path="*" element={<EmptyState title="Page introuvable">Cette adresse n'existe pas.</EmptyState>} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  );
}
