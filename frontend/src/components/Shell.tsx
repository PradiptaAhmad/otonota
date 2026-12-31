import { Label, Tile, Heading } from '../ui';
import { useEffect, useRef, useState } from 'react';
import {
  ScanBarcode,
  Store,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  RefreshCw,
  Menu,
  X,
  CircleUserRound,
  ArrowUpRight,
} from 'lucide-react';
import logo from '../assets/brand-light.svg';
import { DashboardHeading } from './DashboardHeading';
import './workspace.css';

import type { ReactNode } from 'react';
import type { Pengguna } from '../api/types';
import type { MenuEntry, PageId } from './navigation';

interface Props {
  user: Pengguna;
  tabs: MenuEntry[];
  current: string;
  go: (page: PageId) => void;
  logout: () => void;
  count: number;
  badges?: Partial<Record<PageId, number>>;
  storeName?: string;
  demo?: boolean;
  refresh: () => void;
  refreshing: boolean;
  children: ReactNode;
}

export default function Shell({
  user,
  tabs,
  current,
  go,
  logout,
  count,
  badges,
  storeName,
  demo,
  refresh,
  refreshing,
  children,
}: Props) {
  const shortcuts = ['dashboard', 'kelola-produk', 'pos', 'pegawai'];
  const [drawer, show] = useState(false);
  const account = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const page = tabs.find((t) => t.id === current);
  const has = (id: PageId) => tabs.some((t) => t.id === id);
  const sections = [...new Set(tabs.map((t) => t.section))];
  const openProfile = () => account.current?.showModal();
  const role = user.role?.nama || user.peran;
  const initials = user.nama
    ?.split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
  const [search, setSearch] = useState('');
  const launcher = useRef<HTMLDialogElement>(null);
  const home = page?.id === 'dashboard';
  const matches = tabs.filter((tab) => tab.label.toLowerCase().includes(search.trim().toLowerCase()));
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault();
        show(false);
        launcher.current?.showModal();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [current]);
  useEffect(() => {
    if (!drawer) return;
    close.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        show(false);
        toggle.current?.focus();
      }
    }
    const wide = window.matchMedia('(min-width:961px)');
    function dismiss() {
      show(false);
    }
    wide.addEventListener('change', dismiss);
    window.addEventListener('keydown', key);
    window.addEventListener('hashchange', dismiss);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('hashchange', dismiss);
      wide.removeEventListener('change', dismiss);
    };
  }, [drawer]);
  function visit(id: PageId) {
    launcher.current?.close();
    show(false);
    go(id);
  }
  function nav({ id, label, Icon }: MenuEntry) {
    const badge = id === 'persetujuan' ? count : (badges?.[id] ?? 0);
    return (
      <button
        key={id}
        aria-current={current === id ? 'page' : undefined}
        className={current === id ? 'active' : ''}
        onClick={() => visit(id)}
      >
        <Icon />
        {label}
        {badge > 0 && <span className="tag amber ml-auto">{badge}</span>}
      </button>
    );
  }
  const primary = shortcuts
    .map((id) => tabs.find((t) => t.id === id))
    .filter((item) => item !== undefined);
  const quick = primary.length ? primary : tabs.slice(0, 3);
  return (
    <div className={drawer ? 'app drawer' : 'app'}>
      {drawer && (
        <button
          tabIndex={-1}
          className="backdrop"
          aria-label="Tutup navigasi"
          onClick={() => show(false)}
        />
      )}
      <aside>
        <div className="brand">
          <img src={logo} width="165" alt="OTONOTA" />
          <button
            ref={close}
            className="icon mobile"
            aria-label="Tutup menu"
            onClick={() => show(false)}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Menu utama">
          {sections.map((s) => {
            const items = tabs.filter((t) => t.section === s);
            return (
              items.length > 0 && (
                <div key={s}>
                  <small>{s}</small>
                  {items.map(nav)}
                </div>
              )
            );
          })}
        </nav>
        <button className="status" disabled={refreshing} onClick={refresh}>
          <b>
            <i /> {demo ? 'Demo lokal' : 'Sesi aktif'}
          </b>
          <span>
            <RefreshCw size={16} />
            {demo ? 'Reset demo' : refreshing ? 'Memuat…' : 'Perbarui data'}
          </span>
        </button>
      </aside>
      <div className="workspace" inert={drawer}>
        <header>
          <button ref={toggle} aria-label="Buka menu" className="icon mobile" onClick={() => show(true)}>
            <Menu />
          </button>
          <div className="row shop">
            <Tile i={Store} c="cream" />
            <Label title={storeName || 'OTONOTA'} sub={demo ? 'Simulasi pemilik' : 'Operasional toko'} />
          </div>
          <div className="row tools ml-auto">
            <button
              className="launch-search"
              aria-label="Cari menu"
              onClick={() => launcher.current?.showModal()}
            >
              <Search />
              <span>Cari menu</span>
              <kbd>Ctrl K</kbd>
            </button>
            {has('persetujuan') && (
              <button
                aria-label={'Persetujuan tertunda, ' + count}
                className="icon notify"
                onClick={() => visit('persetujuan')}
              >
                <Bell />
                {count > 0 && <i />}
              </button>
            )}
            <button className="ghost profile" aria-label="Buka profil" onClick={openProfile}>
              <span className="avatar">{initials}</span>
              <Label title={user.nama} sub={role} />
              <ChevronDown />
            </button>
          </div>
        </header>
        <main key={current} className={home ? 'overview' : ''}>
          {home && (
            <DashboardHeading
              name={user.nama}
              onRestock={has('restock') ? () => visit('restock') : null}
            />
          )}
          {page?.title && !home && (
            <Heading title={page.title} sub={page.sub}>
              {current === 'pos' && <span className="tag">Kasir aktif</span>}
              {current === 'transaksi' && has('pos') && (
                <button className="primary" onClick={() => visit('pos')}>
                  <ScanBarcode />
                  Buka kasir
                </button>
              )}
            </Heading>
          )}
          {children}
        </main>
        <div className="bottom">
          {quick.map(nav)}
          <button onClick={openProfile}>
            <CircleUserRound />
            Akun
          </button>
        </div>
      </div>
      <dialog
        ref={launcher}
        aria-label="Pencarian menu"
        className="pad launcher"
        onClose={() => setSearch('')}
        onClick={(e) => {
          if (e.target === launcher.current) launcher.current?.close();
        }}
      >
        <div className="row">
          <input
            type="search"
            autoFocus
            aria-label="Nama menu"
            placeholder="Cari menu"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches[0]) {
                e.preventDefault();
                visit(matches[0].id);
              }
            }}
          />
          <button
            className="icon"
            aria-label="Tutup pencarian"
            onClick={() => launcher.current?.close()}
          >
            <X />
          </button>
        </div>
        {matches.map(({ id, label, Icon }) => (
          <button className="line" key={id} onClick={() => visit(id)}>
            <Icon />
            {label}
            <ArrowUpRight className="ml-auto" />
          </button>
        ))}
        {!matches.length && <p className="mt-4">Menu tidak ditemukan.</p>}
      </dialog>
      <dialog ref={account} className="pad" aria-label="Akun saya">
        <div className="stack">
          <div className="row spread">
            <h2>Akun saya</h2>
            <button className="icon" aria-label="Tutup profil" onClick={() => account.current?.close()}>
              <X />
            </button>
          </div>
          <div className="row">
            <span className="avatar">{initials}</span>
            <div>
              <strong>{user.nama}</strong>
              <small>
                {user.email} · {role}
              </small>
            </div>
          </div>
          <button className="danger" onClick={logout}>
            <LogOut />
            Keluar
          </button>
        </div>
      </dialog>
    </div>
  );
}
