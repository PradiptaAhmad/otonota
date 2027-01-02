import type { PegawaiData, Role } from '../api/types';
import { parseGrants } from '../access';
import { useState, type SubmitEvent } from 'react';
import {
  Check,
  Shield,
  UserPlus,
  Users,
  Plus,
  ScanBarcode,
  LayoutDashboard,
  ShoppingCart,
  PackageCheck,
  Boxes,
  BadgePercent,
  UsersRound,
} from 'lucide-react';
import { apiFetch, errorMessage } from '../api/client';
import { Modal } from '../ui';
import { RoleCard, RoleForm } from './RolePermissions';

const DEFAULT_PERMS = [
  { key: 'pos', label: 'Kasir POS', Icon: ScanBarcode },
  { key: 'dashboard', label: 'Admin Pemilik', Icon: LayoutDashboard },
  { key: 'restock', label: 'Agen AI Restok', Icon: ShoppingCart },
  { key: 'penerimaan', label: 'Gudang & Nota', Icon: PackageCheck },
  { key: 'kelola-produk', label: 'Kelola Produk', Icon: Boxes },
  { key: 'margin', label: 'Margin & Integrasi', Icon: BadgePercent },
  { key: 'pegawai', label: 'Pegawai & Role', Icon: UsersRound },
];

interface Props {
  pegawaiData: PegawaiData | null;
  onRefresh: () => void;
}

