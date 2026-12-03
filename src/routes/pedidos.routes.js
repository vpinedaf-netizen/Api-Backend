const { Router } = require("express");
const { pool, transaccion } = require("../db");
const { verificarToken } = require("../middlewares/auth.middleware");
const { validar, validarItems, hayErrores, esquemas } = require("../validaciones");

const router = Router();

const SELECT = `SELECT P.ID_PEDIDO AS id, P.ID_USUARIO AS idUsuario, P.FECHA_PEDIDO AS fecha,
  P.TOTAL AS total, P.ESTADO_PEDIDO AS estado, P.DIRECCION_ENTREGA AS direccion,
  U.NOMBRES AS nombres, U.APELLIDOS AS apellidos, U.CORREO AS correo, U.TELEFONO AS telefono
  FROM PEDIDOS P JOIN USUARIOS U ON U.ID_USUARIO = P.ID_USUARIO`;
const COLUMNAS = { estado: "ESTADO_PEDIDO", direccion: "DIRECCION_ENTREGA" };
const formatear = (p) => ({ ...p, total: Number(p.total) });
const noExiste = (res) => res.status(404).json({ mensaje: "Pedido no encontrado" });

async function buscar(id) {
  const [filas] = await pool.query(`${SELECT} WHERE P.ID_PEDIDO = ?`, [id]);
  if (!filas[0]) return undefined;

  const [detalle] = await pool.query(
    `SELECT D.ID_PRODUCTO AS idProducto, PR.NOMBRE_PRODUCTO AS producto, D.CANTIDAD AS cantidad,
     D.PRECIO_UNITARIO AS precioUnitario, D.SUBTOTAL AS subtotal
     FROM DETALLE_PEDIDOS D JOIN PRODUCTOS PR ON PR.ID_PRODUCTO = D.ID_PRODUCTO
     WHERE D.ID_PEDIDO = ? ORDER BY D.ID_DETALLE`,
    [id]
  );
  return {
    ...formatear(filas[0]),
    detalle: detalle.map((d) => ({ ...d, precioUnitario: Number(d.precioUnitario), subtotal: Number(d.subtotal) }))
  };
}

// POST /pedidos  -> público: lo usa el comprador, que no inicia sesión.
// Guarda comprador, carrito, pedido y detalle. Los precios salen de la base de datos.
router.post("/", async (req, res) => {
  const { errores, datos } = validar(esquemas.comprador, req.body);
  const items = validarItems(req.body && req.body.productos);
  const lineas = [];

  if (items.error) {
    errores.productos = items.error;
  } else {
    for (const item of items.valor) {
      const [filas] = await pool.query(
        "SELECT NOMBRE_PRODUCTO, PRECIO, ESTADO FROM PRODUCTOS WHERE ID_PRODUCTO = ?",
        [item.idProducto]
      );
      if (!filas.length) {
        errores.productos = "Un producto del carrito ya no existe";
      } else if (!filas[0].ESTADO) {
        errores.productos = `El producto "${filas[0].NOMBRE_PRODUCTO}" está agotado`;
      } else {
        const unitario = Number(filas[0].PRECIO);
        lineas.push({ ...item, unitario, subtotal: unitario * item.cantidad });
      }
    }
  }

  const total = lineas.reduce((suma, l) => suma + l.subtotal, 0);
  if (total > 99999999.99) errores.productos = "El total del pedido es demasiado alto";

  let existente;
  if (datos.correo) {
    const [filas] = await pool.query("SELECT ID_USUARIO, ROL FROM USUARIOS WHERE CORREO = ?", [datos.correo]);
    existente = filas[0];
    if (existente && existente.ROL === "ADMIN") errores.correo = "Ese correo no se puede usar para comprar";
  }
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const idPedido = await transaccion(async (db) => {
    let idUsuario;
    if (existente) {
      idUsuario = existente.ID_USUARIO;
      await db.query(
        "UPDATE USUARIOS SET NOMBRES = ?, APELLIDOS = ?, TELEFONO = ?, DIRECCION = ? WHERE ID_USUARIO = ?",
        [datos.nombres, datos.apellidos, datos.telefono, datos.direccion, idUsuario]
      );
    } else {
      const [usuario] = await db.query(
        `INSERT INTO USUARIOS (NOMBRES, APELLIDOS, TELEFONO, DIRECCION, CORREO, ROL)
         VALUES (?, ?, ?, ?, ?, 'USUARIO')`,
        [datos.nombres, datos.apellidos, datos.telefono, datos.direccion, datos.correo]
      );
      idUsuario = usuario.insertId;
    }

    const [pedido] = await db.query(
      "INSERT INTO PEDIDOS (ID_USUARIO, TOTAL, ESTADO_PEDIDO, DIRECCION_ENTREGA) VALUES (?, ?, 'PENDIENTE', ?)",
      [idUsuario, total, datos.direccion]
    );

    for (const l of lineas) {
      await db.query(
        "INSERT INTO CARRITOS (ID_USUARIO, ID_PRODUCTO, CANTIDAD) VALUES (?, ?, ?)",
        [idUsuario, l.idProducto, l.cantidad]
      );
      await db.query(
        `INSERT INTO DETALLE_PEDIDOS (ID_PEDIDO, ID_PRODUCTO, CANTIDAD, PRECIO_UNITARIO, SUBTOTAL)
         VALUES (?, ?, ?, ?, ?)`,
        [pedido.insertId, l.idProducto, l.cantidad, l.unitario, l.subtotal]
      );
    }
    return pedido.insertId;
  });

  // Al comprador solo se le devuelve lo necesario para continuar por WhatsApp
  res.status(201).json({ id: idPedido, total, estado: "PENDIENTE" });
});

router.get("/", verificarToken, async (req, res) => {
  const [filas] = await pool.query(`${SELECT} ORDER BY P.ID_PEDIDO DESC`);
  res.status(200).json(filas.map(formatear));
});

router.get("/:id", verificarToken, async (req, res) => {
  const pedido = await buscar(req.params.id);
  if (!pedido) return noExiste(res);
  res.status(200).json(pedido);
});

async function actualizar(req, res, parcial) {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);

  const { errores, datos } = validar(esquemas.pedido, req.body, parcial);
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const campos = Object.keys(datos);
  await pool.query(
    `UPDATE PEDIDOS SET ${campos.map((c) => `${COLUMNAS[c]} = ?`).join(", ")} WHERE ID_PEDIDO = ?`,
    [...campos.map((c) => datos[c]), actual.id]
  );
  res.status(200).json(await buscar(actual.id));
}

router.put("/:id", verificarToken, (req, res) => actualizar(req, res, false));
router.patch("/:id", verificarToken, (req, res) => actualizar(req, res, true));

router.delete("/:id", verificarToken, async (req, res) => {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);

  await transaccion(async (db) => {
    await db.query("DELETE FROM DETALLE_PEDIDOS WHERE ID_PEDIDO = ?", [actual.id]);
    await db.query("DELETE FROM PEDIDOS WHERE ID_PEDIDO = ?", [actual.id]);
  });
  res.status(204).end();
});

module.exports = router;
