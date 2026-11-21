export type Flags = Record<string, string | boolean>;

// Parser minimal: --key value | --flag (boolean). Cukup untuk CLI penelitian ini.
export function parseFlags(argv: string[]): Flags {
  const flags: Flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      flags[key] = true;
    } else {
      flags[key] = next;
      i++;
    }
  }
  return flags;
}

export function requireString(flags: Flags, key: string): string {
  const v = flags[key];
  if (typeof v !== 'string' || v.length === 0) {
    throw new Error(`opsi --${key} wajib diisi`);
  }
  return v;
}

export function numberFlag(flags: Flags, key: string, fallback: number): number {
  const v = flags[key];
  if (v === undefined || typeof v === 'boolean') return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`opsi --${key} harus berupa angka, diberi "${v}"`);
  }
  return n;
}