export default function PegawaiRoleView({ pegawaiData, onRefresh }: Props) {
  const pegawaiList = pegawaiData?.pegawai || [];
  const rolesList = pegawaiData?.roles || [];
  const permOptions = (pegawaiData?.available_permissions || DEFAULT_PERMS).map(
    (opt) => DEFAULT_PERMS.find((p) => p.key === opt.key) ?? opt,
  );
  const [editor, edit] = useState<{ role?: Role; toggle?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [roleError, setRoleError] = useState('');
  const role = editor?.role;
  const builtin = role && ['pemilik', 'kasir', 'gudang'].includes(role.nama.toLowerCase());
  const displayRole = (r: Role) => (r?.nama.toLowerCase() === 'kasir' ? { ...r, nama: 'Kasir POS' } : r);
  const [form, setForm] = useState({
    nama: '',
    email: '',
    password: '',
    no_wa: '',
    usersrole_id: '',
  });
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function closeEditor() {
    if (saving) return;
    setRoleError('');
    edit(null);
  }

  async function saveRole(nama: string, grants: string, remove = false) {
    if (saving) return;
    if (remove && (!role || !window.confirm('Hapus role ' + role.nama + '?'))) return;
    setSaving(true);
    setFeedback('');
    setRoleError('');
    setError('');
    try {
      // Preserve Laravel's built-in role identifier when only permissions changed.
      const original = role && displayRole(role).nama === nama ? role.nama : nama;
      const res = await apiFetch(role ? '/usersrole/' + role.id : '/usersrole', {
        method: remove ? 'DELETE' : role ? 'PUT' : 'POST',
        body: remove ? undefined : JSON.stringify({ nama: original, grants }),
      });
      setFeedback(res.message);
      edit(null);
      await onRefresh?.();
    } catch (err) {
      setRoleError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const handleAddPegawai = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback('');
    setError('');
    try {
      const selectedRoleId = selected?.id;
      const res = await apiFetch('/pegawai', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          usersrole_id: selectedRoleId,
        }),
      });
      setFeedback(res.message);
      setForm({
        nama: '',
        email: '',
        password: '',
        no_wa: '',
        usersrole_id: '',
      });
      onRefresh?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (id: number) => {
    try {
      const res = await apiFetch(`/pegawai/${id}/toggle`, { method: 'PATCH' });
      setFeedback(res.message);
      onRefresh?.();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const selected =
    rolesList.find((r) => String(r.id) === String(form.usersrole_id)) ||
    rolesList.find((r) => r.nama.toLowerCase() === 'kasir');
  return (
    <>
      {feedback && (
        <div role="status" className="note p-3 rounded-xl">
          {feedback}
        </div>
      )}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <div className="duo staff">
        <form onSubmit={handleAddPegawai} className="card stack">
          <h2>
            <UserPlus size={21} />
            Daftarkan pegawai
          </h2>
          <div className="fields">
            <label>
              Nama lengkap
              <input
                required
                value={form.nama}
                placeholder="Nisa Putri"
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
              />
            </label>
            <label>
              WhatsApp
              <input
                type="tel"
                value={form.no_wa}
                placeholder="62812…"
                onChange={(e) => setForm({ ...form, no_wa: e.target.value })}
              />
            </label>
            <label>
              Email
              <input
                required
                type="email"
                value={form.email}
                placeholder="nisa@contoh.id"
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <label>
              Kata sandi
              <input
                required
                type="password"
                autoComplete="new-password"
                minLength={6}
                placeholder="Minimal 6 karakter"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </label>
          </div>
          <label>
            Role
            <select
              required
              value={selected?.id || ''}
              onChange={(e) => setForm({ ...form, usersrole_id: e.target.value })}
            >
              {!selected && <option value="">Pilih role</option>}
              {rolesList.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nama}
                </option>
              ))}
            </select>
          </label>
          <div>
            <b>Izin yang didapat</b>
            <div className="chips mt-2">
              {permOptions
                .filter((opt) => parseGrants(selected?.grants ?? '').includes(opt.key))
                .map((opt) => (
                  <span key={opt.key} className="tag">
                    <Check size={14} />
                    {opt.label}
                  </span>
                ))}
            </div>
          </div>
          <button className="primary" disabled={submitting || !selected}>
            <UserPlus />
            {submitting ? 'Menyimpan…' : 'Daftarkan pegawai'}
          </button>
        </form>
        <section className="card">
          <div className="row spread wrap mb-3">
            <h2>
              <Users size={21} />
              Daftar pegawai
            </h2>
            <span className="tag">{pegawaiList.filter((p) => p.aktif).length} aktif</span>
          </div>
          <div className="people">
            {!pegawaiList.length && <p>Belum ada pegawai yang terdaftar.</p>}
            {pegawaiList.map((p) => (
              <div className="line" key={p.id}>
                <span className="avatar">{p.nama?.[0]}</span>
                <div className="flex-1">
                  <b>{p.nama}</b>
                  <small>{p.email}</small>
                  {p.no_wa && <small>{p.no_wa}</small>}
                </div>
                <span className={p.aktif ? 'tag' : 'tag rose'}>
                  {p.aktif ? p.role?.nama || p.peran : 'Nonaktif'}
                </span>
                <button
                  className="sm"
                  onClick={() => {
                    if (!p.aktif || window.confirm('Nonaktifkan akun ' + p.nama + '?'))
                      handleToggle(p.id);
                  }}
                >
                  {p.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="card stack">
        <div className="heading">
          <div>
            <h2>
              <Shield size={21} />
              Izin halaman per role
            </h2>
            <p>Perubahan berlaku bagi semua pegawai dengan role yang sama.</p>
          </div>
          <button className="primary" onClick={() => edit({})}>
            <Plus /> Buat role
          </button>
        </div>
        {rolesList.map((r) => (
          <RoleCard
            key={r.id}
            role={r}
            title={displayRole(r).nama}
            options={permOptions}
            locked={r.nama.toLowerCase() === 'pemilik'}
            onEdit={(toggle) => edit({ role: r, toggle })}
          />
        ))}
      </section>
      {editor && (
        <Modal title={role ? 'Atur izin role' : 'Buat role baru'} close={closeEditor} error={roleError}>
          <RoleForm
            role={role && displayRole(role)}
            toggle={editor.toggle}
            options={permOptions}
            busy={saving}
            onCancel={closeEditor}
            onSave={saveRole}
            onDelete={role && !builtin ? () => saveRole('', '', true) : undefined}
          />
        </Modal>
      )}
    </>
  );
}
