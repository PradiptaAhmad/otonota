import { useState } from 'react';
import { Check, Save, Shield, Trash2, UserCheck, UserPlus, Users, UserX } from 'lucide-react';
import { apiFetch } from '../api/client';

const DEFAULT_PERMS = [
  { key: 'pos', label: 'Kasir POS' },
  { key: 'dashboard', label: 'Admin Pemilik' },
  { key: 'restock', label: 'Agen AI Restock' },
  { key: 'penerimaan', label: 'Gudang & Nota' },
  { key: 'kelola-produk', label: 'Kelola Produk' },
  { key: 'margin', label: 'Margin & Integrasi' },
  { key: 'pegawai', label: 'Pegawai & Role' },
];

function parseGrants(grantsStr) {
  return String(grantsStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function PegawaiRoleView({ pegawaiData, onRefresh }) {
  const pegawaiList = pegawaiData?.pegawai || [];
  const rolesList = pegawaiData?.roles || [];
  const permOptions = pegawaiData?.available_permissions || DEFAULT_PERMS;

  const [form, setForm] = useState({
    nama: '',
    email: '',
    password: '',
    no_wa: '',
    usersrole_id: '',
  });
  const [roleForm, setRoleForm] = useState({
    nama: '',
    grants: 'pos',
  });
  const [roleEdits, setRoleEdits] = useState({});
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const getRoleGrantsStr = (r) => roleEdits[r.id]?.grants ?? r.grants ?? '';
  const getRoleName = (r) => roleEdits[r.id]?.nama ?? r.nama ?? '';

  const toggleRolePerm = (role, permKey) => {
    const list = parseGrants(getRoleGrantsStr(role));
    const next = list.includes(permKey)
      ? list.filter((k) => k !== permKey)
      : [...list, permKey];
    setRoleEdits((prev) => ({
      ...prev,
      [role.id]: { ...(prev[role.id] || {}), grants: next.join(',') },
    }));
  };

  const handleSaveRole = async (role) => {
    const grantsStr = getRoleGrantsStr(role).trim();
    if (!grantsStr) {
      setError('Grants minimal harus berisi 1 izin halaman.');
      return;
    }
    setFeedback('');
    setError('');
    try {
      const res = await apiFetch(`/usersrole/${role.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          nama: getRoleName(role),
          grants: grantsStr,
        }),
      });
      setFeedback(res.message);
      setRoleEdits((prev) => {
        const copy = { ...prev };
        delete copy[role.id];
        return copy;
      });
      onRefresh?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRole = async (role) => {
    setFeedback('');
    setError('');
    try {
      const res = await apiFetch(`/usersrole/${role.id}`, { method: 'DELETE' });
      setFeedback(res.message);
      onRefresh?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddPegawai = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback('');
    setError('');
    try {
      const selectedRoleId = form.usersrole_id || rolesList[1]?.id || rolesList[0]?.id;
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
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (id) => {
    try {
      const res = await apiFetch(`/pegawai/${id}/toggle`, { method: 'PATCH' });
      setFeedback(res.message);
      onRefresh?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddRole = async (e) => {
    e.preventDefault();
    setFeedback('');
    setError('');
    try {
      const res = await apiFetch('/usersrole', {
        method: 'POST',
        body: JSON.stringify(roleForm),
      });
      setFeedback(res.message);
      setRoleForm({ nama: '', grants: 'pos' });
      onRefresh?.();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3 rounded-xl bg-mint border border-sage/40 text-xs font-semibold text-ink">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Form Tambah Pegawai */}
        <form
          onSubmit={handleAddPegawai}
          className="lg:col-span-5 bg-ivory border border-border-soft rounded-2xl p-5 space-y-3"
        >
          <h2 className="font-bold text-base flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-sage-dark" />
            Tambah Pegawai Baru
          </h2>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block font-semibold text-ink-muted mb-1">Nama Lengkap</label>
              <input
                required
                placeholder="mis. Andi Pratama"
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft"
              />
            </div>
            <div>
              <label className="block font-semibold text-ink-muted mb-1">Email Login</label>
              <input
                required
                type="email"
                placeholder="mis. andi@otonota.id"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-ink-muted mb-1">Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  placeholder="Min. 6 karakter"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft"
                />
              </div>
              <div>
                <label className="block font-semibold text-ink-muted mb-1">No. WhatsApp</label>
                <input
                  placeholder="62812..."
                  value={form.no_wa}
                  onChange={(e) => setForm({ ...form, no_wa: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-ink-muted mb-1">Role (usersrole)</label>
              <select
                required
                value={form.usersrole_id || rolesList[1]?.id || rolesList[0]?.id || ''}
                onChange={(e) => setForm({ ...form, usersrole_id: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-cream border border-border-soft font-semibold"
              >
                {rolesList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-xs cursor-pointer transition"
          >
            {submitting ? 'Menyimpan...' : 'Daftarkan Pegawai'}
          </button>
        </form>

        {/* Daftar Pegawai */}
        <div className="lg:col-span-7 bg-ivory border border-border-soft rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Users className="w-5 h-5 text-sage-dark" />
              Daftar Pegawai Terdaftar
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-mint font-semibold">
              {pegawaiList.length} Akun
            </span>
          </div>

          <div className="divide-y divide-border-soft">
            {pegawaiList.map((p) => (
              <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-ink">{p.nama}</span>
                    <span className="px-2 py-0.5 rounded-full bg-mint text-ink font-semibold uppercase text-[10px]">
                      {p.role?.nama || p.peran}
                    </span>
                    {!p.aktif && (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold text-[10px]">
                        NONAKTIF
                      </span>
                    )}
                  </div>
                  <p className="text-ink-muted mt-0.5">
                    {p.email} {p.no_wa ? `• WA: ${p.no_wa}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggle(p.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    p.aktif
                      ? 'bg-cream border-border-soft hover:bg-red-50 text-ink-muted'
                      : 'bg-mint border-sage text-ink'
                  }`}
                >
                  {p.aktif ? (
                    <>
                      <UserX className="w-3.5 h-3.5" /> Nonaktifkan
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" /> Aktifkan
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CRUD UsersRole (id: uuid, nama: varchar, grants: liststr comma-separated) */}
      <div className="bg-ivory border border-border-soft rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="font-bold text-base flex items-center gap-2">
            <Shield className="w-5 h-5 text-sage-dark" />
            CRUD Role &amp; Grants (<code>usersrole</code>)
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            Kolom: <code>id</code> (uuid), <code>nama</code> (varchar), <code>grants</code> (liststr dipisahkan koma), <code>created_at</code>, <code>updated_at</code>.
          </p>
        </div>

        <div className="space-y-3">
          {rolesList.map((r) => {
            const grantsStr = getRoleGrantsStr(r);
            const activePerms = parseGrants(grantsStr);
            const isBuiltin = ['pemilik', 'kasir', 'gudang'].includes(String(r.nama).toLowerCase());
            return (
              <div key={r.id} className="p-4 rounded-2xl bg-cream/60 border border-border-soft space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={getRoleName(r)}
                      onChange={(e) =>
                        setRoleEdits((prev) => ({
                          ...prev,
                          [r.id]: { ...(prev[r.id] || {}), nama: e.target.value },
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-ivory border border-border-soft font-bold text-sm text-ink w-36"
                    />
                    <code className="px-2 py-0.5 rounded bg-mint font-mono text-[10px] text-ink-muted">
                      id: {r.id}
                    </code>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveRole(r)}
                      className="px-3.5 py-1.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Simpan
                    </button>
                    {!isBuiltin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRole(r)}
                        className="px-2.5 py-1.5 rounded-xl bg-ivory border border-border-soft hover:bg-red-50 text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                    grants (pisahkan dengan koma)
                  </label>
                  <input
                    value={grantsStr}
                    onChange={(e) =>
                      setRoleEdits((prev) => ({
                        ...prev,
                        [r.id]: { ...(prev[r.id] || {}), grants: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-1.5 rounded-xl bg-ivory border border-border-soft font-mono text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {permOptions.map((opt) => {
                    const checked = activePerms.includes(opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => toggleRolePerm(r, opt.key)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                          checked
                            ? 'bg-mint border-sage text-ink'
                            : 'bg-ivory border-border-soft text-ink-muted hover:bg-cream'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center ${
                            checked ? 'bg-sage text-ink' : 'border border-border-soft'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Form Tambah Role Baru */}
        <form onSubmit={handleAddRole} className="pt-3 border-t border-border-soft space-y-3 text-xs">
          <p className="font-bold text-ink">Tambah Role Baru:</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              required
              placeholder="nama (mis. supervisor)"
              value={roleForm.nama}
              onChange={(e) => setRoleForm({ ...roleForm, nama: e.target.value })}
              className="px-3 py-2 rounded-xl bg-cream border border-border-soft"
            />
            <input
              required
              placeholder="grants (mis. pos,penerimaan,kelola-produk)"
              value={roleForm.grants}
              onChange={(e) => setRoleForm({ ...roleForm, grants: e.target.value })}
              className="px-3 py-2 rounded-xl bg-cream border border-border-soft font-mono"
            />
            <button
              type="submit"
              className="py-2 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold cursor-pointer"
            >
              + Tambah Role
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
