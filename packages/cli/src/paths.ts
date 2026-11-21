import { fileURLToPath } from 'node:url';

// Akar repo, dihitung relatif terhadap lokasi file ini (packages/cli/src/).
// Dipakai agar config/*.json tetap ketemu berapa pun cwd saat perintah dijalankan.
export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
