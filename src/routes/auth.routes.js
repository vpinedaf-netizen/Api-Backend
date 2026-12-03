const { Router } = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { pool } = require("../db");
const { validar, hayErrores, esquemas } = require("../validaciones");

const router = Router();

// POST /auth/registro  -> crea un administrador
router.post("/registro", async (req, res) => {
  const { errores, datos } = validar(esquemas.registro, req.body);

  if (datos.correo) {
    const [filas] = await pool.query("SELECT ID_USUARIO FROM USUARIOS WHERE CORREO = ?", [datos.correo]);
    if (filas.length) errores.correo = "Ese correo ya está registrado";
  }
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const cifrada = await bcrypt.hash(datos.contrasena, 10);
  const [resultado] = await pool.query(
    `INSERT INTO USUARIOS (NOMBRES, APELLIDOS, TELEFONO, DIRECCION, CORREO, CONTRASENA, ROL)
     VALUES (?, ?, ?, ?, ?, ?, 'ADMIN')`,
    [datos.nombres, datos.apellidos, datos.telefono, datos.direccion, datos.correo, cifrada]
  );

  res.status(201).json({ id: resultado.insertId, nombres: datos.nombres, correo: datos.correo });
});

// POST /auth/login  -> entrega el token
router.post("/login", async (req, res) => {
  const { errores, datos } = validar(esquemas.login, req.body);
  if (hayErrores(errores)) return res.status(400).json({ errores });

  const [filas] = await pool.query(
    "SELECT ID_USUARIO, CONTRASENA, ROL FROM USUARIOS WHERE CORREO = ?",
    [datos.correo]
  );
  const usuario = filas[0];
  const coincide = usuario && usuario.CONTRASENA && usuario.ROL === "ADMIN"
    ? await bcrypt.compare(datos.contrasena, usuario.CONTRASENA)
    : false;

  if (!coincide) return res.status(401).json({ mensaje: "Correo o contraseña incorrectos" });

  const token = jwt.sign(
    { id: usuario.ID_USUARIO, rol: usuario.ROL },
    process.env.JWT_SECRET,
    { expiresIn: "2h" }
  );
  res.status(200).json({ token });
});

module.exports = router;
