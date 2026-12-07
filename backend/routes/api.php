<?php

use App\Http\Controllers\TransferController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')
    ->post('/branches/{branch}/transfers', [TransferController::class, 'store']);
