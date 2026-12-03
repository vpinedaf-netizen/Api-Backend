const { Router } = require("express");
const { pool } = require("../db");
const { verificarToken } = require("../middlewares/auth.middleware");
const { validar, hayErrores, esquemas } = require("../validaciones");

const router = Router();
router.use(verificarToken); // contiene datos de compradores: todo protegido

const SELECT = `SELECT ID_CARRITO AS id, ID_USUARIO AS idUsuario, ID_PRODUCTO AS idProducto,
  CANTIDAD AS cantidad, FECHA_AGREGADO AS fechaAgregado FROM CARRITOS`;
const COLUMNAS = { idUsuario: "ID_USUARIO", idProducto: "ID_PRODUCTO", cantidad: "CANTIDAD" };
const noExiste = (res) => res.status(404).json({ mensaje: "Carrito no encontrado" });

async function buscar(id) {
  const [filas] = await pool.query(`${SELECT} WHERE ID_CARRITO = ?`, [id]);
  return filas[0];
}

async function revisarReferencias(datos, errores) {
  if (datos.idUsuario) {
    const [filas] = await pool.query("SELECT ID_USUARIO FROM USUARIOS WHERE ID_USUARIO = ?", [datos.idUsuario]);
    if (!filas.length) errores.idUsuario = "El usuario no existe";
  }
  if (datos.idProducto) {
    const [filas] = await pool.query("SELECT ID_PRODUCTO FROM PRODUCTOS WHERE ID_PRODUCTO = ?", [datos.idProducto]);
    if (!filas.length) errores.idProducto = "El producto no existe";
  }
}

router.get("/", async (req, res) => {
  const [filas] = await pool.query(`${SELECT} ORDER BY ID_CARRITO`);
  res.status(200).json(filas);
});

router.get("/:id", async (req, res) => {
  const carrito = await buscar(req.params.id);
  if (!carrito) return noExiste(res);
  res.status(200).json(carrito);
});

router.post("/", async (req, res) => {
  const { errores, datos } = validar(esquemas.carrito, req.body);
  await revisarReferencias(datos, errores);
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const [resultado] = await pool.query(
    "INSERT INTO CARRITOS (ID_USUARIO, ID_PRODUCTO, CANTIDAD) VALUES (?, ?, ?)",
    [datos.idUsuario, datos.idProducto, datos.cantidad]
  );
  res.status(201).json(await buscar(resultado.insertId));
});

async function actualizar(req, res, parcial) {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);

  const { errores, datos } = validar(esquemas.carrito, req.body, parcial);
  await revisarReferencias(datos, errores);
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const campos = Object.keys(datos);
  await pool.query(
    `UPDATE CARRITOS SET ${campos.map((c) => `${COLUMNAS[c]} = ?`).join(", ")} WHERE ID_CARRITO = ?`,
    [...campos.map((c) => datos[c]), actual.id]
  );
  res.status(200).json(await buscar(actual.id));
}

router.put("/:id", (req, res) => actualizar(req, res, false));
router.patch("/:id", (req, res) => actualizar(req, res, true));

router.delete("/:id", async (req, res) => {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);
  await pool.query("DELETE FROM CARRITOS WHERE ID_CARRITO = ?", [actual.id]);
  res.status(204).end();
});

module.exports = router;
