import { Check, Loader2 } from 'lucide-react';

// Tiga langkah pemuatan mode resmi (PRD 7.3). step = indeks langkah yang sedang berjalan.
const STEPS = [
  'Mengambil data transkrip dari kampus',
  'Memeriksa keutuhan data',
  'Mencocokkan dengan catatan di blockchain',
];

export function LoadingSteps({ step }: { step: number }) {
  return (
    <ul className="space-y-3">
      {STEPS.map((label, i) => {
        const done = i < step;
        const active = i === step;
        return (
          <li key={label} className="flex items-center gap-3">
            {done ? (
              <Check className="text-success" size={20} aria-hidden />
            ) : active ? (
              <Loader2 className="text-primary animate-spin" size={20} aria-hidden />
            ) : (
              <span className="w-5 h-5 rounded-full border border-black/15 inline-block" aria-hidden />
            )}
            <span className={done ? 'text-ink' : active ? 'text-ink font-medium' : 'text-muted'}>
              {label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// Indikator langkah 1–4 untuk halaman mahasiswa (PRD 7.3).
export function StepIndicator({ current, labels }: { current: number; labels: string[] }) {
  return (
    <ol className="flex items-center gap-2 mb-4 text-xs">
      {labels.map((label, i) => {
        const n = i + 1;
        const active = n === current;
        const done = n < current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center font-bold ${
                done || active ? 'bg-primary text-white' : 'bg-black/10 text-muted'
              }`}
            >
              {done ? <Check size={14} aria-hidden /> : n}
            </span>
            <span className={`hidden sm:inline ${active ? 'text-ink font-medium' : 'text-muted'}`}>{label}</span>
            {n < labels.length && <span className="w-4 h-px bg-black/15" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}
