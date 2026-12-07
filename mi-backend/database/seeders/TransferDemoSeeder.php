<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TransferDemoSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $north = $this->findOrInsert('subsidiaries', ['name' => 'Norte']);
            $south = $this->findOrInsert('subsidiaries', ['name' => 'Sur']);

            $macul = $this->findOrInsert('branches', ['name' => 'Macul', 'subsidiary_id' => $north]);
            $providencia = $this->findOrInsert('branches', ['name' => 'Providencia', 'subsidiary_id' => $north]);
            $concepcion = $this->findOrInsert('branches', ['name' => 'Concepción', 'subsidiary_id' => $south]);

            $mouse = $this->findOrInsert('products', ['sku' => 'MOU-185'], [
                'name' => 'Mouse inalámbrico Logitech M185',
                'subsidiary_id' => $north,
                'is_serialized' => false,
            ]);
            $notebook = $this->findOrInsert('products', ['sku' => 'NB-5420'], [
                'name' => 'Notebook Dell Latitude 5420 reacondicionado',
                'subsidiary_id' => $north,
                'is_serialized' => true,
            ]);
            $cable = $this->findOrInsert('products', ['sku' => 'CAB-HDMI'], [
                'name' => 'Cable HDMI 2 m',
                'subsidiary_id' => $north,
                'is_serialized' => false,
            ]);

            // Ejecutar el seeder otra vez agrega las filas faltantes y conserva los saldos que ya se movieron.
            DB::table('branch_stock')->insertOrIgnore([
                ['branch_id' => $macul, 'product_id' => $mouse, 'quantity' => 40],
                ['branch_id' => $providencia, 'product_id' => $mouse, 'quantity' => 5],
                ['branch_id' => $macul, 'product_id' => $notebook, 'quantity' => 4],
                ['branch_id' => $macul, 'product_id' => $cable, 'quantity' => 120],
                ['branch_id' => $concepcion, 'product_id' => $cable, 'quantity' => 30],
            ]);

            $this->assignDemoUser('bruno@prueba.test', 'Bruno', $macul);
            $this->assignDemoUser('diego@prueba.test', 'Diego', $concepcion);
        });
    }

    private function findOrInsert(string $table, array $identity, array $attributes = []): int
    {
        return DB::table($table)->where($identity)->value('id')
            ?? DB::table($table)->insertGetId($identity + $attributes);
    }

    private function assignDemoUser(string $email, string $name, int $branch): void
    {
        $user = User::firstOrNew(['email' => $email]);

        if (! $user->exists) {
            $user->forceFill([
                'name' => $name,
                'password' => Str::random(48),
                'can_transfer_stock' => true,
            ])->save();
        }

        DB::table('branch_user')->insertOrIgnore(['branch_id' => $branch, 'user_id' => $user->id]);
    }
}
