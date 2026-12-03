const { Router } = require("express");
const { pool } = require("../db");
const { verificarToken } = require("../middlewares/auth.middleware");
const { validar, hayErrores, esquemas } = require("../validaciones");

const router = Router();
const SELECT = "SELECT ID_CATEGORIA AS id, NOMBRE_CATEGORIA AS nombre FROM CATEGORIAS";
const noExiste = (res) => res.status(404).json({ mensaje: "Categoría no encontrada" });

async function buscar(id) {
  const [filas] = await pool.query(`${SELECT} WHERE ID_CATEGORIA = ?`, [id]);
  return filas[0];
}

async function nombreRepetido(nombre, idActual = 0) {
  const [filas] = await pool.query(
    "SELECT ID_CATEGORIA FROM CATEGORIAS WHERE NOMBRE_CATEGORIA = ? AND ID_CATEGORIA <> ?",
    [nombre, idActual]
  );
  return filas.length > 0;
}

router.get("/", async (req, res) => {
  const [filas] = await pool.query(`${SELECT} ORDER BY NOMBRE_CATEGORIA`);
  res.status(200).json(filas);
});

router.get("/:id", async (req, res) => {
  const categoria = await buscar(req.params.id);
  if (!categoria) return noExiste(res);
  res.status(200).json(categoria);
});

router.post("/", verificarToken, async (req, res) => {
  const { errores, datos } = validar(esquemas.categoria, req.body);
  if (datos.nombre && await nombreRepetido(datos.nombre)) errores.nombre = "Ya existe una categoría con ese nombre";
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const [resultado] = await pool.query("INSERT INTO CATEGORIAS (NOMBRE_CATEGORIA) VALUES (?)", [datos.nombre]);
  res.status(201).json(await buscar(resultado.insertId));
});

// PUT y PATCH: la categoría solo tiene el nombre
async function actualizar(req, res, parcial) {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);

  const { errores, datos } = validar(esquemas.categoria, req.body, parcial);
  if (datos.nombre && await nombreRepetido(datos.nombre, actual.id)) {
    errores.nombre = "Ya existe una categoría con ese nombre";
  }
  if (hayErrores(errores)) return res.status(400).json({ errores });

  await pool.query("UPDATE CATEGORIAS SET NOMBRE_CATEGORIA = ? WHERE ID_CATEGORIA = ?", [datos.nombre, actual.id]);
  res.status(200).json(await buscar(actual.id));
}

router.put("/:id", verificarToken, (req, res) => actualizar(req, res, false));
router.patch("/:id", verificarToken, (req, res) => actualizar(req, res, true));

router.delete("/:id", verificarToken, async (req, res) => {
  const actual = await buscar(req.params.id);
  if (!actual) return noExiste(res);

  const [productos] = await pool.query("SELECT ID_PRODUCTO FROM PRODUCTOS WHERE ID_CATEGORIA = ?", [actual.id]);
  if (productos.length) {
    return res.status(400).json({
      errores: { general: "No se puede eliminar: la categoría tiene productos asignados" }
    });
  }

  await pool.query("DELETE FROM CATEGORIAS WHERE ID_CATEGORIA = ?", [actual.id]);
  res.status(204).end();
});

module.exports = router;
