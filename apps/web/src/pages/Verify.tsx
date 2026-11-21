import { useState } from 'react';
import { verifyPresentation, type VerifyResult } from 'core';
import { EXPECTED_CHAIN_ID, getPublicClient } from '../lib/client';
import { awamMessage, ms } from '../lib/display';
import { useRouter } from '../router';
import {
  IdentityCard,
  parseDisclosed,
  SemesterAccordion,
  StatusBanner,
  SummaryCards,
  TechnicalDetails,
} from '../components/transcript';

interface PresMeta {
  transcript?: { root?: string };
  batch?: { root?: string; txHash?: string | null };
  registry?: string;
}

// Verifikasi presentasi dari berkas/tempel (jalur lanjutan; jalur utama lewat tautan /p).
export function Verify() {
  const { search } = useRouter();
  const benchMode = new URLSearchParams(search).get('bench') === '1';
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<Record<string, unknown> | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [bench, setBench] = useState<string | null>(null);

  function load(raw: string) {
    setText(raw);
    setResult(null);
    try {
      setParsed(raw.trim() ? (JSON.parse(raw) as Record<string, unknown>) : null);
    } catch {
      setParsed(null);
    }
  }

  async function verify() {
    if (!parsed) return;
    setBusy(true);
    try {
      setResult(await verifyPresentation(parsed, { client: getPublicClient(), expectedChainId: EXPECTED_CHAIN_ID }));
    } finally {
      setBusy(false);
    }
  }

  async function runBench() {
    if (!parsed) return;
    setBusy(true);
    const off: number[] = [];
    const rpc: number[] = [];
    for (let i = 0; i < 20; i++) {
      const r = await verifyPresentation(parsed, { client: getPublicClient(), expectedChainId: EXPECTED_CHAIN_ID });
      off.push(r.timings.offchain);
      rpc.push(r.timings.rpc);
    }
    const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
    setBench(`off-chain median ${ms(med(off))} · RPC median ${ms(med(rpc))}`);
    setBusy(false);
  }

  const meta = (parsed ?? {}) as PresMeta;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">Verifikasi berkas presentasi</h1>
      <label className="flex items-center gap-3 p-3 border border-dashed border-black/20 rounded-[10px] cursor-pointer bg-surface">
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void f.text().then(load);
          }}
        />
      </label>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">atau tempel JSON</summary>
        <textarea
          className="w-full mt-2 rounded-[10px] border border-black/15 p-3 font-mono text-xs"
          rows={6}
          value={text}
          onChange={(e) => load(e.target.value)}
        />
      </details>
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded-[10px] bg-primary text-white font-semibold px-4 py-2 disabled:opacity-50"
          disabled={!parsed || busy}
          onClick={verify}
        >
          {busy ? 'Memverifikasi…' : 'Verifikasi'}
        </button>
        {benchMode && (
          <button type="button" className="rounded-[10px] border border-black/15 px-4 py-2" disabled={!parsed || busy} onClick={runBench}>
            Uji waktu (20×)
          </button>
        )}
      </div>
      {bench && <p className="text-sm text-muted font-mono">{bench}</p>}

      {result && !result.ok && (
        <div className="space-y-3">
          <StatusBanner verdict={result.code === 'E_RPC' ? 'takpasti' : 'tidaksah'} />
          {result.code !== 'E_RPC' && <p className="text-danger text-sm">{awamMessage(result.code)}</p>}
        </div>
      )}
      {result?.ok &&
        (() => {
          const { attrs, courses } = parseDisclosed(result.disclosed);
          return (
            <div className="space-y-4">
              <StatusBanner verdict="asli" />
              <IdentityCard attrs={attrs} />
              <SummaryCards attrs={attrs} courseCount={courses.length} />
              <SemesterAccordion courses={courses} />
              <TechnicalDetails
                transcriptRoot={meta.transcript?.root}
                batchRoot={meta.batch?.root}
                registry={meta.registry}
                txHash={meta.batch?.txHash}
              />
            </div>
          );
        })()}
    </div>
  );
}
