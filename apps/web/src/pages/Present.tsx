import { useEffect, useState } from 'react';
import { verifyPresentation, type VerifyResult } from 'core';
import { EXPECTED_CHAIN_ID, getPublicClient } from '../lib/client';
import { decodePresentation } from '../lib/share';
import { asCourse, ERROR_EXPLANATIONS, keyLabel, ms, scalarText } from '../lib/display';

// Mode selektif dibuka dari tautan/QR mahasiswa (F8b). Presentasi ada di fragment URL (#...),
// yang tidak pernah dikirim ke server. Decode -> verifikasi daring -> tampilkan.
export function Present() {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    const fragment = window.location.hash.replace(/^#/, '');
    if (!fragment) {
      setError('Tautan tidak memuat data presentasi.');
      setBusy(false);
      return;
    }
    let pres: unknown;
    try {
      pres = decodePresentation(fragment);
      const leaves = (pres as { leaves?: unknown[] }).leaves;
      setCount(Array.isArray(leaves) ? leaves.length : 0);
    } catch {
      setError('Tautan rusak atau tidak dapat dibaca.');
      setBusy(false);
      return;
    }
    void verifyPresentation(pres, { client: getPublicClient(), expectedChainId: EXPECTED_CHAIN_ID })
      .then(setResult)
      .finally(() => setBusy(false));
  }, []);

  return (
    <section className="page">
      <h2>Verifikasi bagikan sebagian</h2>

      {busy && <p className="lead">Memverifikasi…</p>}
      {error && <p className="alert error">{error}</p>}

      {result && (
        <div className="result">
          {result.ok ? (
            <div className="verdict valid">SAH</div>
          ) : (
            <div className="verdict invalid">TIDAK SAH</div>
          )}

          {result.ok && (
            <p className="privacy-note">
              Mahasiswa memilih membagikan <strong>{count} baris</strong> transkrip. Baris lain
              tidak dikirimkan kepada Anda dan tidak dapat dilihat.
            </p>
          )}

          {!result.ok && (
            <div className="alert error">
              <strong>{result.code}</strong>
              <p>{ERROR_EXPLANATIONS[result.code]}</p>
            </div>
          )}

          {result.ok && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Baris</th>
                  <th>Nilai</th>
                </tr>
              </thead>
              <tbody>
                {result.disclosed.map((d) => {
                  const c = asCourse(d.value);
                  return (
                    <tr key={d.key}>
                      <td>{keyLabel(d.key)}</td>
                      <td>{c ? `${c.kode} ${c.nama} — ${c.nilai}` : scalarText(d.value)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <div className="timings">
            <span>off-chain {ms(result.timings.offchain)}</span>
            <span>RPC {ms(result.timings.rpc)}</span>
            <span className="strong">total {ms(result.timings.total)}</span>
          </div>
        </div>
      )}
    </section>
  );
}
