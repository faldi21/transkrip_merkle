import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

// Router mungil berbasis History API. Menghindari dependensi tambahan; cukup untuk
// dua rute prototipe (/holder dan /verify) plus query (?bench=1).

interface RouteState {
  path: string;
  search: string;
  navigate: (to: string) => void;
}

const RouterContext = createContext<RouteState | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState(() => ({
    path: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const onPop = () =>
      setLoc({ path: window.location.pathname, search: window.location.search });
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', url);
    setLoc({ path: url.pathname, search: url.search });
  }, []);

  return (
    <RouterContext.Provider value={{ path: loc.path, search: loc.search, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouteState {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter harus di dalam RouterProvider');
  return ctx;
}

// Tautan internal: mencegah muat ulang penuh, memakai navigate().
export function Link({
  to,
  className,
  children,
}: {
  to: string;
  className?: string;
  children: ReactNode;
}) {
  const { navigate, path } = useRouter();
  const active = path === to;
  return (
    <a
      href={to}
      className={className}
      aria-current={active ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
