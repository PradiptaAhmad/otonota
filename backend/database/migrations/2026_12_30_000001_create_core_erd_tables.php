<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. stores
        Schema::create('stores', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->text('address')->nullable();
            $table->decimal('default_min_margin_pct', 5, 2)->default(10.00);
            $table->decimal('default_restock_budget', 14, 2)->default(0);
            $table->timestamps();
        });

        // 2. users (extend default Laravel users table)
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'store_id')) {
                $table->foreignId('store_id')->nullable()->after('id')->constrained('stores')->nullOnDelete();
            }
            if (! Schema::hasColumn('users', 'role')) {
                $table->enum('role', ['OWNER', 'STAFF', 'SUPERADMIN'])->default('STAFF')->after('password');
            }
        });

        // 3. suppliers (created before purchase_orders & supplier_quotes to avoid circular FK)
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->cascadeOnDelete();
            $table->string('name', 150);
            $table->string('api_endpoint')->nullable();
            $table->boolean('is_api_enabled')->default(false);
            $table->decimal('default_shipping_cost', 12, 2)->default(0);
            $table->timestamps();
        });

        // 4. products
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->cascadeOnDelete();
            $table->string('barcode', 64);
            $table->string('name', 180);
            $table->string('unit', 32)->default('pcs');
            $table->decimal('selling_price', 14, 2);
            $table->decimal('current_hpp', 14, 2)->default(0);
            $table->decimal('min_margin_pct', 5, 2)->nullable()->default(10.00);
            $table->integer('reorder_point')->default(0);
            $table->timestamps();
        });

        // 5. supplier_quotes
        Schema::create('supplier_quotes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->decimal('unit_price', 14, 2);
            $table->integer('moq')->default(1);
            $table->decimal('shipping_cost', 12, 2)->default(0);
            $table->enum('source', ['API', 'LOCAL_CATALOG'])->default('LOCAL_CATALOG');
            $table->timestamp('fetched_at')->nullable();
            $table->timestamps();
        });

        // 6. purchase_orders
        Schema::create('purchase_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            $table->string('po_number', 64)->unique();
            $table->enum('status', ['PENDING_APPROVAL', 'APPROVED', 'PARTIAL', 'CLOSED', 'REJECTED'])->default('PENDING_APPROVAL');
            $table->decimal('budget_cap', 14, 2)->nullable();
            $table->decimal('total_amount', 14, 2)->default(0);
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->json('agent_metadata')->nullable();
            $table->timestamps();
        });

        // 7. purchase_order_items
        Schema::create('purchase_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('po_id')->constrained('purchase_orders')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->integer('qty_ordered');
            $table->decimal('unit_price', 14, 2);
            $table->decimal('subtotal', 14, 2);
            $table->timestamps();
        });

        // 8. goods_receipts
        Schema::create('goods_receipts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('po_id')->constrained('purchase_orders')->cascadeOnDelete();
            $table->foreignId('received_by')->constrained('users')->cascadeOnDelete();
            $table->string('receipt_image_url')->nullable();
            $table->enum('reconciliation_status', ['DRAFT', 'PENDING_REVIEW', 'CONFIRMED', 'DISCREPANCY'])->default('DRAFT');
            $table->timestamp('received_at')->useCurrent();
            $table->json('extraction_metadata')->nullable();
            $table->timestamps();
        });

        // 9. goods_receipt_items
        Schema::create('goods_receipt_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('receipt_id')->constrained('goods_receipts')->cascadeOnDelete();
            $table->foreignId('po_item_id')->nullable()->constrained('purchase_order_items')->nullOnDelete();
            $table->string('extracted_name')->nullable();
            $table->integer('qty_received');
            $table->decimal('unit_price_invoiced', 14, 2);
            $table->enum('discrepancy_type', ['MATCH', 'SHORTAGE', 'OVERAGE', 'PRICE_MISMATCH'])->default('MATCH');
            $table->timestamps();
        });

        // 10. shortage_resolutions
        Schema::create('shortage_resolutions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('receipt_item_id')->constrained('goods_receipt_items')->cascadeOnDelete();
            $table->enum('resolution_type', ['PARTIAL_CLOSE', 'BACKORDER', 'ALT_SUPPLIER'])->nullable();
            $table->integer('shortage_qty');
            $table->foreignId('follow_up_po_id')->nullable()->constrained('purchase_orders')->nullOnDelete();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable();
            $table->enum('status', ['OPEN', 'RESOLVED'])->default('OPEN');
            $table->timestamps();
        });

        // 11. product_batches (after purchase_orders & goods_receipts so both FKs resolve cleanly)
        Schema::create('product_batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('po_id')->nullable()->constrained('purchase_orders')->nullOnDelete();
            $table->foreignId('goods_receipt_id')->nullable()->constrained('goods_receipts')->nullOnDelete();
            $table->string('batch_code', 64);
            $table->integer('qty_initial');
            $table->integer('qty_remaining');
            $table->decimal('purchase_price', 14, 2);
            $table->date('expired_date')->nullable()->index();
            $table->enum('status', ['ACTIVE', 'DEPLETED', 'EXPIRED'])->default('ACTIVE');
            $table->timestamps();
        });

        // 12. sales
        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->cascadeOnDelete();
            $table->foreignId('cashier_id')->constrained('users')->cascadeOnDelete();
            $table->string('invoice_number', 64)->unique();
            $table->decimal('total_amount', 14, 2)->default(0);
            $table->timestamp('sold_at')->useCurrent();
            $table->timestamps();
        });

        // 13. sale_items
        Schema::create('sale_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_id')->constrained('sales')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('batch_id')->nullable()->constrained('product_batches')->nullOnDelete();
            $table->integer('qty');
            $table->decimal('unit_price', 14, 2);
            $table->decimal('hpp_snapshot', 14, 2);
            $table->timestamps();
        });

        // 14. margin_alerts
        Schema::create('margin_alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->decimal('old_hpp', 14, 2);
            $table->decimal('new_hpp', 14, 2);
            $table->decimal('current_selling_price', 14, 2);
            $table->decimal('current_margin_pct', 6, 2);
            $table->decimal('suggested_selling_price', 14, 2);
            $table->enum('status', ['OPEN', 'APPROVED', 'DISMISSED'])->default('OPEN');
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('margin_alerts');
        Schema::dropIfExists('sale_items');
        Schema::dropIfExists('sales');
        Schema::dropIfExists('product_batches');
        Schema::dropIfExists('shortage_resolutions');
        Schema::dropIfExists('goods_receipt_items');
        Schema::dropIfExists('goods_receipts');
        Schema::dropIfExists('purchase_order_items');
        Schema::dropIfExists('purchase_orders');
        Schema::dropIfExists('supplier_quotes');
        Schema::dropIfExists('products');
        Schema::dropIfExists('suppliers');

        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'store_id')) {
                $table->dropConstrainedForeignId('store_id');
            }
            if (Schema::hasColumn('users', 'role')) {
                $table->dropColumn('role');
            }
        });

        Schema::dropIfExists('stores');
    }
};
