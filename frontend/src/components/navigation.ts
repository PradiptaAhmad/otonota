import {
  LayoutDashboard,
  ReceiptText,
  Boxes,
  ScanBarcode,
  ShoppingCart,
  Truck,
  PackageCheck,
  BadgePercent,
  ClipboardCheck,
  Users,
  Settings,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TabId } from '../access.ts';

export type PageId = TabId | 'transaksi' | 'persetujuan' | 'pengaturan' | 'pemasok';
type MenuItem = [PageId, string, LucideIcon, string, string];

const sections: [string, MenuItem[]][] = [
  [
    'TOKO',
    [
      [
        'dashboard',
        'Ringkasan',
        LayoutDashboard,
        'Ringkasan toko',
        'Pantau penjualan dan tentukan langkah berikutnya.',
      ],
      [
        'transaksi',
        'Transaksi',
        ReceiptText,
        'Transaksi',
        'Periksa riwayat penjualan dan rincian pembayaran.',
      ],
      [
        'kelola-produk',
        'Inventaris',
        Boxes,
        'Inventaris',
        'Pantau stok, harga, dan tanggal kedaluwarsa produk.',
      ],
      ['pos', 'Kasir POS', ScanBarcode, 'Kasir', 'Pilih barang atau pindai kode produk.'],
    ],
  ],
  [
    'PENGADAAN',
    [
      [
        'restock',
        'Restok',
        ShoppingCart,
        'Rencana restok',
        'Atur anggaran dan tinjau pembagian pesanan ke pemasok.',
      ],
      [
        'penerimaan',
        'Penerimaan',
        PackageCheck,
        'Penerimaan barang',
        'Cocokkan nota dan barang yang tiba dengan pesanan.',
      ],
      [
        'pemasok',
        'Pemasok',
        Truck,
        'Pemasok & kuotasi',
        'Bandingkan harga, minimum pesanan, dan ongkir pemasok.',
      ],
      [
        'margin',
        'Harga & margin',
        BadgePercent,
        'Harga & margin',
        'Tinjau usulan harga jual untuk menjaga margin toko.',
      ],
    ],
  ],
  [
    'KELOLA',
    [
      [
        'persetujuan',
        'Persetujuan',
        ClipboardCheck,
        'Pusat persetujuan',
        'Tinjau keputusan yang menunggu tindakan Anda.',
      ],
      [
        'pegawai',
        'Pegawai & Role',
        Users,
        'Pegawai & Role',
        'Atur akun dan halaman yang bisa dibuka oleh setiap pegawai.',
      ],
      [
        'pengaturan',
        'Pengaturan',
        Settings,
        'Pengaturan',
        'Kelola pemasok, notifikasi, dan sinkronisasi toko.',
      ],
    ],
  ],
];

export function menuFor(grants: string[], owner = false) {
  const permissions: Partial<Record<PageId, boolean>> = {
    pemasok: owner && grants.includes('margin'),
    transaksi: grants.includes('dashboard') && grants.includes('pos'),
    persetujuan:
      grants.includes('dashboard') &&
      grants.some((g) => ['restock', 'margin', 'penerimaan'].includes(g)),
    pengaturan: grants.includes('margin'),
  };
  return sections.flatMap(([section, items]) =>
    items
      .filter(([id]) => permissions[id] ?? grants.includes(id))
      .map(([id, label, Icon, title, sub]) => ({ id, label, Icon, title, sub, section })),
  );
}

export type MenuEntry = ReturnType<typeof menuFor>[number];
