require("dotenv").config({ quiet: true });
const express = require("express");
const cors = require("cors");

if (!process.env.JWT_SECRET) {
  console.error("Falta JWT_SECRET en el archivo .env");
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

app.use("/auth", require("./routes/auth.routes"));
app.use("/categorias", require("./routes/categorias.routes"));
app.use("/productos", require("./routes/productos.routes"));
app.use("/carritos", require("./routes/carritos.routes"));
app.use("/pedidos", require("./routes/pedidos.routes"));

app.use((req, res) => res.status(404).json({ mensaje: "Ruta no encontrada" }));

app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ errores: { general: "El cuerpo no es un JSON válido" } });
  }
  console.error(error);
  res.status(500).json({ mensaje: "Error interno del servidor" });
});

const puerto = process.env.PORT || 3000;
app.listen(puerto, () => console.log(`API ZAGA en http://localhost:${puerto}`));
