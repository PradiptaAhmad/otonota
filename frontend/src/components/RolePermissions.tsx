import { toWibTimestamp } from '../utils/time';
import { useState } from 'react';
import { Pencil, Check, LockKeyhole, Trash2, ShieldCheck } from 'lucide-react';
import { Field } from '../ui';
import type { LucideIcon } from 'lucide-react';
import type { Role } from '../api/types';
import { parseGrants } from '../access';

interface Permission {
  key: string;
  label: string;
  Icon?: LucideIcon;
}

function Preview({ grants, name, options }: { grants: string[]; name: string; options: Permission[] }) {
  return (
    <div className="preview">
      <div className="row spread">
        <b>Pratinjau akses</b>
        <span>{name}</span>
      </div>
      <div className="menu-list" aria-live="polite">
        {grants.length ? (
          grants.map((g) => {
            const option = options.find((opt) => opt.key === g);
            const I = option?.Icon || ShieldCheck;
            return (
              <div key={g} className="row">
                <I size={16} />
                {option?.label || g}
              </div>
            );
          })
        ) : (
          <p>Belum ada menu</p>
        )}
      </div>
    </div>
  );
}

function RoleData({ role }: { role: Role }) {
  const { id, nama, grants, created_at = null, updated_at = null } = role;
  const data = {
    id,
    nama,
    grants,
    created_at: toWibTimestamp(created_at),
    updated_at: toWibTimestamp(updated_at),
  };
  return (
    <details className="role-data">
      <summary>Lihat data role untuk backend</summary>
      <small>Zona waktu WIB (UTC+7)</small>
      <pre>{JSON.stringify(data, null, 2)}</pre>
    </details>
  );
}

interface CardProps {
  role: Role;
  title: string;
  options: Permission[];
  locked: boolean;
  onEdit: (key?: string) => void;
}

export function RoleCard({ role: r, title, options, locked, onEdit }: CardProps) {
  const selected = parseGrants(r.grants ?? '');
  return (
    <div className="role">
      <div className="row wrap">
        <h3>{title}</h3>
        <span className="tag">
          {selected.length} dari {options.length} izin
        </span>
        <span className="grow"></span>
        {locked ? (
          <small>
            <LockKeyhole size={14} /> Akun pemilik
          </small>
        ) : (
          <button className="sm" onClick={() => onEdit()}>
            <Pencil />
            Atur izin
          </button>
        )}
      </div>
      <div className="chips mt-3">
        {options.map(({ key: k, label: s }) => {
          const on = selected.includes(k);
          return (
            <button
              className={'chip ' + (on ? 'on' : '')}
              disabled={locked}
              aria-pressed={on}
              key={k}
              onClick={() => onEdit(k)}
            >
              <span>{on && <Check size={13} />}</span>
              {s}
            </button>
          );
        })}
      </div>
      <RoleData role={r} />
    </div>
  );
}

interface FormProps {
  role?: Role;
  toggle?: string;
  options: Permission[];
  onCancel: () => void;
  onSave: (name: string, grants: string) => void;
  onDelete?: () => void;
  busy: boolean;
}

export function RoleForm({
  role,
  toggle,
  options,
  onCancel,
  onSave,
  onDelete,
  busy = false,
}: FormProps) {
  const [name, set] = useState(role?.nama || '');
  const [sel, change] = useState(() => {
    const selected = parseGrants(role?.grants ?? '');
    if (!toggle) return selected;
    return selected.includes(toggle) ? selected.filter((key) => key !== toggle) : [...selected, toggle];
  });
  return (
    <form
      className="role-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const ordered = options.map((opt) => opt.key).filter((key) => sel.includes(key));
        const extra = sel.filter((key) => !ordered.includes(key));
        onSave(name.trim(), [...ordered, ...extra].join(','));
      }}
    >
      <Field
        label="Nama role"
        value={name}
        placeholder="Supervisor Toko"
        onChange={(e) => set(e.target.value)}
        required
        maxLength={64}
      />
      <div className="chips">
        {options.map(({ key: k, label: s }) => (
          <label className={'chip ' + (sel.includes(k) ? 'on' : '')} key={k}>
            <input
              type="checkbox"
              checked={sel.includes(k)}
              onChange={(e) => change(e.target.checked ? [...sel, k] : sel.filter((j) => j !== k))}
            />
            {s}
          </label>
        ))}
      </div>
      <Preview options={options} grants={sel} name={name} />
      <p className="note">
        Perubahan izin berlaku untuk semua pegawai yang menggunakan role ini.
      </p>
      <div className="row end actions">
        {onDelete && (
          <button type="button" className="danger mr-auto" disabled={busy} onClick={onDelete}>
            <Trash2 /> Hapus role
          </button>
        )}
        <button type="button" onClick={onCancel} disabled={busy}>
          Batal
        </button>
        <button className="primary" disabled={busy || !name.trim() || !sel.length}>
          {busy ? 'Menyimpan…' : 'Simpan role'}
        </button>
      </div>
    </form>
  );
}
