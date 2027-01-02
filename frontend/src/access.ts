import type { Pengguna } from './api/types.ts';

export const PERMISSIONS = [
  { key: 'pos', label: 'Kasir POS' },
  { key: 'dashboard', label: 'Admin Pemilik' },
  { key: 'restock', label: 'Agen AI Restock' },
  { key: 'penerimaan', label: 'Gudang & Nota' },
  { key: 'kelola-produk', label: 'Kelola Produk' },
  { key: 'margin', label: 'Margin & Integrasi' },
  { key: 'pegawai', label: 'Pegawai & Role' },
] as const;

export type TabId = (typeof PERMISSIONS)[number]['key'];

const ROLE_ALLOWED_TABS: Record<Pengguna['peran'], TabId[]> = {
  pemilik: PERMISSIONS.map((tab) => tab.key),
  gudang: ['penerimaan', 'kelola-produk', 'pos'],
  kasir: ['pos'],
};

export function parseGrants(grants: string) {
  return grants.split(',').map((s) => s.trim()).filter(Boolean);
}

export function getRole(user: Pengguna | null) {
  return (user?.role?.nama || user?.peran || 'kasir').toLowerCase();
}

export function getGrantsArray(user: Pengguna | null) {
  const raw = user?.role?.grants;
  if (raw?.trim()) return parseGrants(raw);
  const role = getRole(user);
  if (role === 'pemilik' || role === 'gudang') return ROLE_ALLOWED_TABS[role];
  return ROLE_ALLOWED_TABS.kasir;
}

export function getAllowedTabs(user: Pengguna | null): string[] {
  return getRole(user) === 'pemilik' ? ROLE_ALLOWED_TABS.pemilik : getGrantsArray(user);
}

export function getHomeTabForRole(role: string): TabId {
  if (role === 'pemilik') return 'dashboard';
  if (role === 'gudang') return 'penerimaan';
  return 'pos';
}

export function getLandingTab(role: string, perms: string[]) {
  const home = getHomeTabForRole(role);
  return perms.includes(home) ? home : perms[0] || 'pos';
}
