<?php

use Laravel\Sanctum\Sanctum;

return [
    // El proxy de desarrollo mantiene las cookies de sesión en el mismo origen que React.
    'stateful' => explode(',', env('SANCTUM_STATEFUL_DOMAINS',
        'localhost,localhost:5173,127.0.0.1,127.0.0.1:5173,127.0.0.1:8000,::1'.Sanctum::currentApplicationUrlWithPort()
    )),
];
