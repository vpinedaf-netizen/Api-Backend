// Cada función revisa TODOS los campos y devuelve { errores, datos }.
// errores tiene un mensaje por cada campo que esté mal.

const ESTADOS_PEDIDO = ["PENDIENTE", "PAGADO", "ENVIADO", "ENTREGADO", "CANCELADO", "COMPLETADO"];

const esTexto = (v) => typeof v === "string";
const esEnteroPositivo = (v) => Number.isInteger(Number(v)) && Number(v) > 0 && typeof v !== "boolean";
const vacio = (v) => v === undefined || v === null || (esTexto(v) && v.trim() === "");

function texto(nombre, { min = 1, max, obligatorio = true }) {
  return (v) => {
    if (vacio(v)) return obligatorio ? { error: `${nombre} es obligatori${nombre.startsWith("La ") ? "a" : "o"}` } : { valor: null };
    if (!esTexto(v)) return { error: `${nombre} debe ser texto` };
    const t = v.trim();
    if (t.length < min) return { error: `${nombre} debe tener al menos ${min} caracteres` };
    if (t.length > max) return { error: `${nombre} no puede superar los ${max} caracteres` };
    return { valor: t };
  };
}

function correo(v) {
  if (vacio(v)) return { error: "El correo es obligatorio" };
  const t = String(v).trim().toLowerCase();
  if (t.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return { error: "El correo no es válido" };
  return { valor: t };
}

function telefono(obligatorio) {
  return (v) => {
    if (vacio(v)) return obligatorio ? { error: "El teléfono es obligatorio" } : { valor: null };
    const t = String(v).trim();
    if (!/^\+?\d{7,14}$/.test(t)) return { error: "El teléfono debe tener entre 7 y 14 números" };
    return { valor: t };
  };
}

function contrasenaSegura(v) {
  if (!esTexto(v) || v === "") return { error: "La contraseña es obligatoria" };
  if (v.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres" };
  // bcrypt solo tiene en cuenta los primeros 72 bytes
  if (Buffer.byteLength(v) > 72) return { error: "La contraseña es demasiado larga" };
  if (!/[a-z]/.test(v) || !/[A-Z]/.test(v) || !/\d/.test(v) || !/[^A-Za-z0-9]/.test(v)) {
    return { error: "Usa mayúscula, minúscula, número y símbolo" };
  }
  return { valor: v };
}

function precio(v) {
  if (vacio(v)) return { error: "El precio es obligatorio" };
  const n = Number(v);
  if (!Number.isFinite(n)) return { error: "El precio solo puede tener números" };
  if (n < 1000) return { error: "El precio mínimo es 1000" };
  if (n > 99999999) return { error: "El precio es demasiado alto" };
  return { valor: Math.round(n * 100) / 100 };
}

function estadoProducto(v) {
  if (v !== "disponible" && v !== "agotado") return { error: 'El estado debe ser "disponible" o "agotado"' };
  return { valor: v === "disponible" ? 1 : 0 };
}

function urlImagen(v) {
  if (vacio(v)) return { valor: null };
  const t = String(v).trim();
  if (t.length > 255) return { error: "La URL no puede superar los 255 caracteres" };
  try {
    if (!["http:", "https:"].includes(new URL(t).protocol)) throw new Error();
  } catch (e) {
    return { error: "Escribe una URL válida (http o https)" };
  }
  return { valor: t };
}

const identificador = (nombre) => (v) =>
  esEnteroPositivo(v) ? { valor: Number(v) } : { error: `${nombre} es obligatori${nombre.startsWith("La ") ? "a" : "o"}` };

function cantidad(v) {
  if (!esEnteroPositivo(v) || Number(v) > 999) return { error: "La cantidad debe ser un número entre 1 y 999" };
  return { valor: Number(v) };
}

function estadoPedido(v) {
  return ESTADOS_PEDIDO.includes(v) ? { valor: v } : { error: `El estado debe ser: ${ESTADOS_PEDIDO.join(", ")}` };
}

// parcial = true (PATCH): solo se revisan los campos enviados
function validar(esquema, cuerpo, parcial = false) {
  const origen = cuerpo || {};
  const errores = {};
  const datos = {};

  for (const [campo, regla] of Object.entries(esquema)) {
    if (parcial && !(campo in origen)) continue;
    const { error, valor } = regla(origen[campo]);
    if (error) errores[campo] = error;
    else datos[campo] = valor;
  }

  if (parcial && !Object.keys(errores).length && !Object.keys(datos).length) {
    errores.general = "Envía al menos un campo para actualizar";
  }
  return { errores, datos };
}

const hayErrores = (errores) => Object.keys(errores).length > 0;

const direccionEntrega = texto("La dirección", { min: 5, max: 150 });

const esquemas = {
  registro: {
    nombres: texto("El nombre", { min: 2, max: 60 }),
    apellidos: texto("El apellido", { min: 2, max: 60 }),
    telefono: telefono(false),
    direccion: texto("La dirección", { max: 150, obligatorio: false }),
    correo,
    contrasena: contrasenaSegura
  },
  login: {
    correo,
    contrasena: (v) => (esTexto(v) && v ? { valor: v } : { error: "La contraseña es obligatoria" })
  },
  categoria: {
    nombre: texto("El nombre", { max: 40 })
  },
  producto: {
    nombre: texto("El nombre", { min: 3, max: 60 }),
    descripcion: texto("La descripción", { min: 20, max: 300 }),
    precio,
    configuracion: texto("La configuración", { max: 255, obligatorio: false }),
    estado: estadoProducto,
    imagen: urlImagen,
    idCategoria: identificador("La categoría")
  },
  carrito: {
    idUsuario: identificador("El usuario"),
    idProducto: identificador("El producto"),
    cantidad
  },
  comprador: {
    nombres: texto("El nombre", { min: 2, max: 60 }),
    apellidos: texto("El apellido", { min: 2, max: 60 }),
    correo,
    telefono: telefono(true),
    direccion: direccionEntrega
  },
  pedido: {
    estado: estadoPedido,
    direccion: direccionEntrega
  }
};

// Lista de productos de un pedido: une los repetidos
function validarItems(lista) {
  if (!Array.isArray(lista) || lista.length === 0 || lista.length > 50) {
    return { error: "El carrito debe tener entre 1 y 50 productos" };
  }
  const unidos = new Map();
  for (const item of lista) {
    if (!item || !esEnteroPositivo(item.idProducto) || cantidad(item.cantidad).error) {
      return { error: "Hay un producto o una cantidad no válida en el carrito" };
    }
    const id = Number(item.idProducto);
    unidos.set(id, (unidos.get(id) || 0) + Number(item.cantidad));
  }
  return { valor: [...unidos].map(([idProducto, total]) => ({ idProducto, cantidad: total })) };
}

module.exports = { validar, validarItems, hayErrores, esquemas };
