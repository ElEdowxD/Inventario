<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class InventoryUserController extends Controller
{
    public function index(): JsonResponse
    {
        $assignments = DB::table('branch_user')->get()->groupBy('user_id');
        $users = User::orderBy('name')->get()->map(fn (User $user) => [
            ...$user->inventoryProfile(),
            'is_active' => $user->is_active,
            'branch_ids' => $assignments->get($user->id, collect())->pluck('branch_id')->map(fn ($id) => (int) $id),
        ]);

        return response()->json([
            'users' => $users,
            'branches' => DB::table('branches')->join('subsidiaries', 'branches.subsidiary_id', '=', 'subsidiaries.id')
                ->orderBy('branches.name')->get(['branches.id', 'branches.name', 'subsidiaries.name as subsidiary']),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json($this->save($request, new User), 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        abort_if($user->is_admin, 403, 'Las cuentas administradoras se gestionan desde el entorno de instalación.');

        return response()->json($this->save($request, $user));
    }

    private function save(Request $request, User $user): array
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => strtolower($request->input('email'))]);
        }

        $uniqueEmail = Rule::unique('users', 'email');
        if ($user->exists) {
            $uniqueEmail->ignore($user);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:255', $uniqueEmail],
            'password' => [$user->exists ? 'nullable' : 'required', 'string', 'min:10', 'max:72'],
            'can_transfer_stock' => ['required', 'boolean:strict'],
            'is_active' => ['required', 'boolean:strict'],
            'branch_ids' => ['present', 'array', 'max:100'],
            'branch_ids.*' => ['integer:strict', 'distinct', 'exists:branches,id'],
        ], [
            'name.*' => 'Escribe un nombre de hasta 100 caracteres.',
            'email.unique' => 'Ya existe un usuario con ese correo.',
            'email.*' => 'Escribe un correo válido.',
            'password.*' => 'La contraseña debe tener entre 10 y 72 caracteres.',
            'branch_ids.*' => 'Selecciona sucursales válidas y sin repetir.',
            'branch_ids.*.exists' => 'Una de las sucursales seleccionadas ya no existe.',
        ]);

        return DB::transaction(function () use ($user, $data) {
            $user->forceFill([
                'name' => $data['name'],
                'email' => $data['email'],
                'is_active' => $data['is_active'],
                'can_transfer_stock' => $data['can_transfer_stock'],
            ]);

            if (isset($data['password'])) {
                $user->password = $data['password'];
            }

            $user->save();

            // La cuenta y sus asignaciones se publican juntas para evitar permisos parciales.
            DB::table('branch_user')->where('user_id', $user->id)->whereNotIn('branch_id', $data['branch_ids'])->delete();
            DB::table('branch_user')->insertOrIgnore(array_map(fn (int $id) => [
                'user_id' => $user->id,
                'branch_id' => $id,
            ], $data['branch_ids']));

            return [...$user->inventoryProfile(), 'is_active' => $user->is_active, 'branch_ids' => $data['branch_ids']];
        });
    }
}
