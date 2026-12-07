<?php

use App\Http\Controllers\TransferController;
use App\Http\Middleware\EnsureActiveInventoryUser;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', EnsureActiveInventoryUser::class])->group(function () {
    Route::get('/transfers', [TransferController::class, 'index']);
    Route::get('/transfer-options', [TransferController::class, 'options']);
    Route::post('/branches/{branch}/transfers', [TransferController::class, 'store'])
        ->whereNumber('branch');
});
