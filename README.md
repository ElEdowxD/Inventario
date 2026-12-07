# Traslados de stock entre sucursales

El sistema registra los traslados de productos sin número de serie entre sucursales de la misma filial. Al confirmar un envío, descuenta las unidades del origen, conserva el saldo del destino y deja el movimiento **en tránsito**.

- `frontend/` contiene el formulario en React, TypeScript estricto, Formik y Yup, junto con el listado de traslados y el panel de usuarios.
- `mi-backend/` contiene Laravel 12, la API, la sesión, las migraciones, los datos de demostración y las pruebas.
- `backend/` conserva los archivos de partida del ejercicio. La aplicación que se ejecuta está en `mi-backend/`.

## Levantar el flujo completo

El entorno local usa Node.js 24, npm, PHP 8.3 con `pdo_sqlite` y Composer. Los siguientes comandos se ejecutan en dos terminales de PowerShell de VS Code, ambas abiertas inicialmente en la raíz del workspace.

**Terminal 1 · Laravel**

```powershell
Set-Location mi-backend
composer install
if (!(Test-Path .env)) {
    Copy-Item .env.example .env
    php artisan key:generate
}
if (!(Test-Path database/database.sqlite)) {
    New-Item -ItemType File database/database.sqlite | Out-Null
}
php artisan migrate
php artisan db:seed --class=TransferDemoSeeder
php artisan inventory:demo-access --reset-passwords
php artisan serve --host=127.0.0.1 --port=8000
```

**Terminal 2 · React conectado**

```powershell
Set-Location frontend
npm install
npm run dev:full -- --port 5173 --strictPort
```

