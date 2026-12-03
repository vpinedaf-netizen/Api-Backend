const { Router } = require("express");
const { pool } = require("../db");
const { verificarToken } = require("../middlewares/auth.middleware");
const { validar, hayErrores, esquemas } = require("../validaciones");

const router = Router();

const SELECT = `SELECT P.ID_PRODUCTO AS id, P.NOMBRE_PRODUCTO AS nombre, P.DESCRIPCION AS descripcion,
  P.PRECIO AS precio, P.CONFIGURACION AS configuracion, P.ESTADO AS estado,
  P.IMAGEN_PRODUCTO AS imagen, P.ID_CATEGORIA AS idCategoria, C.NOMBRE_CATEGORIA AS categoria
  FROM PRODUCTOS P JOIN CATEGORIAS C ON C.ID_CATEGORIA = P.ID_CATEGORIA`;

// Nombre del campo en JSON -> columna en la base de datos
const COLUMNAS = {
  nombre: "NOMBRE_PRODUCTO",
  descripcion: "DESCRIPCION",
  precio: "PRECIO",
  configuracion: "CONFIGURACION",
  estado: "ESTADO",
  imagen: "IMAGEN_PRODUCTO",
  idCategoria: "ID_CATEGORIA"
};

const formatear = (p) => ({ ...p, precio: Number(p.precio), estado: p.estado ? "disponible" : "agotado" });
const noExiste = (res) => res.status(404).json({ mensaje: "Producto no encontrado" });

async function buscar(id) {
  const [filas] = await pool.query(`${SELECT} WHERE P.ID_PRODUCTO = ?`, [id]);
  return filas[0] && formatear(filas[0]);
}

async function revisarCategoria(datos, errores) {
  if (!datos.idCategoria) return;
  const [filas] = await pool.query("SELECT ID_CATEGORIA FROM CATEGORIAS WHERE ID_CATEGORIA = ?", [datos.idCategoria]);
  if (!filas.length) errores.idCategoria = "La categoría no existe";
}

router.get("/", async (req, res) => {
  const [filas] = await pool.query(`${SELECT} ORDER BY P.ID_PRODUCTO`);
  res.status(200).json(filas.map(formatear));
});

router.get("/:id", async (req, res) => {
  const producto = await buscar(req.params.id);
  if (!producto) return noExiste(res);
  res.status(200).json(producto);
});

router.post("/", verificarToken, async (req, res) => {
  const { errores, datos } = validar(esquemas.producto, req.body);
  await revisarCategoria(datos, errores);
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const campos = Object.keys(datos);
  const [resultado] = await pool.query(
    `INSERT INTO PRODUCTOS (${campos.map((c) => COLUMNAS[c]).join(", ")})
     VALUES (${campos.map(() => "?").join(", ")})`,
    campos.map((c) => datos[c])
  );
  res.status(201).json(await buscar(resultado.insertId));
});

// PUT reemplaza todos los campos; PATCH cambia solo los enviados
async function actualizar(req, res, parcial) {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);

  const { errores, datos } = validar(esquemas.producto, req.body, parcial);
  await revisarCategoria(datos, errores);
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const campos = Object.keys(datos);
  await pool.query(
    `UPDATE PRODUCTOS SET ${campos.map((c) => `${COLUMNAS[c]} = ?`).join(", ")} WHERE ID_PRODUCTO = ?`,
    [...campos.map((c) => datos[c]), actual.id]
  );
  res.status(200).json(await buscar(actual.id));
}

router.put("/:id", verificarToken, (req, res) => actualizar(req, res, false));
router.patch("/:id", verificarToken, (req, res) => actualizar(req, res, true));

router.delete("/:id", verificarToken, async (req, res) => {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);

  const [enPedidos] = await pool.query("SELECT ID_DETALLE FROM DETALLE_PEDIDOS WHERE ID_PRODUCTO = ?", [actual.id]);
  const [enCarritos] = await pool.query("SELECT ID_CARRITO FROM CARRITOS WHERE ID_PRODUCTO = ?", [actual.id]);
  if (enPedidos.length || enCarritos.length) {
    return res.status(400).json({
      errores: { general: "No se puede eliminar: el producto está en carritos o pedidos. Márcalo como agotado." }
    });
  }

  await pool.query("DELETE FROM PRODUCTOS WHERE ID_PRODUCTO = ?", [actual.id]);
  res.status(204).end();
});

module.exports = router;
