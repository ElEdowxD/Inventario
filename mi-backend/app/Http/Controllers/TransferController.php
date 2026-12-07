<?php

namespace App\Http\Controllers;

use App\Actions\CreateTransfer;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TransferController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $allowed = $request->user()->assignedBranchIds();

        // Una sucursal asignada puede consultar los envíos en los que participa como origen o destino.
        $transfers = DB::table('transfers')
            ->join('products', 'products.id', '=', 'transfers.product_id')
            ->join('branches as origin', 'origin.id', '=', 'transfers.from_branch_id')
            ->join('branches as destination', 'destination.id', '=', 'transfers.to_branch_id')
            ->where('transfers.status', 'in_transit')
            ->where(fn (Builder $query) => $query
                ->whereIn('transfers.from_branch_id', $allowed)
                ->orWhereIn('transfers.to_branch_id', $allowed))
            ->orderByDesc('transfers.id')
            ->paginate(10, [
                'transfers.id', 'products.sku', 'products.name as product', 'origin.name as origin',
                'destination.name as destination', 'transfers.quantity', 'transfers.note', 'transfers.status',
                'transfers.created_at',
            ])->through(function (object $transfer) {
                $transfer->created_at = Carbon::parse($transfer->created_at)->toISOString();

                return $transfer;
            });

        return response()->json($transfers);
    }

    public function options(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->can_transfer_stock, 403, 'No tienes permiso para trasladar stock.');

        $origins = $this->assignedBranches($user)->get(['id', 'subsidiary_id']);
        $originIds = $origins->pluck('id');

        return response()->json([
            'originBranchIds' => $originIds,
            'branches' => DB::table('branches')
                ->whereIn('subsidiary_id', $origins->pluck('subsidiary_id')->unique())
                ->orderBy('id')
                ->get(['id', 'name', 'subsidiary_id as subsidiary']),
            'products' => DB::table('products')
                ->whereIn('id', DB::table('branch_stock')->whereIn('branch_id', $originIds)->select('product_id'))
                ->where('is_serialized', false)
                ->orderBy('id')
                ->get(['id', 'sku', 'name']),
        ]);
    }

    public function store(Request $request, int $branch, CreateTransfer $createTransfer): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->can_transfer_stock, 403, 'No tienes permiso para trasladar stock.');

        // El origen viene de la ruta y se verifica contra las sucursales asignadas al usuario.
        $origin = $this->assignedBranches($user)->where('id', $branch)->first();
        abort_if($origin === null, 403, 'No tienes acceso a la sucursal de origen.');

        $data = $request->validate([
            'product_id' => ['bail', 'required', 'integer:strict', 'min:1',
                Rule::exists('products', 'id')->where(fn (Builder $query) => $query->where('is_serialized', false)),
            ],
            'to_branch_id' => ['bail', 'required', 'integer:strict', 'min:1', Rule::notIn([$branch]), Rule::exists('branches', 'id')->where('subsidiary_id', $origin->subsidiary_id)],
            'quantity' => ['bail', 'required', 'integer:strict', 'min:1', 'max:2147483647'],
            'note' => ['nullable', 'string', 'max:200'],
        ], [
            'product_id.*' => 'Selecciona un producto existente que se pueda trasladar por cantidad.',
            'to_branch_id.not_in' => 'El destino debe ser distinto de la sucursal de origen.',
            'to_branch_id.*' => 'Selecciona una sucursal de destino de la misma filial.',
            'quantity.max' => 'La cantidad máxima es 2147483647.',
            'quantity.*' => 'La cantidad debe ser un entero mayor que cero.',
            'note.string' => 'La nota debe ser texto.',
            'note.max' => 'La nota admite hasta 200 caracteres.',
        ]);

        $headers = Validator::make(
            ['idempotency_key' => $request->header('Idempotency-Key')],
            ['idempotency_key' => ['nullable', 'string', 'uuid']],
            ['idempotency_key.*' => 'La clave de idempotencia debe ser un UUID válido.'],
        )->validate();

        $key = strtolower($headers['idempotency_key'] ?? (string) Str::uuid());
        [$transfer, $created] = $createTransfer->handle($user, [
            'product_id' => $data['product_id'],
            'from_branch_id' => $branch,
            'to_branch_id' => $data['to_branch_id'],
            'quantity' => $data['quantity'],
            'note' => $data['note'] ?? null,
        ], $key);

        return response()->json($transfer, $created ? 201 : 200);
    }

    private function assignedBranches(User $user): Builder
    {
        return DB::table('branches')->whereIn('id', $user->assignedBranchIds());
    }
}
