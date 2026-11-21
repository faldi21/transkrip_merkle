import { useCallback, useEffect, useState } from 'react';
import { verifyOfficial, type OfficialResult } from 'core';
import { Lightbulb } from 'lucide-react';
import { EXPECTED_CHAIN_ID, getPublicClient } from '../lib/client';
import { fetchOfficial } from '../lib/api';
import { awamMessage, GRADING } from '../lib/display';
import { LoadingSteps } from '../components/steps';
import {
  IdentityCard,
  parseDisclosed,
  PrintButton,
  SemesterAccordion,
  StatusBanner,
  SummaryCards,
  TechnicalDetails,
  type Verdict,
} from '../components/transcript';

interface CredMeta {
  issuer?: { name?: string; address?: string };
  batch?: { anchoredAt?: string | null; root?: string; txHash?: string | null };
  transcript?: { root?: string };
  registry?: string;
}

export function Official({ nomor }: { nomor: string }) {
  const kodeFromHash = window.location.hash.replace(/^#/, '');
  const [kode, setKode] = useState(kodeFromHash);
  const [kodeInput, setKodeInput] = useState('');
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [result, setResult] = useState<OfficialResult | null>(null);
  const [cred, setCred] = useState<CredMeta | null>(null);

  const run = useCallback(async (k: string) => {
    setRunning(true);
    setVerdict(null);
    setStep(0);
    const fetched = await fetchOfficial(nomor, k);
    if (fetched.status === 0) {
      setVerdict('takpasti');
      setRunning(false);
      return;
    }
    if (fetched.status === 404) {
      setVerdict('notfound');
      setRunning(false);
      return;
    }
    setCred(fetched.cred as CredMeta);
    setStep(1);
    await new Promise((r) => setTimeout(r, 150));
    setStep(2);
    const res = await verifyOfficial(fetched.cred, {
      nomor,
      client: getPublicClient(),
      expectedChainId: EXPECTED_CHAIN_ID,
      grading: GRADING,
    });
    setResult(res);
    setVerdict(res.ok ? 'asli' : res.code === 'E_RPC' ? 'takpasti' : 'tidaksah');
    setRunning(false);
  }, [nomor]);

  useEffect(() => {
    if (kode) void run(kode);
  }, [kode, run]);

  // Tanpa kode (QR tanpa fragment / ketik manual): minta kode.
  if (!kode) {
    return (
      <section className="max-w-md mx-auto">
        <h1 className="text-xl font-bold mb-1">Verifikasi transkrip</h1>
        <p className="text-muted text-sm mb-4">Nomor: {nomor}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (kodeInput.trim()) setKode(kodeInput.trim());
          }}
          className="space-y-3"
        >
          <label className="block text-sm font-medium">Kode verifikasi</label>
          <input
            className="w-full rounded-[10px] border border-black/15 p-3 font-mono"
            placeholder="mis. 7KQ2-M9XD-4TRB-HC1W"
            value={kodeInput}
            onChange={(e) => setKodeInput(e.target.value)}
            autoFocus
          />
          <button type="submit" className="w-full rounded-[10px] bg-primary text-white font-semibold py-3">
            Verifikasi
          </button>
        </form>
      </section>
    );
  }

  if (running || !verdict) {
    return (
      <section className="max-w-md mx-auto">
        <h1 className="text-xl font-bold mb-4">Memverifikasi transkrip…</h1>
        <LoadingSteps step={step} />
      </section>
    );
  }

  // Hasil
  const retry = () => run(kode);

  if (verdict === 'notfound') {
    return (
      <section className="max-w-md mx-auto space-y-4">
        <StatusBanner verdict="notfound" />
        <button type="button" className="rounded-[10px] border border-black/15 px-4 py-2 text-sm" onClick={() => setKode('')}>
          Ketik ulang nomor & kode
        </button>
      </section>
    );
  }

  if (verdict === 'takpasti') {
    return (
      <section className="max-w-md mx-auto space-y-4">
        <StatusBanner verdict="takpasti" />
        <button type="button" className="rounded-[10px] bg-primary text-white px-4 py-2 text-sm font-semibold" onClick={retry}>
          Coba lagi
        </button>
      </section>
    );
  }

  if (verdict === 'tidaksah' && result && !result.ok) {
    return (
      <section className="max-w-md mx-auto space-y-4">
        <StatusBanner verdict="tidaksah" />
        <div className="rounded-[12px] bg-danger-bg p-4 text-sm text-danger">
          <p>{awamMessage(result.code)}</p>
          <p className="mt-2 font-medium">
            Jangan terima dokumen ini. Hubungi BAA kampus penerbit untuk konfirmasi.
          </p>
        </div>
      </section>
    );
  }

  // ASLI
  if (result?.ok) {
    const { attrs, courses } = parseDisclosed(result.disclosed);
    return (
      <section className="max-w-2xl mx-auto space-y-4">
        <StatusBanner verdict="asli" issuer={cred?.issuer?.name} anchoredAt={cred?.batch?.anchoredAt} />

        {result.warnings.includes('W_SUMMARY_INCONSISTENT') && (
          <div className="rounded-[12px] bg-warning-bg p-3 text-sm text-warning">
            {awamMessage('W_SUMMARY_INCONSISTENT')}
          </div>
        )}

        <IdentityCard attrs={attrs} />
        <SummaryCards attrs={attrs} courseCount={courses.length} />
        <SemesterAccordion courses={courses} />

        <div className="rounded-[12px] bg-surface shadow-sm p-4 flex gap-3 print-plain">
          <Lightbulb className="text-primary shrink-0" size={20} aria-hidden />
          <div className="text-sm text-ink/80">
            <p className="font-semibold text-ink mb-1">Cara mencocokkan</p>
            <ol className="list-decimal ml-4 space-y-0.5">
              <li>Bandingkan nama dan NIM dengan dokumen.</li>
              <li>Bandingkan IPK dan beberapa nilai.</li>
              <li>Ada yang berbeda? Dokumen telah diubah.</li>
            </ol>
          </div>
        </div>

        <TechnicalDetails
          transcriptRoot={cred?.transcript?.root}
          batchRoot={cred?.batch?.root}
          registry={cred?.registry}
          txHash={cred?.batch?.txHash}
        />
        <PrintButton />
      </section>
    );
  }

  return null;
}
