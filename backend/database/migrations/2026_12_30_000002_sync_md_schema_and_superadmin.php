<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. stores: add ai_limit_remaining & enabled_features (multi-client feature flags)
        Schema::table('stores', function (Blueprint $table) {
            if (! Schema::hasColumn('stores', 'ai_limit_remaining')) {
                $table->bigInteger('ai_limit_remaining')->default(1000000)->after('default_restock_budget');
            }
            if (! Schema::hasColumn('stores', 'enabled_features')) {
                $table->json('enabled_features')->nullable()->after('ai_limit_remaining');
            }
        });

        // 2. roles
        if (! Schema::hasTable('roles')) {
            Schema::create('roles', function (Blueprint $table) {
                $table->id();
                $table->foreignId('store_id')->nullable()->constrained('stores')->cascadeOnDelete();
                $table->string('name', 60);
                $table->string('slug', 60);
                $table->string('description', 255)->nullable();
                $table->json('permissions');
                $table->boolean('is_system')->default(false);
                $table->timestamps();

                $table->unique(['store_id', 'slug']);
            });
        }

        // 3. users: allow SUPERADMIN role in addition to OWNER and STAFF
        $this->replaceEnumConstraint('users', 'role', ['OWNER', 'STAFF', 'SUPERADMIN'], 'STAFF');

        // 4. products: add is_active, deleted_at, make min_margin_pct nullable, unique(store_id, barcode)
        Schema::table('products', function (Blueprint $table) {
            if (! Schema::hasColumn('products', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('reorder_point');
            }
            if (! Schema::hasColumn('products', 'deleted_at')) {
                $table->softDeletes();
            }
        });

        // Drop global unique on products.barcode if present and add composite unique(store_id, barcode)
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE products DROP CONSTRAINT IF EXISTS products_barcode_unique');
        }
        Schema::table('products', function (Blueprint $table) {
            $table->unique(['store_id', 'barcode'], 'products_store_barcode_unique');
        });

        // 5. suppliers: add is_active
        Schema::table('suppliers', function (Blueprint $table) {
            if (! Schema::hasColumn('suppliers', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('default_shipping_cost');
            }
        });

        // 6. supplier_quotes: index (product_id, supplier_id, fetched_at)
        Schema::table('supplier_quotes', function (Blueprint $table) {
            $table->index(['product_id', 'supplier_id', 'fetched_at'], 'sq_prod_supp_fetched_idx');
        });

        // 7. purchase_orders: add shipping_cost & index(store_id, status)
        Schema::table('purchase_orders', function (Blueprint $table) {
            if (! Schema::hasColumn('purchase_orders', 'shipping_cost')) {
                $table->decimal('shipping_cost', 14, 2)->default(0)->after('budget_cap');
            }
            $table->index(['store_id', 'status'], 'po_store_status_idx');
        });

        // 8. purchase_order_items: unique(po_id, product_id)
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->unique(['po_id', 'product_id'], 'poi_po_product_unique');
        });

        // 9. goods_receipts: update reconciliation_status enum & index(po_id, reconciliation_status)
        $this->replaceEnumConstraint('goods_receipts', 'reconciliation_status', ['DRAFT', 'PENDING_REVIEW', 'CONFIRMED', 'DISCREPANCY'], 'DRAFT');
        Schema::table('goods_receipts', function (Blueprint $table) {
            $table->index(['po_id', 'reconciliation_status'], 'gr_po_status_idx');
        });

        // 10. shortage_resolutions: update status enum & index(status, receipt_item_id)
        $this->replaceEnumConstraint('shortage_resolutions', 'status', ['OPEN', 'RESOLVED'], 'OPEN');
        Schema::table('shortage_resolutions', function (Blueprint $table) {
            $table->index(['status', 'receipt_item_id'], 'sr_status_item_idx');
        });

        // 11. product_batches: update status enum & composite index(product_id, status, expired_date)
        $this->replaceEnumConstraint('product_batches', 'status', ['ACTIVE', 'DEPLETED', 'EXPIRED'], 'ACTIVE');
        Schema::table('product_batches', function (Blueprint $table) {
            $table->index(['product_id', 'status', 'expired_date'], 'pb_prod_status_ed_idx');
        });

        // 12. sales: index(store_id, sold_at)
        Schema::table('sales', function (Blueprint $table) {
            $table->index(['store_id', 'sold_at'], 'sales_store_sold_at_idx');
        });

        // 13. sale_items: index(product_id, created_at)
        Schema::table('sale_items', function (Blueprint $table) {
            $table->index(['product_id', 'created_at'], 'si_prod_created_idx');
        });

        // 14. margin_alerts: index(product_id, status)
        Schema::table('margin_alerts', function (Blueprint $table) {
            $table->index(['product_id', 'status'], 'ma_prod_status_idx');
        });

        // 15. ai_agent_logs
        if (! Schema::hasTable('ai_agent_logs')) {
            Schema::create('ai_agent_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('store_id')->constrained('stores')->cascadeOnDelete();
                $table->foreignId('triggered_by')->nullable()->constrained('users')->nullOnDelete();
                $table->uuid('session_id');
                $table->enum('workflow_type', ['RESTOCK_PLAN', 'RECEIPT_RECONCILE', 'ALT_SUPPLIER']);
                $table->unsignedSmallInteger('step_number');
                $table->string('tool_name', 64)->nullable();
                $table->json('input_payload')->nullable();
                $table->json('output_payload')->nullable();
                $table->text('reasoning_text')->nullable();
                $table->enum('status', ['SUCCESS', 'ERROR', 'TIMEOUT']);
                $table->unsignedInteger('duration_ms')->nullable();
                $table->timestamp('created_at')->useCurrent();

                $table->index(['session_id', 'step_number'], 'aal_session_step_idx');
                $table->index(['store_id', 'workflow_type', 'created_at'], 'aal_store_wf_created_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_agent_logs');
        Schema::dropIfExists('roles');

        Schema::table('stores', function (Blueprint $table) {
            foreach (['ai_limit_remaining', 'enabled_features'] as $col) {
                if (Schema::hasColumn('stores', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }

    private function replaceEnumConstraint(string $table, string $column, array $values, string $default): void
    {
        if (DB::getDriverName() === 'pgsql') {
            $constraint = "{$table}_{$column}_check";
            $allowedList = implode(', ', array_map(fn (string $v) => "'{$v}'", $values));
            DB::statement("ALTER TABLE {$table} DROP CONSTRAINT IF EXISTS {$constraint}");
            DB::statement("ALTER TABLE {$table} ALTER COLUMN {$column} SET DEFAULT '{$default}'");
            DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$constraint} CHECK ({$column} IN ({$allowedList}))");
        }
    }
};
