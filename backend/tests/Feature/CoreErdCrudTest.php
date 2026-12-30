<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CoreErdCrudTest extends TestCase
{
    use RefreshDatabase;

    public function test_stores_full_crud_and_standard_get_filters(): void
    {
        // POST
        $s1 = $this->postJson('/api/stores', [
            'name' => 'Toko Alpha',
            'address' => 'Jl. Merdeka 1',
            'default_min_margin_pct' => 12.50,
            'default_restock_budget' => 5000000,
        ])->assertCreated()->json('data');

        $s2 = $this->postJson('/api/stores', [
            'name' => 'Toko Beta',
            'address' => 'Jl. Sudirman 2',
            'default_min_margin_pct' => 15.00,
            'default_restock_budget' => 2500000,
        ])->assertCreated()->json('data');

        // GET with order_by descending + select_all
        $desc = $this->getJson('/api/stores?order_by=name&order_dir=desc&select_all=true')
            ->assertOk()
            ->assertJsonPath('meta.select_all', true)
            ->assertJsonPath('meta.total', 2)
            ->json('data');

        $this->assertSame('Toko Beta', $desc[0]['name']);
        $this->assertSame('Toko Alpha', $desc[1]['name']);

        // GET with order_by ascending
        $asc = $this->getJson('/api/stores?order_by=default_restock_budget&order_dir=asc&select_all=true')
            ->assertOk()
            ->json('data');

        $this->assertSame('Toko Beta', $asc[0]['name']);

        // GET single
        $this->getJson("/api/stores/{$s1['id']}")
            ->assertOk()
            ->assertJsonPath('data.name', 'Toko Alpha');

        // PUT update
        $this->putJson("/api/stores/{$s1['id']}", [
            'name' => 'Toko Alpha Updated',
        ])->assertOk()->assertJsonPath('data.name', 'Toko Alpha Updated');

        // DELETE
        $this->deleteJson("/api/stores/{$s2['id']}")->assertOk();
        $this->getJson("/api/stores/{$s2['id']}")->assertNotFound();
    }

    public function test_enum_filtering_and_all_14_resources_endpoints(): void
    {
        $store = $this->postJson('/api/stores', ['name' => 'Main Store'])->assertCreated()->json('data');

        $owner = $this->postJson('/api/users', [
            'store_id' => $store['id'],
            'name' => 'Owner User',
            'email' => 'owner@otonota.test',
            'password' => 'secret123',
            'role' => 'OWNER',
        ])->assertCreated()->json('data');

        $staff = $this->postJson('/api/users', [
            'store_id' => $store['id'],
            'name' => 'Staff User',
            'email' => 'staff@otonota.test',
            'password' => 'secret123',
            'role' => 'STAFF',
        ])->assertCreated()->json('data');

        // Enum filter on users.role
        $owners = $this->getJson('/api/users?role=OWNER&select_all=true')->assertOk()->json('data');
        $this->assertCount(1, $owners);
        $this->assertSame($owner['id'], $owners[0]['id']);

        // Invalid enum returns 422
        $this->getJson('/api/users?role=INVALID_ROLE')->assertStatus(422);

        // Supplier + Product + Quote
        $supplier = $this->postJson('/api/suppliers', [
            'store_id' => $store['id'],
            'name' => 'PT Sumber Makmur',
            'is_api_enabled' => true,
            'default_shipping_cost' => 15000,
        ])->assertCreated()->json('data');

        $product = $this->postJson('/api/products', [
            'store_id' => $store['id'],
            'barcode' => '899100001',
            'name' => 'Minyak Goreng 1L',
            'unit' => 'btl',
            'selling_price' => 18000,
            'current_hpp' => 14000,
        ])->assertCreated()->json('data');

        $this->postJson('/api/supplier-quotes', [
            'supplier_id' => $supplier['id'],
            'product_id' => $product['id'],
            'unit_price' => 13800,
            'moq' => 10,
            'source' => 'API',
        ])->assertCreated();

        $this->getJson('/api/supplier-quotes?source=API&select_all=true')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        // Purchase Order + Items + Enum filter
        $poPending = $this->postJson('/api/purchase-orders', [
            'store_id' => $store['id'],
            'supplier_id' => $supplier['id'],
            'po_number' => 'PO-001',
            'status' => 'PENDING_APPROVAL',
            'total_amount' => 138000,
        ])->assertCreated()->json('data');

        $this->postJson('/api/purchase-orders', [
            'store_id' => $store['id'],
            'supplier_id' => $supplier['id'],
            'po_number' => 'PO-002',
            'status' => 'APPROVED',
            'approved_by' => $owner['id'],
            'total_amount' => 276000,
        ])->assertCreated();

        $this->getJson('/api/purchase-orders?status=APPROVED&select_all=true')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.po_number', 'PO-002');

        $poItem = $this->postJson('/api/purchase-order-items', [
            'po_id' => $poPending['id'],
            'product_id' => $product['id'],
            'qty_ordered' => 10,
            'unit_price' => 13800,
            'subtotal' => 138000,
        ])->assertCreated()->json('data');

        // Goods Receipt + Items + Shortage Resolution
        $receipt = $this->postJson('/api/goods-receipts', [
            'po_id' => $poPending['id'],
            'received_by' => $staff['id'],
            'reconciliation_status' => 'DISCREPANCY',
        ])->assertCreated()->json('data');

        $receiptItem = $this->postJson('/api/goods-receipt-items', [
            'receipt_id' => $receipt['id'],
            'po_item_id' => $poItem['id'],
            'extracted_name' => 'Minyak Goreng 1L',
            'qty_received' => 8,
            'unit_price_invoiced' => 13800,
            'discrepancy_type' => 'SHORTAGE',
        ])->assertCreated()->json('data');

        $this->postJson('/api/shortage-resolutions', [
            'receipt_item_id' => $receiptItem['id'],
            'resolution_type' => 'BACKORDER',
            'shortage_qty' => 2,
            'resolved_by' => $owner['id'],
            'status' => 'OPEN',
        ])->assertCreated();

        $this->getJson('/api/shortage-resolutions?resolution_type=BACKORDER&status=OPEN&select_all=true')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        // Product Batch + Sale + Sale Item + Margin Alert
        $batch = $this->postJson('/api/product-batches', [
            'product_id' => $product['id'],
            'po_id' => $poPending['id'],
            'goods_receipt_id' => $receipt['id'],
            'batch_code' => 'BATCH-001',
            'qty_initial' => 8,
            'qty_remaining' => 8,
            'purchase_price' => 13800,
            'status' => 'ACTIVE',
        ])->assertCreated()->json('data');

        $sale = $this->postJson('/api/sales', [
            'store_id' => $store['id'],
            'cashier_id' => $staff['id'],
            'invoice_number' => 'INV-001',
            'total_amount' => 36000,
        ])->assertCreated()->json('data');

        $this->postJson('/api/sale-items', [
            'sale_id' => $sale['id'],
            'product_id' => $product['id'],
            'batch_id' => $batch['id'],
            'qty' => 2,
            'unit_price' => 18000,
            'hpp_snapshot' => 13800,
        ])->assertCreated();

        $this->postJson('/api/margin-alerts', [
            'product_id' => $product['id'],
            'old_hpp' => 14000,
            'new_hpp' => 16500,
            'current_selling_price' => 18000,
            'current_margin_pct' => 8.33,
            'suggested_selling_price' => 19000,
            'status' => 'OPEN',
        ])->assertCreated();

        $this->getJson('/api/margin-alerts?status=OPEN&select_all=true')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        // Roles CRUD
        $this->postJson('/api/roles', [
            'store_id' => $store['id'],
            'name' => 'Kasir',
            'slug' => 'kasir',
            'permissions' => ['pos' => ['read', 'write']],
            'is_system' => false,
        ])->assertCreated();

        $this->getJson('/api/roles?slug=kasir&select_all=true')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        // AI Agent Logs CRUD
        $this->postJson('/api/ai-agent-logs', [
            'store_id' => $store['id'],
            'triggered_by' => $owner['id'],
            'session_id' => '11111111-1111-4111-8111-111111111111',
            'workflow_type' => 'RESTOCK_PLAN',
            'step_number' => 1,
            'tool_name' => 'optimize_split_po',
            'input_payload' => ['budget' => 5000000],
            'output_payload' => ['po_count' => 2],
            'status' => 'SUCCESS',
            'duration_ms' => 120,
        ])->assertCreated();

        $this->getJson('/api/ai-agent-logs?workflow_type=RESTOCK_PLAN&status=SUCCESS&select_all=true')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        // Store feature flags endpoint
        $this->getJson("/api/stores/{$store['id']}/features")
            ->assertOk()
            ->assertJsonPath('features.pos', true);
    }
}