Abre [Inventario](http://127.0.0.1:5173/) e inicia sesión. El acceso de demostración usa la contraseña local `InventarioDemo26!`.

| Cuenta local | Acceso |
| --- | --- |
| `admin@prueba.test` | Traslados y gestión de usuarios |
| `bruno@prueba.test` | Traslados desde Macul y consulta de movimientos en los que participa |
| `diego@prueba.test` | Consulta de los movimientos de Concepción |

Ejecuta `inventory:demo-access --reset-passwords` al preparar esta base de demostración por primera vez o para restablecer las credenciales de ejemplo. Después basta con arrancar los servidores. El restablecimiento conserva saldos y traslados. La aplicación usa cookies de sesión y protección CSRF a través del proxy local de Vite.

En el arranque de este equipo se usaron herramientas portátiles. Si `node`, `php` o `composer` no aparecen en una terminal nueva, agrega estas rutas a su `PATH` antes de ejecutar los comandos anteriores.

```powershell
$runtime = Join-Path $env:TEMP "inventario-runtime"
$env:Path = "$(Join-Path $runtime 'node-v24.23.0-win-x64');$(Join-Path $runtime 'php-8.3.37');$env:Path"
```

Para ejecutar solo el frontend como pide la parte A, entra a `frontend/` y corre `npm install` y `npm run dev`. Ese modo usa el simulador original y guarda los datos en memoria.

## Qué hace cada parte

1. La sesión identifica al usuario y el catálogo de Laravel devuelve sus sucursales de origen. El modo simulado usa los datos del Anexo B. El formulario recibe el origen por props y ofrece destinos de su misma filial.
2. Formik conserva lo que la persona ingresa y Yup comprueba los campos. Si la API rechaza una entrada, la pantalla muestra el motivo junto al campo. Con stock insuficiente, mantiene los datos listos para ajustar la cantidad.
3. Al enviar, el formulario guarda un UUID y una copia de los datos. Si se pierde la respuesta, **Reintentar traslado** reenvía los mismos datos con la misma clave. Los campos quedan bloqueados mientras el resultado esté pendiente. El formulario se limpia al recibir la confirmación.
4. Laravel toma el origen de la URL, comprueba el permiso global y la asignación a la sucursal, y vuelve a validar producto, destino, cantidad y nota. Los productos con serie quedan fuera del traslado por cantidad.
5. Dentro de una transacción, Laravel reserva la clave en `transfers` y descuenta con una única actualización condicionada al saldo disponible. Si falta stock, se revierte la reserva. La restricción única por usuario y clave permite devolver el mismo traslado ante un reintento. La primera creación responde `201`, la repetición idéntica `200` y el stock insuficiente o la clave reutilizada con otros datos `409`. Los clientes que necesiten reintentar deben enviar el UUID en `Idempotency-Key`.
6. `GET /api/transfers` lista solo los movimientos en tránsito que tienen una sucursal asignada al usuario como origen o destino. El listado se actualiza al confirmar un traslado.
7. Desde **Usuarios**, la cuenta administradora puede crear y editar operadores, habilitar cuentas y asignar sucursales y permisos. Laravel verifica el rol antes de guardar y conserva el historial de los traslados cuando se desactiva una cuenta.

El formulario mantiene su estado con Formik. Redux Toolkit encajaría para compartir la sucursal activa de sesión y cachear el catálogo o una lista de traslados usada por varias pantallas.

## Ver los registros en SQLite

1. En **Traslados**, consulta los movimientos en tránsito. Para crear uno, entra con Bruno, elige **Macul → Providencia**, producto **MOU-185**, y una cantidad que quede disponible. Presiona **Crear traslado** y espera la confirmación con el número.
2. Abre `mi-backend/database/database.sqlite` con SQLite Viewer y pulsa **Actualizar**. En `transfers` puedes ver producto, origen, destino, cantidad, estado y nota.
3. En `branch_stock`, compara el saldo de origen y destino. `products`, `branches` y `subsidiaries` permiten relacionar los identificadores con los nombres. Volver a ejecutar el seeder conserva los saldos existentes.

La verificación local creó el traslado **#1**, con seis unidades de `MOU-185` desde Macul a Providencia. Macul pasó de 40 a 34 unidades y Providencia conservó sus cinco. La API devolvió el mismo registro al repetir la clave. Después se confirmó el traslado **#3**, creado desde el formulario por el usuario, por una unidad adicional. Macul bajó a 33 y Providencia mantuvo cinco. Ambos quedaron en tránsito.

## Pruebas

**Frontend, desde `frontend/`**

```powershell
npm run typecheck
npm test
npm run build
```

Para compilar el frontend conectado a Laravel, ejecuta `npm run build -- --mode full`.

Las seis pruebas cubren los filtros de sucursales y productos, las cantidades enteras, los errores de campo, el reintento con la misma clave, el acceso al listado y la edición de permisos de un operador.

**Backend, desde `mi-backend/`**

```powershell
php artisan test
```

Las ocho pruebas incluyen los casos de traslado con reintento, rechazo por validación o stock, permisos por sucursal, sesión, visibilidad del listado y administración de usuarios. Laravel prueba con SQLite en memoria y el arranque local usa el archivo SQLite del proyecto.

En SQLite se serializan las escrituras sobre el archivo. PostgreSQL puede bloquear filas individualmente, por lo que varias sucursales pueden descontar saldos independientes en paralelo. Ambos caminos usan la actualización condicionada y la restricción de unicidad. En una base SQLite aislada, dos procesos intentaron descontar 30 unidades de un saldo de 40. Se confirmó una operación y la otra devolvió conflicto, con 10 unidades restantes. Dos procesos con la misma clave recuperaron un único traslado.

## Respuestas de la prueba técnica

### ¿Qué parte del enunciado te pareció ambigua o contradictoria y qué decidiste?

Bodega pide que el stock aparezca de inmediato en el destino para anticipar ventas, pero R4 fija el estado en tránsito. Apliqué R4 y mantuve el saldo de destino durante el tránsito. También interpreté que `branch_user` autoriza operar desde el origen. Bruno, asignado solo a Macul, puede enviar a Providencia porque ambas sucursales son de la misma filial. El cable HDMI conserva el stock de ejemplo de Concepción aunque su producto esté asociado a Norte. Las validaciones del traslado se aplican a las sucursales y al saldo disponible.

### Uno de tus tests pasa. ¿Cómo sabes que de verdad prueba lo que dice su nombre?

La prueba de idempotencia envía dos veces la misma operación y verifica que las respuestas contienen el mismo traslado. También comprueba que existe una sola fila, que Macul pasó de 40 a 34 y que Providencia conserva cinco unidades. Luego usa la misma clave con una cantidad distinta y espera un `409`. Si el código guardara un duplicado, volviera a descontar o incrementara el destino, fallaría una comprobación sobre el resultado persistido.

### ¿Qué dejaste fuera por tiempo y qué riesgo implica?

Quedó pendiente comprobar la concurrencia en PostgreSQL antes de un despliegue. La clave pendiente se conserva mientras está abierto el formulario. Si se recarga la página tras perder una respuesta, la persona puede verificar si el traslado aparece en el listado antes de enviarlo de nuevo.

La implementación y la verificación local del ejercicio original tomaron aproximadamente **12 minutos**.

Revisión de los archivos del PDF en [REVISION.md](REVISION.md). Declaración de uso de IA en [IA.md](IA.md).
