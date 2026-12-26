import { EmptyState } from '@openheygen/ui-theme';
import { MapPinOff } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { features, Studio } from '../features.ts';
import { Loading } from '../pages/common/ui.tsx';
import { useRoute } from '../router.ts';
import { useApp } from '../services.tsx';
import { CreateMenu } from './create-menu.tsx';
import { ErrorBoundary } from './error-boundary.tsx';
import { ImportScript } from './import-script.tsx';
import { Drawer, Sidebar, TopBar } from './sidebar.tsx';
import './shell.css';

const Landing = lazy(() => import('../pages/landing.tsx'));
const COLLAPSED = 'ov.sidebar';
const NARROW = '(max-width: 799px)';
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  useEffect(() => { const q = matchMedia(NARROW); const f = () => setNarrow(q.matches); f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return narrow;
}

export function App() {
  const { theme } = useApp().settings;
  const route = useRoute();
  useEffect(() => {
    if (route.page === 'landing') { document.documentElement.dataset.theme = 'light'; return; }
    if (theme === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
  }, [theme, route.page]);
  if (route.page === 'landing') return <ErrorBoundary key="landing"><Suspense fallback={<Loading label="Loading" />}><Landing /></Suspense></ErrorBoundary>;
  if (route.page === 'studio' && route.id) return <ErrorBoundary key={route.id}><Suspense fallback={<Loading label="Opening AI Studio" />}><Studio /></Suspense></ErrorBoundary>;
  return <Layout page={route.page} />;
}

function Layout({ page }: { page: string }) {
  const narrow = useNarrow();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED) === '1');
  const [drawer, setDrawer] = useState(false);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const main = useRef<HTMLElement>(null);
  const previous = useRef(page);
  useEffect(() => {
    if (previous.current === page) return;
    previous.current = page; setDrawer(false); setCreating(false);
    scrollTo(0, 0); main.current?.focus({ preventScroll: true });
  }, [page]);
  const toggle = () => setCollapsed((c) => { localStorage.setItem(COLLAPSED, c ? '0' : '1'); return !c; });
  const create = () => { setDrawer(false); setCreating(true); };
  const feature = features.find((f) => f.page === page);
  return <div className={`sh-app ${collapsed ? 'sh-collapsed' : ''}`}>
    <button type="button" className="btn sh-skip" onClick={() => main.current?.focus()}>Skip to content</button>
    {narrow ? <>
      <TopBar onMenu={() => setDrawer(true)} onCreate={create} />
      <Drawer open={drawer} onClose={() => setDrawer(false)}><Sidebar page={page} collapsed={false} onCreate={create} onToggle={() => setDrawer(false)} onNavigate={() => setDrawer(false)} inDrawer /></Drawer>
    </> : <aside className="sh-side"><Sidebar page={page} collapsed={collapsed} onCreate={create} onToggle={toggle} /></aside>}
    <main ref={main} tabIndex={-1} className="sh-main">
      <ErrorBoundary key={page}><Suspense fallback={<Loading />}>
        {feature ? <feature.Page /> : <EmptyState icon={<MapPinOff />} title="This page does not exist" action={<a className="btn" href="#/home">Go to home</a>}>The link may be old or mistyped.</EmptyState>}
      </Suspense></ErrorBoundary>
    </main>
    <CreateMenu open={creating} onClose={() => setCreating(false)} onImport={() => { setCreating(false); setImporting(true); }} />
    <ImportScript open={importing} onClose={() => setImporting(false)} />
  </div>;
}
