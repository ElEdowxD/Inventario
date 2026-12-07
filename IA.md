# Uso de inteligencia artificial

Se utilizó ChatGPT/Codex para contrastar el PDF con el workspace, implementar React y Laravel, preparar el entorno local, redactar esta documentación y verificar el resultado con pruebas automatizadas, HTTP y consultas de solo lectura a SQLite.

En la ampliación posterior se usó para implementar la sesión, la consulta de traslados por sucursal, la gestión de usuarios y el rediseño de la interfaz. Se comprobó que el traslado #3 aparece para una cuenta asignada a Macul y queda fuera de la consulta de Concepción.

1. **Análisis del PDF y del proyecto.** Se pidió explicar de forma comprensible el estado del workspace y el paso a paso técnico. El análisis se contrastó con los archivos reales y se usó para separar lo que ya traía la base de los cambios que había que desarrollar.
2. **Implementación y demostración integrada.** Se pidió completar lo indicado en el PDF, comentar las decisiones importantes y levantar el flujo íntegro. Se usó la implementación asistida y se revisó ejecutando la compilación, las suites de pruebas, las rutas HTTP y una consulta a las tablas de inventario.

**Corrección durante la revisión.** La primera implementación usó un booleano directamente en una condición de `Rule::exists()`. Laravel lo convirtió en texto vacío y la prueba rechazó con `422` un producto válido en SQLite. Se inspeccionó el validador y se reemplazó esa condición por una clausura que pasa el booleano al constructor de consultas. Se volvió a ejecutar la suite y se confirmó el caso válido.
