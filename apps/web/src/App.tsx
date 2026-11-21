import { Holder } from './pages/Holder';
import { Present } from './pages/Present';
import { Verify } from './pages/Verify';
import { Link, RouterProvider, useRouter } from './router';

function Home() {
  return (
    <section className="page">
      <h2>Verifikasi transkrip tanpa membuka seluruh isinya</h2>
      <p className="lead">
        Prototipe pengungkapan selektif berbasis pohon Merkle ber-salt, dengan akar batch dicatat di
        Base Sepolia. Pilih peran Anda:
      </p>
      <div className="card-grid">
        <Link to="/holder" className="card">
          <h3>Pemegang</h3>
          <p>Unggah kredensial, pilih baris yang ingin dibuka, lalu unduh presentasi.</p>
        </Link>
        <Link to="/verify" className="card">
          <h3>Pemeriksa</h3>
          <p>Unggah presentasi dan verifikasi keabsahannya langsung di peramban.</p>
        </Link>
      </div>
      <p className="muted small">Data sintetis — bukan data pribadi asli.</p>
    </section>
  );
}

function Shell() {
  const { path } = useRouter();
  let page;
  if (path === '/holder') page = <Holder />;
  else if (path === '/verify') page = <Verify />;
  else if (path === '/p') page = <Present />;
  else page = <Home />;

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          Transkrip·Merkle
        </Link>
        <nav>
          <Link to="/holder">Pemegang</Link>
          <Link to="/verify">Pemeriksa</Link>
        </nav>
      </header>
      <main>{page}</main>
      <footer className="footer">
        <span>Prototipe penelitian RisetMu · Base Sepolia (jaringan uji) · data sintetis</span>
      </footer>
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
