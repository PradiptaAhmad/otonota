import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CalendarClock,
  Eye,
  EyeOff,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Package,
  QrCode,
  ShieldAlert,
  ShieldBan,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react';
import { apiFetch, errorMessage, getToken, setToken } from './api/client';
import type {
  DashboardData, LoginResponse, PegawaiData, Pemasok, PenerimaanData,
  Pengguna, Produk, RekomendasiHarga, RestockData, WaResult,
} from './api/types';
import {
  getAllowedTabs, getGrantsArray, getHomeTabForRole, getLandingTab, getRole, PERMISSIONS, type TabId,
} from './access';
import AdminDashboard from './components/AdminDashboard';
import KelolaProdukView from './components/KelolaProdukView';
import MarginAndNotifView from './components/MarginAndNotifView';
import PegawaiRoleView from './components/PegawaiRoleView';
import PenerimaanView from './components/PenerimaanView';
import PosView from './components/PosView';
import RestockAgentView from './components/RestockAgentView';

const TAB_ICONS = {
  pos: ShoppingCart,
  dashboard: LayoutDashboard,
  restock: Bot,
  penerimaan: Truck,
  'kelola-produk': Package,
  margin: ShieldAlert,
  pegawai: Users,
};

export default function App() {
  const [user, setUser] = useState<Pengguna | null>(null);
  const [activeTab, setActiveTab] = useState(() => window.location.hash.replace('#', '') || 'pos');
  const [email, setEmail] = useState('pemilik@otonota.id');
  const [password, setPassword] = useState('otonota123');
  const [authError, setAuthError] = useState('');
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const [products, setProducts] = useState<Produk[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [restockData, setRestockData] = useState<RestockData | null>(null);
  const [penerimaanData, setPenerimaanData] = useState<PenerimaanData | null>(null);
  const [marginList, setMarginList] = useState<RekomendasiHarga[]>([]);
  const [waStatus, setWaStatus] = useState<WaResult | null>(null);
  const [pegawaiData, setPegawaiData] = useState<PegawaiData | null>(null);
  const [suppliers, setSuppliers] = useState<Pemasok[]>([]);

  const loadAll = useCallback(async (role: string, perms: string[]) => {
    const hasPerm = (p: TabId) => role === 'pemilik' || perms.includes(p);

    try {
      if (hasPerm('pos') || hasPerm('kelola-produk')) {
        const prodRes = await apiFetch<{ data: Produk[] }>('/produk');
        setProducts(prodRes.data || []);
      }

      if (hasPerm('penerimaan')) {
        const penRes = await apiFetch<PenerimaanData>('/penerimaan');
        setPenerimaanData(penRes);
      }

      if (hasPerm('dashboard')) {
        const dashRes = await apiFetch<DashboardData>('/dashboard');
        setDashboard(dashRes);
      }

      if (hasPerm('restock')) {
        const restockRes = await apiFetch<RestockData>('/restock');
        setRestockData(restockRes);
      }

      if (hasPerm('margin')) {
        const [marRes, waRes, supRes] = await Promise.all([
          apiFetch<{ data: RekomendasiHarga[] }>('/margin'),
          apiFetch<WaResult>('/notifikasi/wa-status').catch(() => ({ ok: false })),
          apiFetch<{ data: Pemasok[] }>('/pemasok').catch(() => ({ data: [] })),
        ]);
        setMarginList(marRes.data || []);
        setWaStatus(waRes);
        setSuppliers(supRes.data || []);
      }

      if (hasPerm('pegawai')) {
        const pegRes = await apiFetch<PegawaiData>('/pegawai').catch(() => null);
        if (pegRes) setPegawaiData(pegRes);
      }
    } catch {
      // Ignore if token expired
    }
  }, []);

  const refresh = () => loadAll(getRole(user), getGrantsArray(user));

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    apiFetch<{ user: Pengguna }>('/auth/me')
      .then((res) => {
        const role = getRole(res.user);
        const perms = getGrantsArray(res.user);
        const hashTab = window.location.hash.replace('#', '');
        const targetTab = hashTab || getLandingTab(role, perms);
        setUser(res.user);
        setActiveTab(targetTab);
        loadAll(role, perms);
      })
      .catch(() => setToken(''));
  }, [loadAll]);

  useEffect(() => {
    const onHashChange = () => {
      const hashTab = window.location.hash.replace('#', '');
      if (hashTab) setActiveTab(hashTab);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTab = (tabId: string) => {
    window.location.hash = tabId;
    setActiveTab(tabId);
  };

  useEffect(() => {
    const onUnauth = () => setUser(null);
    window.addEventListener('otonota:unauthorized', onUnauth);
    return () => window.removeEventListener('otonota:unauthorized', onUnauth);
  }, []);

  const userRole = getRole(user);
  const allowedTabs = getAllowedTabs(user);
  const isTabAuthorized = allowedTabs.includes(activeTab);

  // Jika hanya memiliki 1 halaman (mis. Kasir hanya POS), sembunyikan navbar tab lain
  const visibleTabs =
    allowedTabs.length <= 1
      ? []
      : PERMISSIONS.filter((t) => allowedTabs.includes(t.key));

  const handleLogin = async (loginEmail: string, loginPass: string) => {
    setLoadingAuth(true);
    setAuthError('');
    try {
      const res = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      const role = (res.role || res.user.role?.nama || res.user.peran).toLowerCase();
      const perms = getGrantsArray(res.user);
      const home = getLandingTab(role, perms);
      setToken(res.token);
      setIsTransitioning(true);
      await loadAll(role, perms);
      setTimeout(() => {
        setUser(res.user);
        navigateTab(home);
        setIsTransitioning(false);
      }, 260);
    } catch (err) {
      setAuthError(errorMessage(err));
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
  };

  if (!user) {
    return (
      <div
        className={`min-h-screen bg-cream relative overflow-hidden flex items-center justify-center p-4 sm:p-6 transition-all duration-300 ${
          isTransitioning ? 'opacity-0 scale-98' : 'opacity-100 scale-100'
        }`}
      >
        {/* Ambient organic background shapes */}
        <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-sage/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-mint blur-3xl" />

        <div className="relative w-full max-w-5xl bg-ivory/90 backdrop-blur-md border border-border-soft rounded-[2rem] shadow-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 animate-enter">
          {/* Left Brand & Value Panel */}
          <div className="lg:col-span-6 bg-gradient-to-br from-mint via-cream/80 to-ivory p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-border-soft">
            <div className="space-y-5">
              <img
                src="/images/otonota-logo.jpg"
                alt="Otonota"
                className="h-12 w-auto object-contain rounded-xl shadow-xs"
              />
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight leading-tight">
                  Operasional Retail UMKM Lebih Cerdas &amp; Terkendali
                </h1>
                <p className="text-sm text-ink-muted leading-relaxed">
                  Kelola kasir FEFO, perencanaan Split-PO multi-supplier dengan Agen AI, serta audit foto nota dalam satu sistem terpadu.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 mt-8">
              {[
                {
                  icon: CalendarClock,
                  title: 'Inventaris FEFO & Moving Average HPP',
                  desc: 'Potong batch kedaluwarsa terdekat otomatis dan jaga margin toko.',
                },
                {
                  icon: Bot,
                  title: 'Agen AI Split-PO + Human-in-the-Loop',
                  desc: 'Rekomendasi belanja hemat anggaran dengan persetujuan penuh pemilik.',
                },
                {
                  icon: QrCode,
                  title: 'Scan Barcode & Direct QRIS Midtrans',
                  desc: 'Kasir cepat dengan scan batang produk, QRIS 0,7%, dan cetak nota.',
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div
                    key={idx}
                    className="flex items-start gap-3 p-3.5 rounded-2xl bg-ivory/80 border border-border-soft/80"
                  >
                    <div className="w-9 h-9 rounded-xl bg-mint flex items-center justify-center text-sage-dark shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-ink">{item.title}</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Login Form Panel */}
          <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center space-y-6 bg-ivory">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-mint text-ink mb-2">
                Masuk ke Sistem
              </span>
              <h2 className="text-2xl font-bold text-ink">Selamat Datang Kembali</h2>
              <p className="text-xs text-ink-muted mt-1">
                Masuk sesuai akun pegawai Anda untuk mengakses halaman tugas masing-masing.
              </p>
            </div>

            {authError && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
                {authError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLogin(email, password);
              }}
              className="space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                  Email Pegawai
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@otonota.id"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-cream/70 border border-border-soft focus:bg-ivory focus:outline-none focus:ring-2 focus:ring-sage transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full pl-10 pr-11 py-3 rounded-2xl bg-cream/70 border border-border-soft focus:bg-ivory focus:outline-none focus:ring-2 focus:ring-sage transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-3 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loadingAuth}
                className="w-full py-3.5 rounded-2xl bg-sage hover:bg-sage-dark text-ink font-bold text-sm flex items-center justify-center gap-2 shadow-xs hover:shadow-md transition-all cursor-pointer disabled:opacity-60"
              >
                <span>{loadingAuth ? 'Memverifikasi Akun...' : 'Masuk ke Otonota'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-4 border-t border-border-soft space-y-2.5">
              <p className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                Akses Cepat Demo (Password: otonota123)
              </p>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: 'Pemilik', email: 'pemilik@otonota.id' },
                  { label: 'Kasir', email: 'kasir@otonota.id' },
                  { label: 'Gudang', email: 'gudang@otonota.id' },
                ].map((d) => (
                  <button
                    key={d.email}
                    type="button"
                    disabled={loadingAuth}
                    onClick={() => handleLogin(d.email, 'otonota123')}
                    className="py-2.5 rounded-xl bg-mint/80 hover:bg-sage/50 border border-sage/20 text-ink font-semibold cursor-pointer transition"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream text-ink flex flex-col animate-enter">
      {/* Header */}
      <header className="bg-ivory border-b border-border-soft px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/otonota-logo.jpg"
              alt="Otonota"
              className="h-9 w-auto object-contain rounded-lg"
            />
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-mint font-semibold uppercase">
              {user.peran}
            </span>
          </div>

          {visibleTabs.length > 0 && (
            <nav className="flex flex-wrap gap-1.5">
              {visibleTabs.map((t) => {
                const Icon = TAB_ICONS[t.key];
                const active = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    onClick={() => navigateTab(t.key)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-sage text-ink shadow-xs'
                        : 'text-ink-muted hover:bg-mint/60 hover:text-ink'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-3 text-xs">
            <span className="hidden sm:inline font-medium text-ink-muted">{user.nama}</span>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-xl bg-cream border border-border-soft hover:bg-mint flex items-center gap-1 font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Main Content dengan Role Middleware Guard */}
      <main key={activeTab} className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 animate-enter">
        {!isTabAuthorized ? (
          <div className="max-w-lg mx-auto mt-10 bg-ivory border border-red-200 rounded-3xl p-7 text-center space-y-4 shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-700 flex items-center justify-center mx-auto">
              <ShieldBan className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-ink">Akses Ditolak</h2>
            <p className="text-sm font-semibold text-red-800">
              Akun anda tidak berhak membuka halaman ini silakan kembali ke halaman anda
            </p>
            <button
              onClick={() => navigateTab(getHomeTabForRole(userRole))}
              className="px-5 py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-ink font-bold text-xs cursor-pointer"
            >
              Kembali ke Halaman Anda
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'pos' && <PosView products={products} user={user} onCheckoutSuccess={refresh} />}
            {activeTab === 'dashboard' && (
              <AdminDashboard dashboard={dashboard} onNavigate={navigateTab} />
            )}
            {activeTab === 'restock' && (
              <RestockAgentView restockData={restockData} onRefresh={refresh} />
            )}
            {activeTab === 'penerimaan' && (
              <PenerimaanView data={penerimaanData} onRefresh={refresh} />
            )}
            {activeTab === 'kelola-produk' && (
              <KelolaProdukView products={products} onRefresh={refresh} />
            )}
            {activeTab === 'margin' && (
              <MarginAndNotifView
                marginList={marginList}
                waStatus={waStatus}
                suppliers={suppliers}
                onRefresh={refresh}
              />
            )}
            {activeTab === 'pegawai' && (
              <PegawaiRoleView pegawaiData={pegawaiData} onRefresh={refresh} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
