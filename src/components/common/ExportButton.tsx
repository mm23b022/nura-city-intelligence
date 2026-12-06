import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { Button, Modal } from './ui';
import { saveFile } from '../../services/exporter';
import { toCsv } from '../../utils/format';
import { useApp } from '../../hooks/useApp';

/** Export rows as CSV. Falls back to a copyable view when the host blocks downloads. */
export function ExportButton({ filename, rows, label = 'Export CSV', size = 'sm', mime, text }: { filename: string; rows?: () => Record<string, unknown>[]; label?: string; size?: 'sm' | 'md'; mime?: string; text?: () => string }) {
  const { toast, can, repo, user } = useApp();
  const [fallback, setFallback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const allowed = can('export');

  const run = async () => {
    if (!allowed) {
      toast('Your role cannot export data. Ask a Super Admin for export permission.', 'err');
      return;
    }
    setBusy(true);
    const data = text ? text() : toCsv(rows!());
    const res = await saveFile(filename, data, mime);
    setBusy(false);
    repo.log(user.name, `Exported ${filename}`, filename);
    if (res.ok) toast(`Saved ${filename}`);
    else if (res.reason === 'declined') toast('Download cancelled.', 'info');
    else setFallback(res.text);
  };

  return (
    <>
      <Button size={size} icon={Download} onClick={run} disabled={busy} title={allowed ? undefined : 'Export not allowed for your role'}>
        {busy ? 'Preparing…' : label}
      </Button>
      <Modal
        open={fallback != null}
        onClose={() => setFallback(null)}
        title={`Copy ${filename}`}
        wide
        footer={
          <Button
            variant="primary"
            icon={copied ? Check : Copy}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(fallback ?? '');
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              } catch {
                toast('Copy was blocked. Select the text and copy it manually.', 'err');
              }
            }}
          >
            {copied ? 'Copied' : 'Copy to clipboard'}
          </Button>
        }
      >
        <p className="mb-3 text-xs text-ink-2">Downloads are not available here, so the file is shown below. Copy it and paste into Excel or Google Sheets.</p>
        <textarea readOnly value={fallback ?? ''} className="h-72 w-full resize-none rounded-lg border border-line bg-bg-2 p-3 font-mono text-[11px] text-ink-2 outline-none" />
      </Modal>
    </>
  );
}
