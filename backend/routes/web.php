<?php

use App\Http\Controllers\Superadmin\SuperadminAuthController;
use App\Http\Controllers\Superadmin\SuperadminDashboardController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::prefix('superadmin')->name('superadmin.')->group(function () {
    Route::get('/login', [SuperadminAuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [SuperadminAuthController::class, 'login'])->name('login.submit');
    Route::post('/logout', [SuperadminAuthController::class, 'logout'])->name('logout');

    Route::middleware('superadmin.auth')->group(function () {
        Route::get('/', [SuperadminDashboardController::class, 'index'])->name('dashboard');
        Route::post('/stores', [SuperadminDashboardController::class, 'createStore'])->name('stores.create');
        Route::post('/stores/{store}/features', [SuperadminDashboardController::class, 'updateStoreFeatures'])->name('stores.features');
        Route::post('/stores/{store}/ai-limit', [SuperadminDashboardController::class, 'updateAiLimit'])->name('stores.ai-limit');
        Route::get('/ai-logs/export', [SuperadminDashboardController::class, 'exportAiLogs'])->name('ai-logs.export');
    });
});
