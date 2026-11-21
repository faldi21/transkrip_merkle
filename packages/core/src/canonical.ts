// JSON kanonis: kunci objek diurutkan menurut abjad, tanpa spasi, angka tanpa nol di
// belakang yang tidak perlu. Satu-satunya serializer di proyek ini (lihat CLAUDE.md).

function serialize(value: unknown): string {
  if (value === null) return 'null';

  const t = typeof value;

  if (t === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('canonicalJson: angka harus finite (bukan NaN/Infinity)');
    }
    // JSON.stringify memformat angka tanpa nol di belakang yang tidak perlu (1.0 -> "1").
    return JSON.stringify(value);
  }

  if (t === 'boolean') return value ? 'true' : 'false';

  if (t === 'string') return JSON.stringify(value);

  if (t === 'bigint') {
    throw new Error('canonicalJson: bigint tidak didukung');
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => serialize(item)).join(',')}]`;
  }

  if (t === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    const body = keys.map((k) => `${JSON.stringify(k)}:${serialize(obj[k])}`).join(',');
    return `{${body}}`;
  }

  throw new Error(`canonicalJson: tipe tidak didukung: ${t}`);
}

export function canonicalJson(value: unknown): string {
  return serialize(value);
}
