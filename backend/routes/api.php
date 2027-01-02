<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Crud\AiAgentLogController;
use App\Http\Controllers\Api\Crud\GoodsReceiptController;
use App\Http\Controllers\Api\Crud\GoodsReceiptItemController;
use App\Http\Controllers\Api\Crud\MarginAlertController;
use App\Http\Controllers\Api\Crud\ProductBatchController;
use App\Http\Controllers\Api\Crud\ProductController as CrudProductController;
use App\Http\Controllers\Api\Crud\PurchaseOrderController;
use App\Http\Controllers\Api\Crud\PurchaseOrderItemController;
use App\Http\Controllers\Api\Crud\RoleController;
use App\Http\Controllers\Api\Crud\SaleController;
use App\Http\Controllers\Api\Crud\SaleItemController;
use App\Http\Controllers\Api\Crud\ShortageResolutionController;
use App\Http\Controllers\Api\Crud\StoreController;
use App\Http\Controllers\Api\Crud\SupplierController;
use App\Http\Controllers\Api\Crud\SupplierQuoteController;
use App\Http\Controllers\Api\Crud\UserController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\MarginController;
use App\Http\Controllers\Api\MonthlyReportController;
use App\Http\Controllers\Api\NotifikasiController;
use App\Http\Controllers\Api\PegawaiController;
use App\Http\Controllers\Api\PenerimaanController;
use App\Http\Controllers\Api\PosController;
use App\Http\Controllers\Api\ProdukController;
use App\Http\Controllers\Api\RestockController;
use App\Http\Controllers\Api\SuperadminApiController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json([
    'app' => 'Otonota API',
    'status' => 'ok',
    'runtime' => 'Laravel + FrankenPHP',
    'time' => now()->toIso8601String(),
]));

// Auth (Web & Mobile Flutter)
Route::post('/auth/login', [AuthController::class, 'login']);
Route::get('/auth/demo-users', [AuthController::class, 'demoUsers']);
Route::get('/sheets/oauth/callback', [NotifikasiController::class, 'sheetsOAuthCallback']);

