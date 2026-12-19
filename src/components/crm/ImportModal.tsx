import { useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, FileUp } from 'lucide-react';
import { Button, Modal } from '@/components/common';
import { Select } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage } from '@/services/api';
import type { ImportResult } from '@/types';
import { parseCsv } from '@/utils/parseCsv';

export interface ImportField {
  key: string;
  label: string;
  required?: boolean;
  /** Converts the cell text to what the API expects. */
  parse?: (v: string) => unknown;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const BATCH = 200;
const MAX_ROWS = 10_000;
interface Parsed {
  name: string;
  headers: string[];
  rows: string[][];
}

/** CSV import in three steps: choose file → match columns → result. */
export function ImportModal({
  open,
  onClose,
  onDone,
  noun,
  fields,
  assignPermission,
  send,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  noun: string;
  fields: ImportField[];
  assignPermission: string;
  send: (rows: Record<string, unknown>[], assignedToId: string | null) => Promise<ImportResult>;
}) {
  const { can } = useAuth();
  const canAssign = can(assignPermission);
  const team = useTeamOptions(open && canAssign, 'assign');
  const [file, setFile] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [owner, setOwner] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const reset = () => {
    setFile(null);
    setResult(null);
    setOwner('');
  };
  const close = () => {
    reset();
    onClose();
  };

  const choose = async (f: File | undefined) => {
    if (!f) return;
    const [headers, ...rows] = parseCsv(await f.text());
    if (!headers || !rows.length) return void toast.error('The file needs a header row and at least one data row');
    if (rows.length > MAX_ROWS) return void toast.error(`Import at most ${MAX_ROWS.toLocaleString()} rows at a time`);
    setFile({ name: f.name, headers, rows });
    setMapping(
      Object.fromEntries(
        fields.map((fl) => {
          const i = headers.findIndex((h) => norm(h) === norm(fl.key) || norm(h) === norm(fl.label));
          return [fl.key, i >= 0 ? String(i) : ''];
        }),
      ),
    );
  };

  const missing = fields.filter((f) => f.required && !mapping[f.key]);

  const run = async () => {
    if (!file) return;
    const rows = file.rows.map((r) =>
      Object.fromEntries(
        fields.flatMap((f) => {
          const v = mapping[f.key] ? (r[Number(mapping[f.key])] ?? '').trim() : '';
          return v ? [[f.key, f.parse ? f.parse(v) : v]] : [];
        }),
      ),
    );
    const total: ImportResult = { created: 0, skipped: [], errors: [] };
    setProgress(0);
    try {
      for (let i = 0; i < rows.length; i += BATCH) {
        const r = await send(rows.slice(i, i + BATCH), owner || null);
        total.created += r.created;
        total.skipped.push(...r.skipped.map((s) => ({ ...s, row: s.row + i })));
        total.errors.push(...r.errors.map((s) => ({ ...s, row: s.row + i })));
        setProgress(Math.min(100, Math.round(((i + BATCH) / rows.length) * 100)));
      }
    } catch (e) {
      toast.error(`${errorMessage(e)}${total.created ? ` ${total.created} ${noun} were already imported.` : ''}`, { duration: 8000 });
      if (!total.created) return setProgress(null);
    }
    setProgress(null);
    setResult(total);
    if (total.created) onDone();
  };

  const problems = result ? [...result.errors.map((e) => ({ row: e.row, text: e.message })), ...result.skipped.map((s) => ({ row: s.row, text: s.reason }))].sort((a, b) => a.row - b.row) : [];

  return (
    <Modal
      open={open}
      onClose={close}
      busy={progress !== null}
      size="lg"
      title={`Import ${noun}`}
      description={result ? undefined : file ? `${file.name}: ${file.rows.length.toLocaleString()} rows` : 'Upload a CSV file. In Excel or Google Sheets, choose “Save as / Download → CSV”.'}
      footer={
        result ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={file ? reset : close} disabled={progress !== null}>
              {file ? 'Choose another file' : 'Cancel'}
            </Button>
            {file && (
              <Button onClick={run} loading={progress !== null} disabled={missing.length > 0}>
                {progress !== null ? `Importing ${progress}%` : `Import ${file.rows.length.toLocaleString()} rows`}
              </Button>
            )}
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-medium text-ink">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            {result.created.toLocaleString()} imported · {result.skipped.length} duplicates skipped · {result.errors.length} with errors
          </p>
          {problems.length > 0 && (
            <ul className="scrollbar-thin max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line text-[13px]">
              {problems.slice(0, 200).map((p) => (
                <li key={`${p.row}-${p.text}`} className="flex gap-3 px-3 py-2">
                  {/* +2: header line and 1-based numbering, as shown in a spreadsheet. */}
                  <span className="w-16 shrink-0 font-medium text-ink">Row {p.row + 2}</span>
                  <span className="text-muted">{p.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : !file ? (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line-strong px-6 py-12 text-center transition hover:border-brand-500 hover:bg-brand-50/40">
          <FileUp className="h-7 w-7 text-brand-600" />
          <span className="text-sm font-medium text-ink">Choose a CSV file</span>
          <span className="text-[13px] text-muted">The first row must contain the column names.</span>
          <input type="file" accept=".csv,text/csv" className="sr-only" aria-label="CSV file" onChange={(e) => void choose(e.target.files?.[0])} />
        </label>
      ) : (
        <div className="space-y-5">
          <p className="text-[13px] text-muted">Match each field to a column in your file. Rows with an email that already exists are skipped.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <Select
                key={f.key}
                name={`map-${f.key}`}
                label={f.label}
                required={f.required}
                placeholder="Don't import"
                value={mapping[f.key] ?? ''}
                onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value }))}
                options={file.headers.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))}
                error={f.required && !mapping[f.key] ? 'Choose a column' : undefined}
                hint={mapping[f.key] ? `e.g. ${file.rows[0][Number(mapping[f.key])] || '(empty)'}` : undefined}
              />
            ))}
          </div>
          {canAssign && (
            <div className="border-t border-line pt-4">
              <Select name="import-owner" label="Assign all to" placeholder="Default" options={team.options} value={owner} onChange={(e) => setOwner(e.target.value)} />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
