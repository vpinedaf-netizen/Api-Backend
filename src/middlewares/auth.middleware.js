const jwt = require("jsonwebtoken");

// Deja pasar solo a un administrador con un token válido
function verificarToken(req, res, next) {
  const [tipo, token] = (req.headers.authorization || "").split(" ");
  if (tipo !== "Bearer" || !token) {
    return res.status(401).json({ mensaje: "Debes iniciar sesión" });
  }

  try {
    const usuario = jwt.verify(token, process.env.JWT_SECRET);
    if (usuario.rol !== "ADMIN") {
      return res.status(401).json({ mensaje: "No tienes permiso para esta acción" });
    }
    req.usuario = usuario;
    next();
  } catch (error) {
    res.status(401).json({ mensaje: "Token inválido o vencido" });
  }
}

module.exports = { verificarToken };
