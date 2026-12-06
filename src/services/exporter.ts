// File export that works in three places:
// 1. Hosted on claude.ai: the `downloads` capability (viewer confirms the save).
// 2. Running locally / any normal browser: a regular browser download.
// 3. If neither works: the caller shows the text with a Copy button.
import { toCsv } from '../utils/format';

type Downloads = { save: (r: { filename: string; data: string | Blob }) => Promise<{ status: string }> } | null;
let downloadsP: Promise<Downloads> | null = null;

function hostDownloads(): Promise<Downloads> {
  const c = (window as any).claude;
  if (!c?.use) return Promise.resolve(null);
  downloadsP ??= Promise.race([c.use('downloads') as Promise<Downloads>, new Promise<Downloads>((r) => setTimeout(() => r(null), 11_000))]).catch(() => null);
  return downloadsP;
}

export type SaveResult = { ok: true } | { ok: false; reason: 'declined' | 'unavailable'; text: string };

export async function saveFile(filename: string, data: string, mime = 'text/csv'): Promise<SaveResult> {
  const hosted = !!(window as any).claude?.use;
  if (hosted) {
    const dl = await hostDownloads();
    if (dl) {
      try {
        await dl.save({ filename, data });
        return { ok: true };
      } catch (e: any) {
        if (e?.code === 'declined') return { ok: false, reason: 'declined', text: data };
        return { ok: false, reason: 'unavailable', text: data };
      }
    }
    return { ok: false, reason: 'unavailable', text: data };
  }
  try {
    const url = URL.createObjectURL(new Blob([data], { type: `${mime};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'unavailable', text: data };
  }
}

export function exportCsv(filename: string, rows: Record<string, unknown>[]) {
  return saveFile(filename.endsWith('.csv') ? filename : `${filename}.csv`, toCsv(rows));
}
