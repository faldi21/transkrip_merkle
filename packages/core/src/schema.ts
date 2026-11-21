import { z } from 'zod';

// --- primitif hex ---
export const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'bytes32 hex tidak valid');
export const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'alamat hex tidak valid');
const proof = z.array(hex32);

// --- masukan penerbit (transkrip sintetis, PRD 5.1) ---
export const courseSchema = z.object({
  kode: z.string().min(1),
  nama: z.string().min(1),
  sks: z.number().int().positive(),
  nilai: z.string().min(1),
  semester: z.number().int().positive(),
});

export const transcriptSchema = z.object({
  nim: z.string().min(1),
  nama: z.string().min(1),
  prodi: z.string().min(1),
  tanggalLulus: z.string().min(1),
  courses: z.array(courseSchema),
});

// --- komponen kredensial/presentasi (PRD 5.4 & 5.5) ---
const issuerSchema = z.object({
  address,
  name: z.string(),
});

const batchSchema = z.object({
  batchId: z.string().min(1),
  root: hex32,
  txHash: hex32.nullable().optional(),
  anchoredAt: z.string().nullable().optional(),
});

const transcriptRefSchema = z.object({
  transcriptId: hex32,
  root: hex32,
  batchProof: proof,
});

const leafSchema = z.object({
  key: z.string().min(1),
  value: z.string(),
  salt: hex32,
  proof,
});

// tcred/1 — file kredensial milik pemegang
export const credentialSchema = z.object({
  version: z.literal('tcred/1'),
  chainId: z.number().int(),
  registry: address,
  issuer: issuerSchema,
  batch: batchSchema,
  transcript: transcriptRefSchema,
  leaves: z.array(leafSchema),
});

// tpres/1 — file presentasi yang dikirim ke pemeriksa.
// Catatan: leaves sengaja TIDAK dibatasi min(1) di sini supaya presentasi kosong
// menghasilkan E_EMPTY (bukan E_SCHEMA) pada tahap verifikasi.
export const presentationSchema = z.object({
  version: z.literal('tpres/1'),
  chainId: z.number().int(),
  registry: address,
  issuer: issuerSchema,
  batch: batchSchema,
  transcript: transcriptRefSchema,
  leaves: z.array(leafSchema),
  createdAt: z.string(),
});

// --- tipe hasil inferensi ---
export type Course = z.infer<typeof courseSchema>;
export type Transcript = z.infer<typeof transcriptSchema>;
export type Grading = Record<string, number>;
export type Issuer = z.infer<typeof issuerSchema>;
export type LeafRecord = z.infer<typeof leafSchema>;
export type Credential = z.infer<typeof credentialSchema>;
export type Presentation = z.infer<typeof presentationSchema>;
