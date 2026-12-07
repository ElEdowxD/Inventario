<?php

use App\Models\User;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('transfers:demo-token', function () {
    if (! app()->environment('local')) {
        $this->error('El token de demostración se emite solo en el entorno local.');

        return 1;
    }

    $user = User::where('email', 'bruno@prueba.test')->first();
    if (! $user?->can_transfer_stock) {
        $this->error('Ejecuta el seeder de traslados para preparar al usuario de demostración.');

        return 1;
    }

    $this->line($user->createToken('local-transfer-demo', ['transfers'], now()->addHours(8))->plainTextToken);

    return 0;
})->purpose('Emite un token temporal para la demostración local de traslados');

Artisan::command('inventory:demo-access {--reset-passwords : Restablece las contraseñas de las tres cuentas de ejemplo}', function () {
    if (! app()->environment('local')) {
        $this->error('El acceso de demostración se habilita solo en el entorno local.');

        return 1;
    }

    $operators = User::whereIn('email', ['bruno@prueba.test', 'diego@prueba.test'])->get();
    if ($operators->count() !== 2) {
        $this->error('Carga primero el catálogo y las cuentas de ejemplo con TransferDemoSeeder.');

        return 1;
    }

    $password = 'InventarioDemo26!';
    $reset = $this->option('reset-passwords');

    DB::transaction(function () use ($operators, $password, $reset) {
        $admin = User::firstOrNew(['email' => 'admin@prueba.test']);

        if (! $admin->exists) {
            $admin->forceFill([
                'name' => 'Administración de inventario',
                'password' => $password,
                'is_admin' => true,
                'is_active' => true,
                'can_transfer_stock' => true,
            ])->save();

            $demoBranches = DB::table('branch_user')->whereIn('user_id', $operators->modelKeys())
                ->pluck('branch_id')->unique();
            $destinations = DB::table('branches')->where('name', 'Providencia')->whereIn(
                'subsidiary_id',
                DB::table('branches')->whereIn('id', $demoBranches)->select('subsidiary_id'),
            )->pluck('id');

            DB::table('branch_user')->insertOrIgnore($demoBranches->merge($destinations)->unique()
                ->map(fn ($id) => ['branch_id' => $id, 'user_id' => $admin->id])->values()->all());
        }

        // El restablecimiento requiere una opción explícita y conserva el stock y los traslados existentes.
        if ($reset) {
            $operators->push($admin)->each(function (User $user) use ($password) {
                $user->update(['password' => $password]);
            });
        }
    });

    $this->info('Acceso local de demostración preparado.');

    return 0;
})->purpose('Prepara el inicio de sesión para las cuentas de demostración');
