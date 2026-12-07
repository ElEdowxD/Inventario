<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\TransferDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class CreateTransferTest extends TestCase
{
    use RefreshDatabase;

    public function test_confirms_the_same_transfer_on_retry_and_debits_only_the_origin(): void
    {
        $this->seed(TransferDemoSeeder::class);
        $origin = $this->branch('Macul');
        $destination = $this->branch('Providencia');
        $product = $this->mouse();
        $bruno = User::where('email', 'bruno@prueba.test')->firstOrFail();
        $headers = ['Idempotency-Key' => (string) Str::uuid()];
        $payload = ['product_id' => $product, 'to_branch_id' => $destination, 'quantity' => 6, 'note' => 'Reposición'];

        $created = $this->actingAs($bruno)->postJson("/api/branches/{$origin}/transfers", $payload, $headers)
            ->assertCreated()
            ->assertJsonPath('from_branch_id', $origin)
            ->assertJsonPath('status', 'in_transit');

        $this->postJson("/api/branches/{$origin}/transfers", $payload, $headers)
            ->assertOk()
            ->assertExactJson($created->json());

        $this->postJson("/api/branches/{$origin}/transfers", [...$payload, 'quantity' => 7], $headers)
            ->assertConflict()
            ->assertJsonPath('code', 'idempotency_conflict');

        $this->assertDatabaseCount('transfers', 1);
        $this->assertDatabaseHas('branch_stock', ['branch_id' => $origin, 'product_id' => $product, 'quantity' => 34]);
        $this->assertDatabaseHas('branch_stock', ['branch_id' => $destination, 'product_id' => $product, 'quantity' => 5]);
    }

    public function test_rejects_invalid_requests_and_leaves_stock_unchanged_if_units_are_insufficient(): void
    {
        $this->seed(TransferDemoSeeder::class);
        $origin = $this->branch('Macul');
        $destination = $this->branch('Providencia');
        $product = $this->mouse();
        $bruno = User::where('email', 'bruno@prueba.test')->firstOrFail();
        $url = "/api/branches/{$origin}/transfers";
        $payload = ['product_id' => $product, 'to_branch_id' => $destination, 'quantity' => 41];

        $this->actingAs($bruno)->postJson($url, [...$payload, 'quantity' => 1.5, 'to_branch_id' => $this->branch('Concepción')])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity', 'to_branch_id']);

        $this->postJson($url, [...$payload, 'quantity' => -6, 'to_branch_id' => $origin])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity', 'to_branch_id']);

        $this->postJson($url, $payload)
            ->assertConflict()
            ->assertJsonPath('code', 'insufficient_stock');

        $this->assertDatabaseCount('transfers', 0);
        $this->assertDatabaseHas('branch_stock', ['branch_id' => $origin, 'product_id' => $product, 'quantity' => 40]);
        $this->assertDatabaseHas('branch_stock', ['branch_id' => $destination, 'product_id' => $product, 'quantity' => 5]);
    }

    public function test_requires_both_the_global_permission_and_access_to_the_origin(): void
    {
        $this->seed(TransferDemoSeeder::class);
        $origin = $this->branch('Macul');
        $product = $this->mouse();
        $payload = ['product_id' => $product, 'to_branch_id' => $this->branch('Providencia'), 'quantity' => 1];
        $diego = User::where('email', 'diego@prueba.test')->firstOrFail();
        $bruno = User::where('email', 'bruno@prueba.test')->firstOrFail();
        $bruno->forceFill(['can_transfer_stock' => false])->save();

        $this->actingAs($diego)->postJson("/api/branches/{$origin}/transfers", $payload)->assertForbidden();
        $this->actingAs($bruno)->postJson("/api/branches/{$origin}/transfers", $payload)->assertForbidden();

        $this->assertDatabaseCount('transfers', 0);
        $this->assertDatabaseHas('branch_stock', ['branch_id' => $origin, 'product_id' => $product, 'quantity' => 40]);
    }

    private function branch(string $name): int
    {
        return DB::table('branches')->where('name', $name)->value('id');
    }

    private function mouse(): int
    {
        return DB::table('products')->where('sku', 'MOU-185')->value('id');
    }
}
