import { useState } from 'react';
import { verifyPresentation, type VerifyResult } from 'core';
import { EXPECTED_CHAIN_ID, getPublicClient } from '../lib/client';
import {
  asCourse,
  ERROR_EXPLANATIONS,
  keyLabel,
  ms,
  scalarText,
} from '../lib/display';
import { useRouter } from '../router';

const EXPLORER_TX = 'https://sepolia.basescan.org/tx/';

interface Parsed {
  pres: Record<string, unknown>;
}

export function Verify() {
  const { search } = useRouter();
  const benchMode = new URLSearchParams(search).get('bench') === '1';

  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [bench, setBench] = useState<BenchResult | null>(null);

  function loadText(raw: string) {
    setText(raw);
    setResult(null);
    setParseError(null);
    if (!raw.trim()) {
      setParsed(null);
      return;
    }
    try {
      setParsed({ pres: JSON.parse(raw) as Record<string, unknown> });
    } catch {
      setParsed(null);
      setParseError('Teks bukan JSON yang valid.');
    }
  }

  async function onFile(file: File) {
    loadText(await file.text());
  }

  async function verify() {
    if (!parsed) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await verifyPresentation(parsed.pres, {
        client: getPublicClient(),
        expectedChainId: EXPECTED_CHAIN_ID,
      });
      setResult(res);
    } finally {
      setBusy(false);
    }
  }

  async function runBench() {
    if (!parsed) return;
    setBusy(true);
    try {
      setBench(await benchmark(parsed.pres));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page">
      <h2>Verifikasi Presentasi</h2>
      <p className="lead">
        Unggah atau tempel berkas presentasi (tpres/1). Verifikasi berjalan sepenuhnya di peramban
        ini: menghitung ulang bukti Merkle lalu mengecek akar batch ke blockchain Base Sepolia.
      </p>

      <label className="file-drop">
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
          }}
        />
        <span>Pilih berkas presentasi…</span>
      </label>

      <details className="paste">
        <summary>atau tempel JSON</summary>
        <textarea
          value={text}
          onChange={(e) => loadText(e.target.value)}
          placeholder='{"version":"tpres/1", ...}'
          rows={8}
          spellCheck={false}
        />
      </details>

      {parseError && <p className="alert error">{parseError}</p>}

      <div className="actions">
        <button type="button" className="primary" disabled={!parsed || busy} onClick={verify}>
          {busy ? 'Memverifikasi…' : 'Verifikasi'}
        </button>
        {benchMode && (
          <button type="button" disabled={!parsed || busy} onClick={runBench}>
            Uji waktu ({BENCH_RUNS}×)
          </button>
        )}
      </div>

      {result && <ResultView result={result} pres={parsed?.pres} />}
      {benchMode && bench && <BenchView bench={bench} />}
    </section>
  );
}

// Baca metadata ringan dari presentasi yang sudah lolos verifikasi (struktur terjamin tpres/1).
interface PresMeta {
  issuer?: { address?: string; name?: string };
  batch?: { batchId?: string; root?: string; txHash?: string | null };
}

function ResultView({ result, pres }: { result: VerifyResult; pres?: Record<string, unknown> }) {
  const t = result.timings;
  const meta = (pres ?? {}) as PresMeta;
  return (
    <div className="result">
      {result.ok ? (
        <div className="verdict valid">SAH</div>
      ) : (
        <div className="verdict invalid">TIDAK SAH</div>
      )}

      {!result.ok && (
        <div className="alert error">
          <strong>{result.code}</strong>
          <p>{ERROR_EXPLANATIONS[result.code]}</p>
          <p className="muted small">{result.detail}</p>
        </div>
      )}

      {result.ok && (
        <div className="meta-card">
          <div>
            <span className="muted">Penerbit</span>
            <strong>{meta.issuer?.name}</strong>
            <span className="muted small mono">{meta.issuer?.address}</span>
          </div>
          <div>
            <span className="muted">Batch</span>
            <strong>{meta.batch?.batchId}</strong>
          </div>
          <div>
            <span className="muted">Transaksi</span>
            {meta.batch?.txHash ? (
              <a href={`${EXPLORER_TX}${meta.batch.txHash}`} target="_blank" rel="noreferrer">
                Lihat di Basescan ↗
              </a>
            ) : (
              <span className="muted">—</span>
            )}
          </div>
        </div>
      )}

      {result.ok && <DisclosedView disclosed={result.disclosed} />}

      <div className="timings">
        <span>parse {ms(t.parse)}</span>
        <span>off-chain {ms(t.offchain)}</span>
        <span>RPC {ms(t.rpc)}</span>
        <span className="strong">total {ms(t.total)}</span>
      </div>
    </div>
  );
}

