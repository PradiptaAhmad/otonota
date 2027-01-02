<?php

namespace Tests\Feature;

use App\Models\AiAgentLog;
use App\Models\Store;
use App\Models\User;
use Database\Seeders\SuperadminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SuperadminPortalTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_user_is_redirected_to_superadmin_login(): void
    {
        $this->get('/superadmin')->assertRedirect('/superadmin/login');
    }

    public function test_regular_admin_or_staff_with_same_password_cannot_access_superadmin(): void
    {
        $store = Store::create(['name' => 'Toko Uji']);
        $owner = User::create([
            'store_id' => $store->id,
            'name' => 'admin_toko',
            'email' => 'admin@tokouji.test',
            'password' => Hash::make('Otonotaku2027'),
            'role' => 'OWNER',
        ]);

        // Even with the exact same password, OWNER cannot log into /superadmin/login
        $this->post('/superadmin/login', [
            'username' => 'admin_toko',
            'password' => 'Otonotaku2027',
        ])->assertSessionHasErrors('username');

        $this->get('/superadmin')->assertRedirect('/superadmin/login');

        // Even if authenticated as regular user in Laravel Auth or session without superadmin role, blocked
        $this->actingAs($owner)
            ->withSession(['superadmin_portal_authenticated' => true, 'superadmin_user_id' => $owner->id])
            ->get('/superadmin')
            ->assertRedirect('/superadmin/login');
    }

    public function test_superadmin_can_login_toggle_multi_client_features_and_export_ai_logs(): void
    {
        $this->seed(SuperadminSeeder::class);

        $store1 = Store::create(['name' => 'Client 1']);
        $store2 = Store::create(['name' => 'Client 2']);

        AiAgentLog::create([
            'store_id' => $store1->id,
            'session_id' => '22222222-2222-4222-8222-222222222222',
            'workflow_type' => 'RESTOCK_PLAN',
            'step_number' => 1,
            'tool_name' => 'fetch_supplier_quotes',
            'status' => 'SUCCESS',
            'duration_ms' => 95,
        ]);

        $this->post('/superadmin/login', [
            'username' => 'otonota',
            'password' => 'Otonotaku2027',
        ])->assertRedirect('/superadmin');

        $this->get('/superadmin')->assertOk()->assertSee('Client 1')->assertSee('Client 2');

        // Disable restock_agent & margin_protection only for Client 2
        $this->post("/superadmin/stores/{$store2->id}/features", [
            'features' => [
                'pos' => '1',
                'inventory_fefo' => '1',
            ],
        ])->assertSessionHas('success');

        $this->getJson("/api/stores/{$store1->id}/features")
            ->assertOk()
            ->assertJsonPath('features.restock_agent', true);

        $this->getJson("/api/stores/{$store2->id}/features")
            ->assertOk()
            ->assertJsonPath('features.pos', true)
            ->assertJsonPath('features.restock_agent', false)
            ->assertJsonPath('features.margin_protection', false);

        // Export AI logs
        $this->get('/superadmin/ai-logs/export?format=csv')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8');

        $this->get('/superadmin/ai-logs/export?format=json')
            ->assertOk()
            ->assertHeader('content-type', 'application/json');

        // Also verify isolated /api/superadmin/* endpoints for React SPA
        $this->postJson('/api/superadmin/login', [
            'username' => 'otonota',
            'password' => 'wrong',
        ])->assertStatus(401);

        $token = $this->postJson('/api/superadmin/login', [
            'username' => 'otonota',
            'password' => 'Otonotaku2027',
        ])->assertOk()->json('token');

        $this->getJson('/api/superadmin/dashboard', [
            'Authorization' => "Bearer {$token}",
        ])->assertOk()->assertJsonPath('stores.0.name', 'Client 1');

        // Invalid/regular token rejected on superadmin API
        $this->getJson('/api/superadmin/dashboard', [
            'Authorization' => 'Bearer invalid-employee-token',
        ])->assertStatus(401);

        // Verify Sanctum token prefix & isolation between store and superadmin tokens
        $this->assertStringContainsString('oto_', $token);

        $storeOwner = User::create([
            'store_id' => $store1->id,
            'name' => 'Owner Isolation',
            'email' => 'owner-iso@test.id',
            'password' => Hash::make('Otonotaku2027'),
            'role' => 'OWNER',
        ]);
        $storeToken = $this->postJson('/api/auth/login', [
            'email' => 'owner-iso@test.id',
            'password' => 'Otonotaku2027',
        ])->assertOk()->json('token');

        $this->assertStringContainsString('oto_', $storeToken);
        $this->getJson('/api/superadmin/dashboard', [
            'Authorization' => "Bearer {$storeToken}",
        ])->assertStatus(403);
    }

    public function test_full_superadmin_to_admin_client_to_role_and_employee_flow(): void
    {
        $this->seed(SuperadminSeeder::class);

        $saToken = $this->postJson('/api/superadmin/login', [
            'username' => 'otonota',
            'password' => 'Otonotaku2027',
        ])->assertOk()->json('token');

        // 1. Superadmin creates Client 2 + Admin Client 2 account
        $created = $this->postJson('/api/superadmin/stores', [
            'name' => 'Client Toko 2',
            'admin_name' => 'Admin Client 2',
            'admin_email' => 'admin2@client2.test',
            'admin_password' => 'password123',
        ], ['Authorization' => "Bearer {$saToken}"])
            ->assertCreated()
            ->json();

        $store2Id = $created['data']['id'];

        // Superadmin disables restock_agent for Client 2
        $this->postJson("/api/superadmin/stores/{$store2Id}/features", [
            'features' => ['pos' => true, 'goods_receipt' => true, 'inventory_fefo' => true, 'restock_agent' => false],
        ], ['Authorization' => "Bearer {$saToken}"])->assertOk();

        // 2. Admin Client 2 logs in via regular /api/auth/login
        $adminLogin = $this->postJson('/api/auth/login', [
            'email' => 'admin2@client2.test',
            'password' => 'password123',
        ])->assertOk()->json();

        $this->assertSame($store2Id, $adminLogin['user']['store_id']);
        $this->assertFalse($adminLogin['store_features']['restock_agent']);

        $adminToken = $adminLogin['token'];

        // 3. Admin Client 2 views roles (seeded kasir & gudang) and creates an employee
        $pegData = $this->getJson('/api/pegawai', ['Authorization' => "Bearer {$adminToken}"])
            ->assertOk()
            ->json();

        $gudangRole = collect($pegData['roles'])->firstWhere('slug', 'gudang');
        $this->assertNotNull($gudangRole);

        $this->postJson('/api/pegawai', [
            'nama' => 'Staf Gudang 2',
            'email' => 'gudang2@client2.test',
            'password' => 'rahasia123',
            'usersrole_id' => $gudangRole['id'],
        ], ['Authorization' => "Bearer {$adminToken}"])->assertCreated();

        // 4. Gudang employee logs in and receives job-matched permissions & redirect
        $staffLogin = $this->postJson('/api/auth/login', [
            'email' => 'gudang2@client2.test',
            'password' => 'rahasia123',
        ])->assertOk()->json();

        $this->assertSame('gudang', $staffLogin['role']);
        $this->assertSame('penerimaan', $staffLogin['redirect_page']);
        $this->assertSame($store2Id, $staffLogin['user']['store_id']);
    }

    public function test_admin_client_seeder_seeds_only_admin_and_store_feature_disable_isolates_per_store(): void
    {
        $this->seed(\Database\Seeders\AdminClientSeeder::class);

        // Only OWNER is seeded (no STAFF accounts)
        $this->assertSame(1, User::where('role', 'OWNER')->count());
        $this->assertSame(0, User::where('role', 'STAFF')->count());

        $admin1Login = $this->postJson('/api/auth/login', [
            'email' => 'pemilik@otonota.id',
            'password' => 'otonota123',
        ])->assertOk()->json();

        $store1Id = $admin1Login['user']['store_id'];
        $admin1Token = $admin1Login['token'];

        // Admin 1 adds a cashier in Store 1
        $peg1 = $this->getJson('/api/pegawai', ['Authorization' => "Bearer {$admin1Token}"])->assertOk()->json();
        $kasirRole1 = collect($peg1['roles'])->firstWhere('slug', 'kasir');

        $this->postJson('/api/pegawai', [
            'nama' => 'Kasir Toko 1',
            'email' => 'kasir1@toko1.test',
            'password' => 'password123',
            'usersrole_id' => $kasirRole1['id'],
        ], ['Authorization' => "Bearer {$admin1Token}"])->assertCreated();

        // Admin 1 disables 'pos' for Store 1
        $this->putJson('/api/store/features', [
            'disabled_features' => ['pos'],
        ], ['Authorization' => "Bearer {$admin1Token}"])
            ->assertOk()
            ->assertJsonPath('store_features.pos', false);

        // Pegawai Toko 1 sees 'pos' disabled
        $kasir1Login = $this->postJson('/api/auth/login', [
            'email' => 'kasir1@toko1.test',
            'password' => 'password123',
        ])->assertOk()->json();
        $this->assertFalse($kasir1Login['store_features']['pos']);

        // Store 2 is completely unaffected
        $store2 = Store::create(['name' => 'Toko Lain']);
        $this->getJson("/api/stores/{$store2->id}/features")
            ->assertOk()
            ->assertJsonPath('features.pos', true);
        $this->getJson("/api/stores/{$store1Id}/features")
            ->assertOk()
            ->assertJsonPath('features.pos', false);

        // Superadmin updates Store 1 Admin email & password
        $this->seed(SuperadminSeeder::class);
        $saToken = $this->postJson('/api/superadmin/login', [
            'username' => 'otonota',
            'password' => 'Otonotaku2027',
        ])->assertOk()->json('token');

        $admin1Id = $admin1Login['user']['id'];
        $this->putJson("/api/superadmin/stores/{$store1Id}/admin/{$admin1Id}", [
            'name' => 'Rizkyan Updated',
            'email' => 'owner1-new@otonota.id',
            'password' => 'newpass123',
        ], ['Authorization' => "Bearer {$saToken}"])
            ->assertOk()
            ->assertJsonPath('data.email', 'owner1-new@otonota.id');

        $this->postJson('/api/auth/login', [
            'email' => 'owner1-new@otonota.id',
            'password' => 'newpass123',
        ])->assertOk();
    }
}