Route::middleware('api.token')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    // Daftar produk dapat dibaca oleh role yang punya akses pos atau kelola-produk
    Route::middleware('role:perm:pos,perm:kelola-produk')->group(function () {
        Route::get('/produk', [ProdukController::class, 'index']);
    });

    // Kasir POS
    Route::middleware('role:perm:pos')->group(function () {
        Route::get('/pos/transaksi', [PosController::class, 'index']);
        Route::post('/pos/checkout', [PosController::class, 'checkout']);
        Route::get('/pos/qris-status/{kodeTransaksi}', [PosController::class, 'qrisStatus']);
    });

    // Gudang & Audit Foto Nota
    Route::middleware('role:perm:penerimaan')->group(function () {
        Route::get('/penerimaan', [PenerimaanController::class, 'index']);
        Route::post('/penerimaan/po/{po}/reconcile', [PenerimaanController::class, 'reconcile']);
        Route::post('/goods-receipts/upload-receipt', [PenerimaanController::class, 'uploadReceipt']);
        Route::get('/receipts/presigned-url', [PenerimaanController::class, 'receiptPresignedUrl']);
        Route::get('/laporan/bulanan', [MonthlyReportController::class, 'summary']);
        Route::get('/laporan/bulanan/export', [MonthlyReportController::class, 'exportExcel']);
    });

    // Kelola Produk (QR/Barcode & Gambar + Analisis AI Groq + Request Restock)
    Route::middleware('role:perm:kelola-produk')->group(function () {
        Route::post('/produk', [ProdukController::class, 'store']);
        Route::post('/produk/{produk}/manage', [ProdukController::class, 'manage']);
        Route::get('/produk/ai-weekly-analysis', [ProdukController::class, 'aiWeeklyAnalysis']);
        Route::post('/produk/{produk}/request-restock', [ProdukController::class, 'requestRestock']);
    });

    // Dashboard Pemilik
    Route::middleware('role:perm:dashboard')->group(function () {
        Route::get('/dashboard', [DashboardController::class, 'index']);
    });

    // Restock & Split-PO
    Route::middleware('role:perm:restock')->group(function () {
        Route::get('/restock', [RestockController::class, 'index']);
        Route::post('/restock/agent-run', [RestockController::class, 'runAgent']);
        Route::post('/po/{po}/approve', [RestockController::class, 'approvePo']);
        Route::post('/po/{po}/revise', [RestockController::class, 'revisePo']);
        Route::post('/penerimaan/{penerimaan}/resolve', [PenerimaanController::class, 'resolveDiscrepancy']);
    });

    // Margin, Pemasok & Notifikasi
    Route::middleware('role:perm:margin')->group(function () {
        Route::get('/pemasok', [ProdukController::class, 'suppliers']);
        Route::put('/pemasok/{pemasok}', [ProdukController::class, 'updateSupplier']);
        Route::get('/margin', [MarginController::class, 'index']);
        Route::post('/margin/{rekomendasi}/approve', [MarginController::class, 'approve']);
        Route::post('/margin/{rekomendasi}/reject', [MarginController::class, 'reject']);
        Route::get('/notifikasi/wa-status', [NotifikasiController::class, 'waStatus']);
        Route::post('/notifikasi/test-wa', [NotifikasiController::class, 'testWa']);
        Route::post('/notifikasi/test-email', [NotifikasiController::class, 'testEmail']);

        // Google Sheets Export & Auto-Sync
        Route::get('/sheets/status', [NotifikasiController::class, 'sheetsStatus']);
        Route::get('/sheets/oauth/url', [NotifikasiController::class, 'sheetsOAuthUrl']);
        Route::post('/sheets/create', [NotifikasiController::class, 'createSpreadsheet']);
        Route::post('/sheets/config', [NotifikasiController::class, 'saveSheetsConfig']);
        Route::post('/sheets/sync', [NotifikasiController::class, 'syncSheets']);
    });

    // Manajemen Pegawai & CRUD Role Permissions
    Route::middleware('role:perm:pegawai')->group(function () {
        Route::get('/pegawai', [PegawaiController::class, 'index']);
        Route::post('/pegawai', [PegawaiController::class, 'store']);
        Route::patch('/pegawai/{pengguna}/toggle', [PegawaiController::class, 'toggleActive']);
        Route::post('/usersrole', [PegawaiController::class, 'storeRole']);
        Route::put('/usersrole/{role}', [PegawaiController::class, 'updateRole']);
        Route::delete('/usersrole/{role}', [PegawaiController::class, 'deleteRole']);
        Route::put('/store/features', [PegawaiController::class, 'updateStoreFeatures']);
    });
});

// Standard RESTful CRUD Resources (16 Core ERD Tables)
Route::get('/stores/{store}/features', [StoreController::class, 'features']);
Route::apiResources([
    'stores' => StoreController::class,
    'roles' => RoleController::class,
    'users' => UserController::class,
    'suppliers' => SupplierController::class,
    'products' => CrudProductController::class,
    'supplier-quotes' => SupplierQuoteController::class,
    'purchase-orders' => PurchaseOrderController::class,
    'purchase-order-items' => PurchaseOrderItemController::class,
    'goods-receipts' => GoodsReceiptController::class,
    'goods-receipt-items' => GoodsReceiptItemController::class,
    'shortage-resolutions' => ShortageResolutionController::class,
    'product-batches' => ProductBatchController::class,
    'sales' => SaleController::class,
    'sale-items' => SaleItemController::class,
    'margin-alerts' => MarginAlertController::class,
    'ai-agent-logs' => AiAgentLogController::class,
]);

// Isolated Superadmin API (React /superadmin portal)
Route::prefix('superadmin')->group(function () {
    Route::post('/login', [SuperadminApiController::class, 'login']);
    Route::middleware('superadmin.api')->group(function () {
        Route::post('/logout', [SuperadminApiController::class, 'logout']);
        Route::get('/dashboard', [SuperadminApiController::class, 'dashboard']);
        Route::post('/stores', [SuperadminApiController::class, 'createStore']);
        Route::post('/stores/{store}/admin', [SuperadminApiController::class, 'assignStoreAdmin']);
        Route::put('/stores/{store}/admin/{user}', [SuperadminApiController::class, 'updateStoreAdmin']);
        Route::post('/stores/{store}/features', [SuperadminApiController::class, 'updateStoreFeatures']);
        Route::post('/stores/{store}/ai-limit', [SuperadminApiController::class, 'updateAiLimit']);
    });
});
