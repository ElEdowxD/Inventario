<?php

namespace App\Actions;

use App\Models\Transfer;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;

class CreateTransfer
{
    /**
     * @param  array{product_id: int, from_branch_id: int, to_branch_id: int, quantity: int, note: ?string}  $payload
     * @return array{Transfer, bool}
     */
    public function handle(User $user, array $payload, string $key): array
    {
        return DB::transaction(function () use ($user, $payload, $key) {
            $now = now();
            // La primera escritura reserva la clave antes de descontar stock. Si la operación falla, se revierte también la reserva.
            $created = Transfer::query()->insertOrIgnore([
                ...$payload,
                'user_id' => $user->id,
                'idempotency_key' => $key,
                'status' => 'in_transit',
                'created_at' => $now,
                'updated_at' => $now,
            ]) === 1;

            $transfer = Transfer::query()
                ->where('user_id', $user->id)
                ->where('idempotency_key', $key)
                ->firstOrFail();

            if (! $created) {
                if ($transfer->only(array_keys($payload)) !== $payload) {
                    throw new HttpResponseException(response()->json([
                        'code' => 'idempotency_conflict',
                        'message' => 'La clave de este intento ya corresponde a un traslado con otros datos.',
                    ], 409));
                }

                return [$transfer, false];
            }

            // La base comprueba el saldo y lo descuenta en la misma instrucción.
            $updated = DB::table('branch_stock')
                ->where('branch_id', $payload['from_branch_id'])
                ->where('product_id', $payload['product_id'])
                ->where('quantity', '>=', $payload['quantity'])
                ->decrement('quantity', $payload['quantity']);

            if ($updated === 0) {
                throw new HttpResponseException(response()->json([
                    'code' => 'insufficient_stock',
                    'message' => 'No hay stock suficiente en la sucursal de origen.',
                ], 409));
            }

            // El saldo de un traslado en tránsito se mueve solo en la sucursal de origen.
            return [$transfer, true];
        }, 3);
    }
}
