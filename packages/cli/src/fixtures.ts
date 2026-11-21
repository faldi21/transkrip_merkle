import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { issueBatch, leafHash, type Credential } from 'core';
import { type Hex } from 'viem';
import { loadGrading } from './config';
import { generateTranscripts } from './generate';
import { REPO_ROOT } from './paths';

// Vektor uji lintas bahasa untuk verifyDisclosure (PRD bagian 6, kriteria F3).
// Ditulis TypeScript -> dibaca Foundry. Memastikan rumus hash daun StandardMerkleTree
// dan MerkleProof cocok persis antara klien (viem) dan kontrak (Solidity).

export interface DisclosureCase {
  batchRoot: Hex;
  transcriptId: Hex;
  transcriptRoot: Hex;
  batchProof: Hex[];
  leafHash: Hex;
  leafProof: Hex[];
  expected: boolean;
}

// Balik satu nibble terakhir sebuah bytes32 → nilai berbeda namun tetap hex valid.
function flipHex(h: Hex): Hex {
  const body = h.slice(2);
  const last = body[body.length - 1]!;
  const flipped = (parseInt(last, 16) ^ 1).toString(16);
  return `0x${body.slice(0, -1)}${flipped}` as Hex;
}

function hashLeaf(cred: Credential, leafIdx: number): Hex {
  const leaf = cred.leaves[leafIdx]!;
  return leafHash({
    transcriptId: cred.transcript.transcriptId as Hex,
    key: leaf.key,
    value: leaf.value,
    salt: leaf.salt as Hex,
  });
}

function validCase(cred: Credential, leafIdx: number): DisclosureCase {
  const leaf = cred.leaves[leafIdx]!;
  // Nilai hex dari zod bertipe string; kembalikan ke tipe Hex (sudah tervalidasi oleh skema).
  return {
    batchRoot: cred.batch.root as Hex,
    transcriptId: cred.transcript.transcriptId as Hex,
    transcriptRoot: cred.transcript.root as Hex,
    batchProof: cred.transcript.batchProof as Hex[],
    leafHash: hashLeaf(cred, leafIdx),
    leafProof: leaf.proof as Hex[],
    expected: true,
  };
}

export interface FixtureSet {
  valid: DisclosureCase[];
  invalid: DisclosureCase[];
}

export function buildFixtures(): FixtureSet {
  const grading = loadGrading();
  // 8 transkrip deterministik → batchProof & leafProof selalu non-kosong (hindari
  // array kosong yang menyulitkan vm.parseJson). Salt tetap CSPRNG (desain sebenarnya).
  const transcripts = generateTranscripts({ count: 8, seed: 42 });

  const issuer = {
    address: '0x1111111111111111111111111111111111111111' as Hex,
    name: 'Universitas Muhammadiyah Kalimantan Timur (data sintetis)',
  };
  const { credentials } = issueBatch({
    transcripts,
    grading,
    batchId: 'fixtures-2027-1',
    issuer,
    chainId: 84532,
    registry: '0x2222222222222222222222222222222222222222' as Hex,
  });

  const valid: DisclosureCase[] = [];
  const invalid: DisclosureCase[] = [];

  for (let i = 0; i < credentials.length; i++) {
    const cred = credentials[i]!;
    const other = credentials[(i + 1) % credentials.length]!;
    const n = cred.leaves.length;
    // beberapa daun berbeda per transkrip: atribut awal, IPK, mata kuliah, daun terakhir
    const picks = [...new Set([0, 3, 6, n - 1])].filter((k) => k >= 0 && k < n);
    for (const k of picks) valid.push(validCase(cred, k));

    const base = validCase(cred, 6 < n ? 6 : 0);

    // 1. leafHash dirusak → leafProof tidak sampai ke transcriptRoot
    invalid.push({ ...base, leafHash: flipHex(base.leafHash), expected: false });
    // 2. leafProof dirusak
    invalid.push({
      ...base,
      leafProof: base.leafProof.map((p, idx) => (idx === 0 ? flipHex(p) : p)),
      expected: false,
    });
    // 3. batchProof dirusak
    invalid.push({
      ...base,
      batchProof: base.batchProof.map((p, idx) => (idx === 0 ? flipHex(p) : p)),
      expected: false,
    });
    // 4. transcriptRoot diganti akar transkrip lain
    invalid.push({ ...base, transcriptRoot: other.transcript.root as Hex, expected: false });
    // 5. transcriptId diganti milik transkrip lain
    invalid.push({ ...base, transcriptId: other.transcript.transcriptId as Hex, expected: false });
    // 6. batchRoot diganti akar yang tidak tercatat
    invalid.push({ ...base, batchRoot: flipHex(base.batchRoot), expected: false });
  }

  return { valid, invalid };
}

export function runFixtures(): void {
  const { valid, invalid } = buildFixtures();
  const dir = join(REPO_ROOT, 'contracts', 'test', 'fixtures');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'valid.json'), `${JSON.stringify(valid, null, 2)}\n`);
  writeFileSync(join(dir, 'invalid.json'), `${JSON.stringify(invalid, null, 2)}\n`);
  console.log(
    `fixtures: ${valid.length} kasus valid, ${invalid.length} kasus tidak valid -> ${dir}`,
  );
}
