import { ShieldCheck } from 'lucide-react';
import { Holder } from './pages/Holder';
import { Home } from './pages/Home';
import { Official } from './pages/Official';
import { Present } from './pages/Present';
import { Verify } from './pages/Verify';
import { Link, RouterProvider, useRouter } from './router';

function Shell() {
  const { path } = useRouter();

  let page;
  if (path === '/holder') page = <Holder />;
  else if (path === '/verify') page = <Verify />;
  else if (path === '/p') page = <Present />;
  else if (path.startsWith('/t/')) page = <Official nomor={decodeURIComponent(path.slice('/t/'.length))} />;
  else page = <Home />;

  const isHome = path === '/' || path === '';

  return (
    <>
      <header className="no-print bg-primary text-white">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 font-display font-bold">
            <ShieldCheck size={20} aria-hidden /> Transkrip·Merkle
          </Link>
          {!isHome && (
            <nav className="text-sm">
              <Link to="/" className="opacity-90 hover:opacity-100">
                Beranda
              </Link>
            </nav>
          )}
        </div>
      </header>
      <main className="px-4 py-6">{page}</main>
    </>
  );
}

export function App() {
  return (
    <RouterProvider>
      <Shell />
    </RouterProvider>
  );
}
