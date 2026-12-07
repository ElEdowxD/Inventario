<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CreateTransferTest extends TestCase
{
    use RefreshDatabase;

    public function test_creates_a_transfer_in_transit(): void
    {
        // Prepara: filial, sucursales, producto, stock y un usuario con acceso.

        // Ejecuta:
        // $response = $this->actingAs($user)->postJson("/api/branches/{$origin->id}/transfers", [...]);

        // Verifica la respuesta y el efecto en la base.
        $this->markTestIncomplete();
    }
}
