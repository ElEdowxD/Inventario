<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\TransferDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class InventoryAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_active_user_can_start_and_end_a_session_but_an_inactive_user_cannot_start_one(): void
    {
        $active = User::factory()->create();
        $inactive = User::factory()->create(['is_active' => false]);

        $this->postJson('/api/auth/login', ['email' => $inactive->email, 'password' => 'password'])
            ->assertUnprocessable();
        $this->assertGuest();

        $this->postJson('/api/auth/login', ['email' => strtoupper($active->email), 'password' => 'password'])
            ->assertOk()->assertJsonPath('id', $active->id)->assertJsonMissingPath('password');
        $this->getJson('/api/auth/session')->assertOk()->assertJsonPath('id', $active->id);
        $this->postJson('/api/auth/logout')->assertNoContent();
        $this->getJson('/api/auth/session')->assertUnauthorized();
    }

    public function test_list_only_shows_in_transit_transfers_for_assigned_origins_or_destinations(): void
    {
        $this->seed(TransferDemoSeeder::class);
        $bruno = User::where('email', 'bruno@prueba.test')->firstOrFail();
        $diego = User::where('email', 'diego@prueba.test')->firstOrFail();
        $origin = DB::table('branches')->where('name', 'Macul')->value('id');
        $destination = DB::table('branches')->where('name', 'Providencia')->value('id');
        $product = DB::table('products')->where('sku', 'MOU-185')->value('id');
        $viewer = User::factory()->create(['can_transfer_stock' => false]);
        DB::table('branch_user')->insert(['user_id' => $viewer->id, 'branch_id' => $destination]);
        $payload = ['product_id' => $product, 'to_branch_id' => $destination, 'quantity' => 1];

        $this->getJson('/api/transfers')->assertUnauthorized();
        $this->actingAs($bruno)->postJson("/api/branches/{$origin}/transfers", $payload)->assertCreated();
        $this->postJson("/api/branches/{$origin}/transfers", $payload)->assertCreated()
            ->assertJsonPath('status', 'in_transit');
        DB::table('transfers')->where('id', DB::table('transfers')->min('id'))->update(['status' => 'archived']);

        $this->actingAs($bruno)->getJson('/api/transfers')->assertOk()->assertJsonPath('total', 1);
        $this->actingAs($viewer)->getJson('/api/transfers')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.destination', 'Providencia');
        $this->actingAs($diego)->getJson('/api/transfers')->assertOk()->assertJsonPath('total', 0);
    }

    public function test_only_administrators_manage_branches_permissions_and_account_status(): void
    {
        $this->seed(TransferDemoSeeder::class);
        $admin = User::factory()->create(['is_admin' => true]);
        $operator = User::where('email', 'bruno@prueba.test')->firstOrFail();
        $branch = DB::table('branches')->where('name', 'Macul')->value('id');
        $data = [
            'name' => 'Nueva operadora', 'email' => 'OPERADORA@PRUEBA.TEST', 'password' => 'ClaveLocalPrueba',
            'can_transfer_stock' => true, 'is_active' => true, 'branch_ids' => [$branch],
        ];

        $this->actingAs($operator)->postJson('/api/users', $data)->assertForbidden();
        $this->actingAs($admin)->postJson('/api/users', $data)->assertCreated()
            ->assertJsonPath('email', 'operadora@prueba.test')->assertJsonMissingPath('password');
        $created = User::where('email', 'operadora@prueba.test')->firstOrFail();
        $this->assertTrue(Hash::check('ClaveLocalPrueba', $created->password));
        $this->assertDatabaseHas('branch_user', ['user_id' => $created->id, 'branch_id' => $branch]);

        unset($data['password']);
        $this->patchJson("/api/users/{$created->id}", [...$data, 'is_active' => false, 'can_transfer_stock' => false, 'branch_ids' => []])
            ->assertOk()->assertJsonPath('is_active', false)->assertJsonPath('branch_ids', []);
        $this->assertDatabaseMissing('branch_user', ['user_id' => $created->id, 'branch_id' => $branch]);
        $this->actingAs($created->fresh())->getJson('/api/transfers')->assertForbidden();
    }
}
