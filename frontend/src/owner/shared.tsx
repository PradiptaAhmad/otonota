import { useState, type ReactNode } from 'react';
import { Download, Search, ListTree } from 'lucide-react';
import { Modal } from '../ui';
import { useOwner } from './context';
export function Tabs({
  value,
  choices,
  select,
}: {
  value: string;
  choices: Record<string, string>;
  select: (value: string) => void;
}) {
  return (
    <div className="tabs owner-tabs">
      {Object.entries(choices).map(([key, label]) => (
        <button
          key={key}
          className={value === key ? 'active' : ''}
          aria-pressed={value === key}
          onClick={() => select(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export function SearchBox({
  value,
  set,
  label,
}: {
  value: string;
  set: (s: string) => void;
  label: string;
}) {
  return (
    <div className="search">
      <Search size={20} aria-hidden="true" />
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div
      className="owner-grid"
      style={Object.fromEntries(head.map((label, i) => ['--col-' + (i + 1), JSON.stringify(label)]))}
    >
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Export({
  name,
  rows,
}: {
  name: string;
  rows: (string | number | null | undefined)[][];
}) {
  const { demo } = useOwner();
  function download() {
    const csv = rows
      .map((row) =>
        row
          .map((cell) => {
            const text = String(cell ?? '');
            return (
              '"' +
              (/^[\s]*[=+@-]/.test(text) && typeof cell === 'string' ? "'" : '') +
              text.replaceAll('"', '""') +
              '"'
            );
          })
          .join(';'),
      )
      .join('\r\n');
    const a = document.createElement('a');
    a.download = (demo ? 'demo-' : '') + name + '.csv';
    a.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <button className="sm" disabled={rows.length < 2} onClick={download}>
      <Download />
      Ekspor CSV
    </button>
  );
}
export function Trace({ session }: { session?: string }) {
  const { data } = useOwner();
  const [open, set] = useState(false);
  const logs = data.logs
    .filter((l) => l.session_id === session)
    .sort((a, b) => a.step_number - b.step_number);
  if (!logs.length) return null;
  return (
    <>
      <button className="link" onClick={() => set(true)}>
        <ListTree />
        Log agen
      </button>
      {open && (
        <Modal title={'Aktivitas agen · ' + session} close={() => set(false)}>
          {logs.map((l) => (
            <div className="owner-block" key={l.step_number}>
              <div className="heading">
                <b>
                  {l.step_number}. {l.tool_name}
                </b>
                <small>
                  {l.status} {l.duration_ms != null && l.duration_ms + ' ms'}
                </small>
              </div>
              <p>{l.reasoning_text}</p>
              {(l.input_payload != null || l.output_payload != null) && (
                <details>
                  <summary>Data langkah</summary>
                  <pre>
                    {JSON.stringify({ input: l.input_payload, output: l.output_payload }, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}
export function Waiting() {
  return (
    <p className="owner-note">
      API untuk bagian ini belum tersedia. Coba alurnya lewat demo pemilik di halaman masuk.
    </p>
  );
}
export function Activity({ brief = false }: { brief?: boolean }) {
  const { data, demo } = useOwner();
  const sessions = [...new Set(data.logs.map((l) => l.session_id))];
  return (
    <section className="card stack">
      <div className="heading">
        <h2>Aktivitas agen AI</h2>
        {!brief && demo && (
          <Export
            name="log-agen"
            rows={[
              ['Sesi', 'Alur', 'Langkah', 'Fungsi', 'Ringkasan', 'Status', 'Durasi (ms)', 'Waktu'],
              ...data.logs.map((l) => [
                l.session_id,
                l.workflow_type,
                l.step_number,
                l.tool_name,
                l.reasoning_text,
                l.status,
                l.duration_ms,
                l.created_at,
              ]),
            ]}
          />
        )}
      </div>
      {!sessions.length && <p>Belum ada sesi yang tercatat.</p>}
      {sessions.slice(0, brief ? 2 : undefined).map((s) => {
        const logs = data.logs.filter((l) => l.session_id === s);
        const duration = logs.every((l) => l.duration_ms != null)
          ? logs.reduce((a, l) => a + Number(l.duration_ms), 0)
          : null;
        return (
          <div key={s} className="row spread wrap">
            <div>
              <b>
                {
                  {
                    RESTOCK_PLAN: 'Perencanaan restok',
                    RECEIPT_RECONCILE: 'Audit nota',
                    ALT_SUPPLIER: 'Pemasok cadangan',
                  }[logs[0].workflow_type]
                }
              </b>
              <small>
                {s} · {logs.length} langkah {duration != null && ' · ' + duration + ' ms'}
              </small>
            </div>
            <Trace session={s} />
          </div>
        );
      })}
    </section>
  );
}