function DisclosedView({ disclosed }: { disclosed: { key: string; value: unknown }[] }) {
  const attrs = disclosed.filter((d) => !d.key.startsWith('course:'));
  const courses = disclosed.filter((d) => d.key.startsWith('course:'));
  return (
    <>
      {attrs.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Atribut</th>
              <th>Nilai</th>
            </tr>
          </thead>
          <tbody>
            {attrs.map((d) => (
              <tr key={d.key}>
                <td>{keyLabel(d.key)}</td>
                <td>{scalarText(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {courses.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama</th>
              <th className="num">SKS</th>
              <th className="num">Smt</th>
              <th>Nilai</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((d) => {
              const c = asCourse(d.value);
              return (
                <tr key={d.key}>
                  <td>{c?.kode}</td>
                  <td>{c?.nama}</td>
                  <td className="num">{c?.sks}</td>
                  <td className="num">{c?.semester}</td>
                  <td>{c?.nilai}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <p className="privacy-note">
        Baris lain pada transkrip tidak dikirimkan kepada Anda dan tidak dapat dilihat.
      </p>
    </>
  );
}

// --- Uji waktu di peramban (PRD bagian 10, E3; tersembunyi di ?bench=1) ---

const BENCH_RUNS = 20;

interface Stats {
  median: number;
  p95: number;
  min: number;
  max: number;
}

interface BenchResult {
  runs: number;
  offchain: Stats;
  rpc: Stats;
  total: Stats;
}

function stats(values: number[]): Stats {
  const sorted = [...values].sort((a, b) => a - b);
  const q = (p: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
  return { median: q(0.5), p95: q(0.95), min: sorted[0] ?? 0, max: sorted[sorted.length - 1] ?? 0 };
}

async function benchmark(pres: unknown): Promise<BenchResult> {
  const off: number[] = [];
  const rpc: number[] = [];
  const total: number[] = [];
  for (let i = 0; i < BENCH_RUNS; i++) {
    const res = await verifyPresentation(pres, {
      client: getPublicClient(),
      expectedChainId: EXPECTED_CHAIN_ID,
    });
    off.push(res.timings.offchain);
    rpc.push(res.timings.rpc);
    total.push(res.timings.total);
  }
  return { runs: BENCH_RUNS, offchain: stats(off), rpc: stats(rpc), total: stats(total) };
}

function BenchView({ bench }: { bench: BenchResult }) {
  const rows: [string, Stats][] = [
    ['Off-chain', bench.offchain],
    ['RPC', bench.rpc],
    ['Total', bench.total],
  ];
  return (
    <div className="result">
      <h3>Uji waktu ({bench.runs}×)</h3>
      <table className="data-table">
        <thead>
          <tr>
            <th>Tahap</th>
            <th className="num">median</th>
            <th className="num">p95</th>
            <th className="num">min</th>
            <th className="num">maks</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, s]) => (
            <tr key={name}>
              <td>{name}</td>
              <td className="num">{ms(s.median)}</td>
              <td className="num">{ms(s.p95)}</td>
              <td className="num">{ms(s.min)}</td>
              <td className="num">{ms(s.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
