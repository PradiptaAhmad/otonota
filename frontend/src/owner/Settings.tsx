import { useState } from 'react';
import { Plus, MessageCircle } from 'lucide-react';
import { Field, Modal } from '../ui';
import {
  actions,
  quotes,
  resources,
  triggers,
  type Notifications,
  type Permissions,
  type RoleKey,
} from './model';
import { money, useOwner, stamp } from './context';
import { Tabs, Table, Waiting } from './shared';

export function Suppliers({ catalog }: { catalog: boolean }) {
  const { data, demo, busy, run, go } = useOwner();
  const [open, set] = useState(false);
  const list = quotes(data);
  if (catalog)
    return (
      <section className="card stack">
        <h2>Kuotasi & katalog lokal</h2>
        <Table head={['Pemasok', 'Produk', 'Harga satuan', 'MOQ', 'Ongkir', 'Sumber', 'Diperbarui']}>
          {list.map((q) => (
            <tr key={q.id}>
              <td>{q.supplier?.nama ?? '—'}</td>
              <td>{q.product.nama}</td>
              <td>{money(q.harga_beli)}</td>
              <td>{q.moq}</td>
              <td>{money(q.ongkos_kirim)}</td>
              <td>
                {q.sumber === 'API' ? 'API' : q.sumber === 'LOCAL_CATALOG' ? 'Katalog lokal' : '—'}
              </td>
              <td>{stamp(q.updated_at)}</td>
            </tr>
          ))}
        </Table>
        {!list.length && <p>Kuotasi belum tersedia.</p>}
      </section>
    );
  return (
    <section className="card stack">
      <div className="heading">
        <h2>Daftar pemasok · {data.suppliers.length}</h2>
        <button className="primary" onClick={() => set(true)}>
          <Plus />
          Tambah pemasok
        </button>
      </div>
      <Table head={['Nama pemasok', 'WhatsApp', 'Sumber kuotasi', 'Ongkir default', 'Status']}>
        {data.suppliers.map((s) => (
          <tr key={s.id}>
            <td>
              <b>{s.nama}</b>
            </td>
            <td>{s.no_wa || '—'}</td>
            <td>{(s.is_api_enabled ?? !!s.api_endpoint) ? 'API / simulator' : 'Katalog lokal'}</td>
            <td>{money(s.ongkos_kirim_default)}</td>
            <td>
              <span className="tag">{s.aktif === false ? 'Nonaktif' : 'Aktif'}</span>
            </td>
          </tr>
        ))}
      </Table>
      {!data.suppliers.length && <p>Belum ada pemasok.</p>}
      {!demo && (
        <button className="link self-start" onClick={() => go('pengaturan', 'integrations')}>
          Kelola nomor pemasok
        </button>
      )}
      {open && (
        <Modal title="Tambah pemasok" close={() => set(false)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              if (
                await run({
                  type: 'supplier',
                  supplier: {
                    nama: String(fields.get('name')).trim(),
                    no_wa: String(fields.get('phone')),
                    ongkos_kirim_default: Number(fields.get('shipping')),
                    is_api_enabled: fields.has('api'),
                    aktif: true,
                  },
                })
              )
                set(false);
            }}
          >
            <Field name="name" label="Nama pemasok" required pattern=".*\S.*" maxLength={150} />
            <Field
              name="phone"
              label="WhatsApp (misalnya 628123456789)"
              type="tel"
              required
              pattern="[0-9]{8,15}"
            />
            <Field
              name="shipping"
              label="Ongkir default (Rp)"
              type="number"
              min={0}
              defaultValue={0}
              required
            />
            <label className="owner-check">
              <input type="checkbox" name="api" />
              Aktifkan API kuotasi
            </label>
            {!demo && <Waiting />}
            <button className="primary" disabled={!demo || busy}>
              Simpan pemasok
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function StoreSettings() {
  const { data, run, busy } = useOwner();
  const store = data.store;
  return (
    <section className="card stack">
      <h2>Profil & ambang toko</h2>
      {!store && <Waiting />}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!store) return;
          const f = new FormData(e.currentTarget);
          run({
            type: 'store',
            store: {
              ...store,
              name: String(f.get('name')).trim(),
              address: String(f.get('address')),
              default_min_margin_pct: Number(f.get('margin')),
              default_restock_budget: Number(f.get('budget')),
            },
          });
        }}
      >
        <fieldset className="fields" disabled={!store || busy}>
          <Field
            label="Nama gerai"
            name="name"
            defaultValue={store?.name}
            required
            pattern=".*\S.*"
            maxLength={120}
          />
          <Field label="Alamat" name="address" defaultValue={store?.address} />
          <Field
            label="Margin minimum (%)"
            type="number"
            name="margin"
            required
            min={0}
            max={99.99}
            step={0.01}
            defaultValue={store?.default_min_margin_pct}
          />
          <Field
            label="Anggaran restok (Rp)"
            type="number"
            name="budget"
            required
            min={50000}
            defaultValue={store?.default_restock_budget}
          />
        </fieldset>
        <div className="heading">
          <small>
            Sisa kuota AI · {store?.ai_limit_remaining?.toLocaleString('id-ID') ?? '—'} token
          </small>
          <button disabled={!store || busy} className="primary">
            Simpan pengaturan
          </button>
        </div>
      </form>
    </section>
  );
}
export function Staff() {
  const { data } = useOwner();
  return (
    <section className="card stack">
      <h2>Akun staf</h2>
      <Table head={['Nama', 'Email', 'Peran', 'Status']}>
        {data.staff.map((s) => (
          <tr key={s.id}>
            <td>{s.nama}</td>
            <td>{s.email}</td>
            <td>{s.role?.nama ?? s.peran}</td>
            <td>{s.aktif ? 'Aktif' : 'Nonaktif'}</td>
          </tr>
        ))}
      </Table>
    </section>
  );
}
function Matrix({ role }: { role: RoleKey }) {
  const { data, run, busy } = useOwner();
  const [map, set] = useState<Permissions>(data.permissions?.[role] ?? {});
  return (
    <>
      <Table head={['Sumber data', 'Baca', 'Tulis', 'Setujui']}>
        {(Object.keys(resources) as (keyof typeof resources)[]).map((key) => (
          <tr key={key}>
            <td>
              {resources[key]}
              <small>{key}</small>
            </td>
            {actions.map((action) => {
              const values = map[key] ?? map['*'] ?? [];
              return (
                <td key={action}>
                  <input
                    className="owner-checkbox"
                    type="checkbox"
                    aria-label={key + ' ' + action}
                    disabled={!data.permissions || role === 'admin' || action === 'approve'}
                    checked={values.includes(action)}
                    onChange={(e) =>
                      set({
                        ...map,
                        [key]: e.target.checked
                          ? [...values, action]
                          : values.filter((a) => a !== action),
                      })
                    }
                  />
                </td>
              );
            })}
          </tr>
        ))}
      </Table>
      <small>Hanya pemilik yang dapat menyetujui keputusan finansial.</small>
      {data.permissions && (
        <>
          <h3>Pratinjau roles.permissions</h3>
          <pre className="owner-code">{JSON.stringify(map, null, 2)}</pre>
          {role !== 'admin' && (
            <button
              className="primary self-start"
              disabled={busy}
              onClick={() => run({ type: 'permissions', role, permissions: map })}
            >
              Simpan izin
            </button>
          )}
        </>
      )}
    </>
  );
}
export function Roles() {
  const { data, go, demo } = useOwner();
  const [role, set] = useState<RoleKey>('gudang');
  return (
    <section className="card stack">
      <h2>Matriks izin per peran</h2>
      {!data.permissions && (
        <>
          <Waiting />
          <button className="link self-start" onClick={() => go('pegawai')}>
            Atur akses halaman pegawai
          </button>
        </>
      )}
      <Tabs
        choices={{ admin: 'Pemilik', gudang: 'Gudang', kasir: 'Kasir' }}
        value={role}
        select={(v) => set(v as RoleKey)}
      />
      {demo && <small>Simulasi matriks izin. Hak akses akun asli tetap sama.</small>}
      <Matrix role={role} key={role} />
    </section>
  );
}
export function Messages({ brief = false }: { brief?: boolean }) {
  const { data, run, busy, go } = useOwner();
  return (
    <section className="card stack">
      <div className="heading">
        <h2>Notifikasi WA pemilik</h2>
        {brief && (
          <button className="link" onClick={() => go('pengaturan', 'wa')}>
            Atur notifikasi
          </button>
        )}
      </div>
      {!data.messages?.length && (
        <p>{data.messages ? 'Belum ada pesan.' : 'Riwayat pesan belum tersedia dari server.'}</p>
      )}
      {data.messages?.slice(0, brief ? 2 : undefined).map((m) => (
        <div key={m.id} className="row wrap spread">
          <div className="flex-1">
            <b>
              {m.type === 'test' ? 'Tes' : triggers[m.type]} · {m.ref}
            </b>
            <small>
              {stamp(m.created_at)} · {m.message}
            </small>
          </div>
          <span
            className={'tag ' + (m.status === 'FAILED' ? 'rose' : m.status === 'PENDING' ? 'amber' : '')}
          >
            {{ FAILED: 'Gagal', SENT: 'Terkirim', PENDING: 'Menunggu' }[m.status]}
          </span>
          {!brief && m.status === 'FAILED' && (
            <button disabled={busy} onClick={() => run({ type: 'retry', id: m.id })}>
              Kirim ulang
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
function Configure({ current }: { current: Notifications }) {
  const { run, busy } = useOwner();
  const [config, set] = useState(current);
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        run({ type: 'notifications', settings: config });
      }}
    >
      <Field
        type="tel"
        label="WhatsApp pemilik (dengan persetujuan)"
        pattern="[0-9]{8,15}"
        value={config.owner_phone}
        onChange={(e) => set({ ...config, owner_phone: e.target.value })}
      />
      <small>Kosongkan nomor untuk menghentikan notifikasi otomatis.</small>
      <div className="fields">
        {(Object.keys(triggers) as (keyof typeof triggers)[]).map((key) => (
          <label className="owner-check" key={key}>
            <input
              type="checkbox"
              checked={config.enabled[key]}
              onChange={(e) =>
                set({ ...config, enabled: { ...config.enabled, [key]: e.target.checked } })
              }
            />
            {triggers[key]}
          </label>
        ))}
      </div>
      <h3>Template pesan untuk pemasok</h3>
      <div className="fields">
        {(['po', 'shortage'] as const).map((key) => (
          <label key={key}>
            {key === 'po' ? 'PO disetujui' : 'Selisih & susulan'}
            <textarea
              className="owner-text"
              rows={6}
              required
              value={config.templates[key]}
              onChange={(e) =>
                set({ ...config, templates: { ...config.templates, [key]: e.target.value } })
              }
            />
          </label>
        ))}
      </div>
      <small>
        {
          'Gunakan {supplier}, {store}, {po}, {items}, serta {total} dan {shipping} untuk PO atau {action} untuk selisih.'
        }
      </small>
      <div className="chips">
        <button disabled={busy} className="primary">
          Simpan pengaturan WA
        </button>
        <button
          type="button"
          disabled={busy || !current.owner_phone || current.owner_phone !== config.owner_phone}
          onClick={() => run({ type: 'test' })}
        >
          Kirim pesan tes
        </button>
      </div>
    </form>
  );
}
export function NotificationsPanel() {
  const { data, go, demo } = useOwner();
  return (
    <>
      <section className="card stack">
        <div className="heading">
          <h2 className="row">
            <MessageCircle />
            Gateway WhatsApp
          </h2>
          <span className={'tag ' + (data.gateway ? '' : 'amber')}>
            {data.gateway == null ? 'Belum diketahui' : data.gateway ? 'Terhubung' : 'Belum terhubung'}
          </span>
        </div>
        {!demo && (
          <button className="link self-start" onClick={() => go('pengaturan', 'integrations')}>
            Buka integrasi & tes koneksi
          </button>
        )}
        {!data.notifications && <Waiting />}
      </section>
      {data.notifications && <Configure current={data.notifications} />}
      <Messages />
    </>
  );
}
