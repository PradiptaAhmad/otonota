import './App.css';
import { OwnerPages } from './owner/OwnerPages';
import { demoData, demoUser } from './owner/demo';
import { toOwnerData } from './owner/gateway';
import { demoSummary, type OwnerData } from './owner/model';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, ShieldBan } from 'lucide-react';
import logo from './assets/logo.svg';
import Shell from './components/Shell';
import { menuFor } from './components/navigation';
import { getAllowedTabs, getLandingTab, getRole, type TabId } from './access';
import type {
  DashboardData,
  LoginResponse,
  PegawaiData,
  Pemasok,
  PenerimaanData,
  Pengguna,
  Produk,
  RekomendasiHarga,
  RestockData,
  Transaksi,
  WaResult,
} from './api/types';
import { Approvals, Transactions, type Pending } from './components/AdminDashboard';
import { apiFetch, errorMessage, getToken, setToken } from './api/client';
import AdminDashboard from './components/AdminDashboard';
import KelolaProdukView from './components/KelolaProdukView';
import MarginAndNotifView from './components/MarginAndNotifView';
import PegawaiRoleView from './components/PegawaiRoleView';
import PenerimaanView from './components/PenerimaanView';
import PosView from './components/PosView';
import RestockAgentView from './components/RestockAgentView';

