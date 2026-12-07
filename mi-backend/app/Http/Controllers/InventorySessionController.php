<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class InventorySessionController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:72'],
        ], [
            'email.*' => 'Ingresa un correo válido.',
            'password.*' => 'Ingresa tu contraseña.',
        ]);
        $credentials['email'] = strtolower($credentials['email']);

        if (! Auth::attempt($credentials + ['is_active' => true])) {
            throw ValidationException::withMessages(['email' => 'El correo o la contraseña son incorrectos.']);
        }

        $request->session()->regenerate();

        return response()->json($request->user()->inventoryProfile());
    }

    public function show(Request $request): JsonResponse
    {
        return response()->json($request->user()->inventoryProfile());
    }

    public function logout(Request $request): Response
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
