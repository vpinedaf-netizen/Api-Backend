# ZAGA · API

API REST con Node.js, Express, MySQL (mysql2), bcrypt y JWT.

## Cómo ejecutarla

1. Requisitos: Node.js 18 o superior y MySQL 8.
2. Ejecuta `zaga.sql` en MySQL para crear la base de datos.
3. Copia `.env.example` como `.env` y completa los datos de tu MySQL y `JWT_SECRET`.
4. Instala y arranca:

```bash
npm install
npm start
```

La API queda en `http://localhost:3000`.

### Si ya tenías la base de datos ZAGA creada

En vez del paso 2, ejecuta solo los cambios.

Si **no** habías agregado la columna de contraseña:

```sql
USE ZAGA;
ALTER TABLE USUARIOS ADD COLUMN CONTRASENA VARCHAR(255) NULL;
```

Si **ya** la habías agregado:

```sql
USE ZAGA;
ALTER TABLE USUARIOS MODIFY CONTRASENA VARCHAR(255) NULL;
```

Y en ambos casos:

```sql
ALTER TABLE USUARIOS ADD COLUMN ROL ENUM('ADMIN','USUARIO') NOT NULL DEFAULT 'USUARIO';
ALTER TABLE PEDIDOS MODIFY ESTADO_PEDIDO
  ENUM('PENDIENTE','PAGADO','ENVIADO','ENTREGADO','CANCELADO','COMPLETADO') NOT NULL;
```

## Endpoints

| Recurso | GET / GET :id | POST | PUT / PATCH / DELETE |
|---|---|---|---|
| `/categorias` | público | con token | con token |
| `/productos` | público | con token | con token |
| `/pedidos` | con token | público (compra) | con token |
| `/carritos` | con token | con token | con token |

Además: `POST /auth/registro` y `POST /auth/login`.

El token se envía como `Authorization: Bearer <token>` y dura 2 horas.

## Respuestas de error

- `400`: `{ "errores": { "campo": "mensaje" } }`, un mensaje por cada campo con error.
- `401` y `404`: `{ "mensaje": "..." }`

## Reglas

- No se puede eliminar una categoría con productos.
- No se puede eliminar un producto que está en carritos o pedidos.
- `POST /pedidos` guarda el comprador, el carrito, el pedido (`PENDIENTE`) y su detalle.

## Postman

Importa `POSTMAN/API-ZAGA.postman_collection.json`. Ejecuta primero **Registro** y **Login**; el token queda guardado. Los ids de ejemplo son `1`: cámbialos según tus datos.