export default function App() {
  const [demoTime, setDemoTime] = useState(0);
  const [demo, setDemo] = useState<OwnerData | null>(null);
  const resetDemo = () => {
    setDemoTime(Date.now());
    setDemo(demoData());
  };
  const [section, setSection] = useState('');
  const [sessionUser, setUser] = useState<Pengguna | null>(null);
  const user = demo ? demoUser : sessionUser;
  const [activeTab, setActiveTab] = useState(() => window.location.hash.replace('#', '') || 'pos');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [sales, setSales] = useState<Transaksi[] | null>(null);
  const [syncError, setSyncError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [restoring, setRestoring] = useState(() => Boolean(getToken()));
  const revision = useRef(0);

  const [products, setProducts] = useState<Produk[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [restockData, setRestockData] = useState<RestockData | null>(null);
  const [penerimaanData, setPenerimaanData] = useState<PenerimaanData | null>(null);
  const [marginList, setMarginList] = useState<RekomendasiHarga[]>([]);
  const [waStatus, setWaStatus] = useState<WaResult | null>(null);
  const [pegawaiData, setPegawaiData] = useState<PegawaiData | null>(null);
  const [suppliers, setSuppliers] = useState<Pemasok[]>([]);

  const loadAll = useCallback(async (perms: string[]) => {
    const has = (p: TabId) => perms.includes(p);
    const request = ++revision.current;
    setRefreshing(true);
    setSyncError('');

    async function load<T>(path: string, save: (data: T) => void) {
      const data = await apiFetch<T>(path);
      if (request === revision.current) save(data);
    }

    const results = await Promise.allSettled([
      (has('pos') || has('kelola-produk')) &&
        load<{ data: Produk[] }>('/produk', (res) => setProducts(res.data)),
      has('pos') &&
        has('dashboard') &&
        load<{ data: Transaksi[] }>('/pos/transaksi', (res) => setSales(res.data)),
      has('penerimaan') && load<PenerimaanData>('/penerimaan', setPenerimaanData),
      has('dashboard') && load<DashboardData>('/dashboard', setDashboard),
      has('restock') && load<RestockData>('/restock', setRestockData),
      has('margin') && load<{ data: RekomendasiHarga[] }>('/margin', (res) => setMarginList(res.data)),
      has('margin') && load<WaResult>('/notifikasi/wa-status', setWaStatus),
      has('margin') && load<{ data: Pemasok[] }>('/pemasok', (res) => setSuppliers(res.data)),
      has('pegawai') && load<PegawaiData>('/pegawai', setPegawaiData),
    ]);
    if (request === revision.current) {
      if (results.some((result) => result.status === 'rejected'))
        setSyncError('Sebagian data belum diperbarui. Periksa koneksi ke server.');
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    let live = true;
    apiFetch<{ user: Pengguna }>('/auth/me')
      .then(async (res) => {
        if (!live) return;
        const role = getRole(res.user);
        const perms = getAllowedTabs(res.user);
        const hashTab = window.location.hash.replace('#', '');
        const targetTab = hashTab || getLandingTab(role, perms);
        await loadAll(perms);
        if (live && getToken()) {
          setUser(res.user);
          setActiveTab(targetTab);
        }
      })
      .catch(() => {
        if (live) setToken('');
      })
      .finally(() => {
        if (live) setRestoring(false);
      });
    return () => {
      live = false;
    };
  }, [loadAll]);

  useEffect(() => {
    const onHashChange = () => {
      const hashTab = window.location.hash.replace('#', '');
      if (hashTab && hashTab !== activeTab) {
        setSection('');
        setActiveTab(hashTab);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [activeTab]);

  const navigateTab = (tabId: string, part = '') => {
    setSection(part);
    window.location.hash = tabId;
    setActiveTab(tabId);
  };

  const handleLogout = useCallback(() => {
    setToken('');
    setSection('');
    ++revision.current;
    setUser(null);
    setDashboard(null);
    setSales(null);
    setProducts([]);
    setRestockData(null);
    setPenerimaanData(null);
    setPegawaiData(null);
    setMarginList([]);
    setWaStatus(null);
    setSuppliers([]);
    setPassword('');
    setShowPassword(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const onUnauth = () => handleLogout();
    window.addEventListener('otonota:unauthorized', onUnauth);
    return () => window.removeEventListener('otonota:unauthorized', onUnauth);
  }, [handleLogout]);

  const isOwner = getRole(user) === 'pemilik';
  const allowedTabs = getAllowedTabs(user);
  const allowed = menuFor(allowedTabs, isOwner).filter(
    (t) => !demo || !['pos', 'pegawai'].includes(t.id),
  );
  const isTabAuthorized = allowed.some((t) => t.id === activeTab);

  const handleLogin = async (loginEmail: string, loginPass: string) => {
    setLoadingAuth(true);
    setAuthError('');
    try {
      const res = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      const role = getRole(res.user);
      const perms = getAllowedTabs(res.user);
      const home = getLandingTab(role, perms);
      setToken(res.token);
      await loadAll(perms);
      if (getToken()) {
        setUser(res.user);
        navigateTab(home);
      } else {
        setAuthError('Sesi tidak berlaku. Silakan masuk lagi.');
      }
    } catch (err) {
      setAuthError(
        /fetch|Request gagal \(5/i.test(errorMessage(err))
          ? 'Server toko belum terhubung. Pastikan Laravel berjalan, lalu coba lagi.'
          : errorMessage(err),
      );
    } finally {
      setLoadingAuth(false);
    }
  };

  if (restoring)
    return (
      <main className="gate">
        <p role="status">Memeriksa sesi toko…</p>
      </main>
    );
  if (!user)
    return (
      <main className="gate">
        <section className="card stack">
          <img src={logo} width="172" alt="OTONOTA" />
          <div>
            <h1>Masuk ke toko</h1>
            <p className="mt-2">Gunakan akun yang terdaftar di toko Anda.</p>
          </div>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin(email, password);
            }}
          >
            <label>
              Email
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Kata sandi
              <span className="relative">
                <input
                  required
                  autoComplete="current-password"
                  type={showPassword ? 'text' : 'password'}
                  className="pr-12"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="ghost absolute right-2 top-0"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
            {authError && (
              <div role="alert" className="error">
                {authError}
              </div>
            )}
            <button className="primary" disabled={loadingAuth}>
              {loadingAuth ? 'Memeriksa akun…' : 'Masuk'} <ArrowRight />
            </button>
          </form>
          <div className="demo-access">
            <small>Akses cepat demo</small>
            <div className="row">
              {['Pemilik', 'Kasir', 'Gudang'].map((role) => (
                <button
                  key={role}
                  disabled={loadingAuth}
                  onClick={() => handleLogin(role.toLowerCase() + '@otonota.id', 'otonota123')}
                >
                  {role}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="w-full mt-3"
              disabled={loadingAuth}
              onClick={() => {
                resetDemo();
                setAuthError('');
                setPassword('');
                navigateTab('dashboard');
              }}
            >
              Coba demo pemilik tanpa server
            </button>
          </div>
        </section>
      </main>
    );

  const refresh = () => loadAll(allowedTabs);
  const ownerData =
    demo ??
    toOwnerData({
      products,
      sales,
      dashboard,
      pegawaiData,
      suppliers,
      penerimaanData,
      restockData,
      marginList,
      waStatus,
    });
  const currentDashboard = demo ? demoSummary(demo, demoTime) : dashboard;
  const summary = currentDashboard?.ringkasan;
  const counts: Pending[] = [
    [
      'restock',
      'Pesanan pembelian',
      summary?.po_menunggu_approval ??
        restockData?.pesanan_pembelian?.filter((p) => p.status === 'PENDING_APPROVAL').length ??
        0,
    ],
    [
      'penerimaan',
      'Selisih penerimaan',
      summary?.selisih_nota_pending ??
        penerimaanData?.penerimaan?.filter((p) => p.status_rekonsiliasi === 'DISCREPANCY').length ??
        0,
    ],
    [
      'margin',
      'Perubahan harga',
      summary?.margin_alert_pending ??
        marginList.filter((m) => m.status === 'PENDING_APPROVAL').length ??
        0,
    ],
  ];
  const pending = counts.filter(([id, , n]) => allowedTabs.includes(id) && n > 0);
  const shared = {
    dashboard: currentDashboard,
    products: ownerData.products,
    sales: demo?.sales ?? sales,
    pending,
    allowedTabs,
    onNavigate: navigateTab,
  };
  const staffView = <PegawaiRoleView pegawaiData={pegawaiData} onRefresh={refresh} />;
  const integrations = (
    <MarginAndNotifView
      isOwner={isOwner}
      settings
      marginList={marginList}
      waStatus={waStatus}
      suppliers={suppliers}
      onRefresh={refresh}
    />
  );
  const original = (
    <>
      {activeTab === 'dashboard' && <AdminDashboard {...shared} />}
      {activeTab === 'transaksi' && <Transactions {...shared} />}
      {activeTab === 'persetujuan' && <Approvals {...shared} />}
      {activeTab === 'pos' && <PosView products={products} user={user} onCheckoutSuccess={refresh} />}
      {activeTab === 'restock' && (
        <RestockAgentView isOwner={isOwner} restockData={restockData} onRefresh={refresh} />
      )}
      {activeTab === 'penerimaan' && (
        <PenerimaanView
          data={penerimaanData}
          canResolve={isOwner && allowedTabs.includes('restock')}
          onRefresh={refresh}
        />
      )}
      {activeTab === 'kelola-produk' && (
        <KelolaProdukView isOwner={isOwner} products={products} onRefresh={refresh} />
      )}
      {activeTab === 'margin' && (
        <MarginAndNotifView
          isOwner={isOwner}
          settings={false}
          marginList={marginList}
          waStatus={waStatus}
          suppliers={suppliers}
          onRefresh={refresh}
        />
      )}
      {activeTab === 'pengaturan' && integrations}
      {activeTab === 'pegawai' && staffView}
    </>
  );
  return (
    <Shell
      user={user}
      tabs={allowed}
      current={activeTab}
      go={navigateTab}
      logout={
        demo
          ? () => {
              setDemo(null);
              setSection('');
              window.location.hash = '';
            }
          : handleLogout
      }
      storeName={ownerData.store?.name}
      demo={!!demo}
      badges={isOwner ? Object.fromEntries(pending.map(([id, , count]) => [id, count])) : undefined}
      count={pending.reduce((sum, [, , n]) => sum + Number(n), 0)}
      refresh={
        demo
          ? () => {
              resetDemo();
              navigateTab('dashboard');
            }
          : refresh
      }
      refreshing={refreshing}
    >
      {!demo && syncError && (
        <div className="row spread error" role="alert">
          {syncError}
          <button onClick={refresh} disabled={refreshing}>
            Coba lagi
          </button>
        </div>
      )}
      {!isTabAuthorized ? (
        <section className="card stack items-center">
          <ShieldBan />
          <h2>Akses ditolak</h2>
          <p>Akun ini tidak memiliki izin untuk membuka halaman tersebut.</p>
          {allowed.length > 0 && (
            <button className="primary" onClick={() => navigateTab(allowed[0].id)}>
              Kembali ke {allowed[0].label}
            </button>
          )}
        </section>
      ) : isOwner ? (
        <OwnerPages
          key={activeTab + ':' + section}
          page={activeTab}
          section={section}
          data={ownerData}
          updateDemo={demo ? setDemo : undefined}
          refresh={refresh}
          shared={shared}
          staffView={staffView}
          integrations={integrations}
        >
          {original}
        </OwnerPages>
      ) : (
        original
      )}
    </Shell>
  );
}
