import { createContext, useContext } from 'react';
import type { PageId } from '../components/navigation';
import type { Command, OwnerData } from './model';
import { formatRp } from '../api/client';

interface Context {
  data: OwnerData;
  demo: boolean;
  busy: boolean;
  run: (command: Command) => Promise<boolean>;
  go: (page: PageId, section?: string) => void;
  section: string;
}
export const OwnerContext = createContext<Context | null>(null);
export function useOwner() {
  const ctx = useContext(OwnerContext);
  if (!ctx) throw new Error('Sesi pemilik diperlukan.');
  return ctx;
}
export function money(value?: number | null) {
  return value == null ? '—' : formatRp(value);
}
export function stamp(value?: string | null) {
  return value
    ? new Date(value).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Jakarta',
      }) + ' WIB'
    : '—';
}

export function fillTemplate(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (token, key: string) => values[key] ?? token);
}
