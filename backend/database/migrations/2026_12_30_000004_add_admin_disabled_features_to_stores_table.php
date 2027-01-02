<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            if (! Schema::hasColumn('stores', 'admin_disabled_features')) {
                $table->json('admin_disabled_features')->nullable()->after('enabled_features');
            }
        });
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            if (Schema::hasColumn('stores', 'admin_disabled_features')) {
                $table->dropColumn('admin_disabled_features');
            }
        });
    }
};
