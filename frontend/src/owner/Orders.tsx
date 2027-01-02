import { useState, type ReactNode } from 'react';
import { Bot, Check, Copy, MessageCircle } from 'lucide-react';
import { Field, Modal } from '../ui';
import type { PesananPembelian, Pemasok } from '../api/types';
import { orderCheck, poTotal, pending } from './model';
import { money, stamp, useOwner, fillTemplate } from './context';
import { Export, Table, Tabs, Trace } from './shared';
import { stages } from './demo';

const statuses = {
  PENDING_APPROVAL: 'Menunggu',
  APPROVED: 'Disetujui',
  SENT_TO_SUPPLIER: 'Diproses',
  PARTIAL_RECEIVED: 'Sebagian',
  BACKORDER: 'Susulan',
  COMPLETED: 'Selesai',
  CANCELLED: 'Ditolak / dibatalkan',
};
export function Message({
  supplier,
  body,
  close,
  children,
  editable = true,
}: {
  supplier?: Pemasok | null;
  body: string;
  close: () => void;
  children?: (text: string) => ReactNode;
  editable?: boolean;
}) {
  const { demo } = useOwner();
  const [text, setText] = useState(body);
  const [info, setInfo] = useState('');
  const phone = supplier?.no_wa?.replace(/\D/g, '').replace(/^0/, '62');
  return (
    <Modal title="Pesan untuk pemasok" close={close}>
      <div>
        <b>{supplier?.nama}</b>
        <small>{supplier?.no_wa || 'Nomor belum terdaftar'}</small>
      </div>
      <label>
        Isi pesan
        <textarea
          className="owner-text"
          rows={7}
          value={text}
          readOnly={!editable}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {editable ? (
        <div className="row wrap">
          <button
            disabled={!text.trim()}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setInfo('Pesan disalin.');
              } catch {
                setInfo('Pilih teks lalu salin secara manual.');
              }
            }}
          >
            <Copy />
            Salin
          </button>
          {!children && (
            <button
              disabled={!phone || !/^\d{8,15}$/.test(phone) || !text.trim()}
              onClick={() => {
                if (demo) setInfo('Simulasi wa.me. Tidak ada pesan yang dikirim.');
                else
                  window.open(
                    'https://wa.me/' + phone + '?text=' + encodeURIComponent(text),
                    '_blank',
                    'noopener,noreferrer',
                  );
              }}
            >
              <MessageCircle />
              {demo ? 'Simulasikan wa.me' : 'Buka wa.me'}
            </button>
          )}
        </div>
      ) : (
        <p className="owner-note">
          Ini ringkasan PO. Saat disetujui, server langsung mencoba mengirim pesan dengan format dari
          server.
        </p>
      )}
      {info && <p role="status">{info}</p>}
      {children?.(text)}
    </Modal>
  );
}
type Drafts = Record<number, Record<number, number>>;
function Order({
  po,
  edits,
  change,
}: {
  po: PesananPembelian;
  edits: Drafts;
  change: (qty: Record<number, number>) => void;
}) {
  const { data, demo, run, busy } = useOwner();
  const qty = edits[po.id] ?? {};
  const [dialog, set] = useState<'approve' | 'reject' | 'wa'>();
  const waiting = po.status === 'PENDING_APPROVAL';
  const editable = demo && waiting;
  const amounts = editable ? qty : {};
  const { minimum, issue, combined, cap } = orderCheck(data, po, amounts, edits);
  const total = editable ? poTotal(po, amounts) : po.total_biaya;
  const count = (i: PesananPembelian['items'][number]) => amounts[i.id] ?? i.jumlah_dipesan;
  const template =
    data.notifications?.templates.po ??
    'Halo {supplier}, berikut pesanan {po}.\n{items}\nOngkir {shipping}\nTotal {total}';
  const body =
    po.wa_draft ??
    fillTemplate(template, {
      supplier: po.pemasok?.nama ?? '',
      store: data.store?.name ?? 'Otonota',
      po: po.kode_po,
      items: po.items
        .map((i) => count(i) + ' × ' + i.produk?.nama + ' @ ' + money(i.harga_satuan_po))
        .join('\n'),
      shipping: money(po.ongkos_kirim),
      total: money(total),
    });
  async function decide(decision: 'approve' | 'reject', message?: string) {
    if (await run({ type: 'order', id: po.id, decision, message, quantities: amounts })) set(undefined);
  }
  return (
    <article className="owner-block stack">
      <div className="heading">
        <div>
          <div className="row wrap">
            <b>
              {po.kode_po} · {po.pemasok?.nama}
            </b>
            <span className={'tag ' + (waiting ? 'amber' : po.status === 'CANCELLED' ? 'rose' : '')}>
              {statuses[po.status]}
            </span>
          </div>
          <small>
            {po.pemasok?.no_wa || 'Nomor WA belum ada'}{' '}
            {po.dikirim_wa_pada
              ? ' · WA terkirim ' + stamp(po.dikirim_wa_pada)
              : po.status === 'SENT_TO_SUPPLIER'
                ? ' · WA belum terkonfirmasi'
                : po.status === 'APPROVED'
                  ? ' · wa.me siap'
                  : ''}
          </small>
        </div>
        <Trace session={po.rencana_restock?.kode_rencana} />
      </div>
      <Table head={['Produk', 'MOQ', 'Jumlah', 'Harga satuan', 'Subtotal']}>
        {po.items.map((i) => (
          <tr key={i.id}>
            <td>{i.produk?.nama}</td>
            <td>{demo || i.moq != null || i.produk_pemasok_id != null ? minimum(i) : '—'}</td>
            <td>
              {editable ? (
                <input
                  className="owner-qty"
                  type="number"
                  aria-label={'Jumlah ' + i.produk?.nama}
                  min={minimum(i)}
                  value={count(i) || ''}
                  onChange={(e) => change({ ...qty, [i.id]: Number(e.target.value) })}
                />
              ) : (
                count(i)
              )}
            </td>
            <td>{money(i.harga_satuan_po)}</td>
            <td>{money(count(i) * i.harga_satuan_po)}</td>
          </tr>
        ))}
      </Table>
      <div className="heading">
        <p>Ongkir {money(po.ongkos_kirim)}</p>
        <b>Total {money(total)}</b>
      </div>
      {waiting && cap != null && (
        <small>
          Gabungan {po.rencana_restock?.kode_rencana} · {money(combined)} dari {money(cap)}{' '}
          {combined <= cap ? '· Sesuai anggaran' : ''}
        </small>
      )}
      {waiting && issue && (
        <p role="alert" className="error">
          {issue}
        </p>
      )}
      {waiting ? (
        <div className="row wrap end">
          <button disabled={busy} className="danger" onClick={() => set('reject')}>
            Tolak draf
          </button>
          <button
            disabled={busy || !!issue || po.items.length === 0}
            className="primary"
            onClick={() => set('approve')}
          >
            Tinjau & setujui
          </button>
        </div>
      ) : (
        po.status !== 'CANCELLED' && (
          <div className="row spread wrap">
            <small>Disetujui {stamp(po.disetujui_pada)}</small>
            <Export
              name={po.kode_po}
              rows={[
                [
                  'PO',
                  'Pemasok',
                  'Produk',
                  'Jumlah',
                  'Harga',
                  'Subtotal',
                  'Ongkir PO',
                  'Total PO',
                  'Disetujui pada',
                  'ID pemilik',
                ],
                ...po.items.map((i) => [
                  po.kode_po,
                  po.pemasok?.nama,
                  i.produk?.nama,
                  i.jumlah_dipesan,
                  i.harga_satuan_po,
                  i.subtotal,
                  po.ongkos_kirim,
                  total,
                  po.disetujui_pada,
                  po.approved_by,
                ]),
              ]}
            />
            <button onClick={() => set('wa')}>Pesan WhatsApp</button>
          </div>
        )
      )}
      {dialog === 'reject' && (
        <Modal title={'Tolak ' + po.kode_po + '?'} close={() => set(undefined)}>
          <p>Pesanan {po.pemasok?.nama} akan dibatalkan.</p>
          <button disabled={busy} className="danger" onClick={() => decide('reject')}>
            Ya, tolak draf
          </button>
        </Modal>
      )}
      {(dialog === 'approve' || dialog === 'wa') && (
        <Message
          editable={demo || dialog === 'wa'}
          supplier={po.pemasok}
          body={body}
          close={() => set(undefined)}
        >
          {dialog === 'approve'
            ? (text) => (
                <button
                  disabled={busy || !text.trim()}
                  className="primary"
                  onClick={() => decide('approve', text)}
                >
                  <Check />
                  {demo ? 'Setujui PO simulasi' : 'Setujui & kirim WhatsApp'}
                </button>
              )
            : undefined}
        </Message>
      )}
    </article>
  );
}
export function Orders({ queue = false, selected }: { queue?: boolean; selected?: number }) {
  const [edits, update] = useState<Drafts>({});
  const { data, demo } = useOwner();
  const [filter, set] = useState('all');
  const orders = queue
    ? pending(data).orders.filter((p) => !selected || p.id === selected)
    : data.orders.filter((o) => filter === 'all' || filter === o.status);
  return (
    <>
      {!queue && <Tabs value={filter} select={set} choices={{ all: 'Semua PO', ...statuses }} />}
      {!orders.length ? (
        <p>Tidak ada pesanan dalam kategori ini.</p>
      ) : (
        <>
          {queue && !selected && (
            <div className="heading">
              <p>Total draf menunggu</p>
              <b>{money(orders.reduce((s, o) => s + poTotal(o, edits[o.id]), 0))}</b>
            </div>
          )}
          {!demo && orders.some((p) => p.status === 'PENDING_APPROVAL') && (
            <small>
              Jumlah dari server hanya bisa dibaca. Untuk revisi, tolak draf dan buat rencana baru.
            </small>
          )}
          {orders.map((p) => (
            <Order key={p.id} po={p} edits={edits} change={(qty) => update({ ...edits, [p.id]: qty })} />
          ))}
        </>
      )}
    </>
  );
}
export function Planner() {
  const { data, run, demo, busy } = useOwner();
  const [budget, setBudget] = useState(String(data.store?.default_restock_budget ?? 5000000));
  const [note, setNote] = useState('');
  const [step, setStep] = useState(0);
  return (
    <>
      <form
        className="card stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (step > 0 && step < 5) return;
          const form = e.currentTarget;
          if (demo)
            for (let i = 1; i <= 4; i++) {
              setStep(i);
              await new Promise((resolve) => setTimeout(resolve, 340));
              if (!form.isConnected) return;
            }
          else setStep(-1);
          const ok = await run({ type: 'plan', budget: Number(budget), note });
          setStep(ok ? 5 : 0);
        }}
      >
        <h2 className="row">
          <Bot />
          Perencanaan restok
        </h2>
        <p>Bandingkan kecepatan jual, harga pemasok, ongkir dan minimum pesanan sebelum membagi PO.</p>
        <div className="fields">
          <Field
            label="Batas anggaran (Rp)"
            type="number"
            required
            min={50000}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
          <Field
            label="Catatan untuk agen"
            maxLength={500}
            placeholder="Contoh, prioritaskan barang cepat laku"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        {step !== 0 && (
          <div className="owner-steps" role="status">
            {stages.map((label, i) => (
              <div key={label} className={step > i + 1 ? 'done' : step === i + 1 ? 'current' : ''}>
                {step > i + 1 ? '✓' : i + 1} · {label}
              </div>
            ))}
          </div>
        )}
        <div className="row spread wrap">
          <Trace session={data.plans[0]?.kode_rencana} />
          <button className="primary ml-auto" disabled={busy || (step !== 0 && step !== 5)}>
            {busy || (step > 0 && step < 5) ? 'Menyusun rencana…' : 'Jalankan restok AI'}
          </button>
        </div>
      </form>
      <section className="card stack" inert={step !== 0 && step !== 5}>
        <h2>Pesanan per pemasok</h2>
        <Orders />
      </section>
    </>
  );
}
