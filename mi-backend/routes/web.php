<?php

use App\Http\Controllers\InventorySessionController;
use App\Http\Controllers\InventoryUserController;
use App\Http\Middleware\EnsureActiveInventoryUser;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::prefix('api')->group(function () {
    Route::post('/auth/login', [InventorySessionController::class, 'login'])->middleware('throttle:8,1');
    Route::post('/auth/logout', [InventorySessionController::class, 'logout']);

    Route::middleware(['auth', EnsureActiveInventoryUser::class])->group(function () {
        Route::get('/auth/session', [InventorySessionController::class, 'show']);
        Route::middleware('can:manage-inventory-users')->group(function () {
            Route::get('/users', [InventoryUserController::class, 'index']);
            Route::post('/users', [InventoryUserController::class, 'store']);
            Route::patch('/users/{user}', [InventoryUserController::class, 'update']);
        });
    });
});
