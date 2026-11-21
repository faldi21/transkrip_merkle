import { useEffect, useState } from 'react';
import { verifyPresentation, type VerifyResult } from 'core';
import { EXPECTED_CHAIN_ID, getPublicClient } from '../lib/client';
import { decodePresentation } from '../lib/share';
import { awamMessage } from '../lib/display';
import { LoadingSteps } from '../components/steps';
import {
  IdentityCard,
  parseDisclosed,
  PrintButton,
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

// Mode selektif (PRD 7.3 /p), dibuka dari tautan/QR mahasiswa. Presentasi di fragment URL,
// tidak pernah dikirim ke server.
export function Present() {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pres, setPres] = useState<PresMeta | null>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    const fragment = window.location.hash.replace(/^#/, '');
    if (!fragment) {
      setError('Tautan tidak memuat data presentasi.');
      setBusy(false);
      return;
    }
    let decoded: unknown;
    try {
      decoded = decodePresentation(fragment);
      const leaves = (decoded as { leaves?: unknown[] }).leaves;
      setCount(Array.isArray(leaves) ? leaves.length : 0);
      setPres(decoded as PresMeta);
    } catch {
      setError('Tautan rusak atau tidak dapat dibaca.');
      setBusy(false);
      return;
    }
    void verifyPresentation(decoded, { client: getPublicClient(), expectedChainId: EXPECTED_CHAIN_ID })
      .then(setResult)
      .finally(() => setBusy(false));
  }, []);

  if (busy) {
    return (
      <section className="max-w-md mx-auto">
        <h1 className="text-xl font-bold mb-4">Memverifikasi…</h1>
        <LoadingSteps step={2} />
      </section>
    );
  }

  if (error) {
    return (
      <section className="max-w-md mx-auto">
        <StatusBanner verdict="notfound" />
        <p className="text-muted text-sm mt-3">{error}</p>
      </section>
    );
  }

  if (!result) return null;
  if (!result.ok) {
    const verdict = result.code === 'E_RPC' ? 'takpasti' : 'tidaksah';
    return (
      <section className="max-w-md mx-auto space-y-4">
        <StatusBanner verdict={verdict} />
        {verdict === 'tidaksah' && (
          <div className="rounded-[12px] bg-danger-bg p-4 text-sm text-danger">
            <p>{awamMessage(result.code)}</p>
            <p className="mt-2 font-medium">Jangan terima dokumen ini. Hubungi BAA kampus penerbit untuk konfirmasi.</p>
          </div>
        )}
      </section>
    );
  }

  const { attrs, courses } = parseDisclosed(result.disclosed);
  return (
    <section className="max-w-2xl mx-auto space-y-4">
      <StatusBanner verdict="asli" />
      <div className="rounded-[12px] bg-primary/5 border border-primary/20 p-3 text-sm text-primary">
        Mahasiswa memilih membagikan <strong>{count} baris</strong> transkrip. Baris lain tidak
        dikirimkan kepada Anda dan tidak dapat dilihat.
      </div>
      <IdentityCard attrs={attrs} />
      <SummaryCards attrs={attrs} courseCount={courses.length} />
      <SemesterAccordion courses={courses} />
      <TechnicalDetails
        transcriptRoot={pres?.transcript?.root}
        batchRoot={pres?.batch?.root}
        registry={pres?.registry}
        txHash={pres?.batch?.txHash}
      />
      <PrintButton />
    </section>
  );
}
