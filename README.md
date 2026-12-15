# Fotaza 📸

Red social para compartir fotografías, hecha para el Trabajo Práctico Integrador de **Programación Web II**.
Los usuarios publican fotos con etiquetas, las valoran, las comentan, siguen a otros fotógrafos, guardan favoritos y pueden contactar al autor para adquirir una imagen protegida.

**Tecnologías:** Node.js · Express · Pug (render del lado del servidor) · Sequelize · PostgreSQL · express-session · bcrypt · sharp

---

## Instalación y puesta en marcha

Requisitos: **Node.js 18 o superior** y **PostgreSQL** instalado y corriendo.

1. Clonar el repositorio:
   ```bash
   git clone https://github.com/AbreguJuan/Proyecto-web2-Final.git
   cd Proyecto-web2-Final
   ```
2. Instalar las dependencias:
   ```bash
   npm install
   ```
3. Crear el archivo `.env`: copiar `.env.example` como `.env` y completar los datos de PostgreSQL (usuario y contraseña).
   **Este paso va antes de `db:init`**, porque el script lee la configuración de ese archivo.
4. Inicializar la base de datos:
   ```bash
   npm run db:init
   ```
   Crea la base (si no existe), las tablas, las restricciones de integridad y los usuarios de prueba.
5. Iniciar la aplicación:
   ```bash
   npm start
   ```
   Queda disponible en **http://localhost:3000**

### Alternativa: restaurar la copia de seguridad con datos de ejemplo

En la raíz del proyecto está `fotaza_backup.sql`, con usuarios, publicaciones con imágenes, comentarios, valoraciones, seguidores, colecciones, etc. Para usarla en lugar del paso 4:

```bash
psql -U postgres -c "CREATE DATABASE fotaza"
psql -U postgres -d fotaza -f fotaza_backup.sql
```

(El nombre de la base debe coincidir con `DB_NAME` del `.env`.)

---

## Usuarios de prueba

| Rol | Usuario | Email | Contraseña |
|-----|---------|-------|------------|
| Administrador (validador de contenidos) | Admin | admin@example.com | admin123 |
| Usuario registrado | Userone | userone@example.com | userone123 |
| Usuario registrado | Usertwo | usertwo@example.com | usertwo123 |
| Usuario registrado | Ana | ana@example.com | ana123 |
| Usuario registrado | Luis | luis@example.com | luis123 |
| Visitante (sin cuenta) | — | — | solo ve contenido público |

El ingreso se hace con el **email** y la contraseña.

---

## Funcionalidades

**1. Autenticación**
- Registro, inicio y cierre de sesión con sesiones (express-session) y contraseñas encriptadas con bcrypt.
- Los visitantes ven la página principal y las publicaciones **públicas** (imágenes sin copyright ni marca de agua) con sus comentarios. Para interactuar hay que registrarse.

**2. Gestor de contenidos**
- Publicaciones con título, descripción, una o más imágenes y etiquetas; editar y borrar (solo el autor).
- **Licencia por imagen:** sin protección, con marca de agua o con copyright. La marca de agua se graba en la imagen (con `sharp`) con el texto fijo `© usuario`; la original se guarda aparte.
- Descarga: las imágenes con copyright no se pueden descargar; con marca de agua se descarga la versión marcada.
- **"Me interesa":** el interesado abre un chat privado con el autor, que ve el perfil del interesado. El autor puede ceder los derechos y el interesado descarga entonces la original.
- Comentarios: crear, editar y borrar los propios; el autor puede cerrar y abrir los comentarios de su publicación.
- Valoración de 1 a 5 estrellas, **una sola vez por usuario** y no sobre publicaciones propias. Siempre se muestra el promedio y la cantidad.
- Denuncias de publicaciones y comentarios con motivo y detalle; panel del administrador (ver "Decisiones de diseño").
- **Home:** muestra primero las publicaciones destacadas (promedio ≥ 4 con al menos 3 votos, ordenadas por un puntaje ponderado) y completa con otras al azar para que haya balance.

**3. Buscador (menú "Explorar")**
Filtros combinables: texto (título o descripción), etiqueta, usuario, valoración mínima, rango de fechas, licencia y orden (recientes, antiguas, mejor valoradas, más votadas).

**4. Seguimiento**
Seguir y dejar de seguir, contadores de seguidores y seguidos en el perfil, listas de ambos y la sección **"Seguidos"** con las publicaciones de los usuarios que sigo. No se puede seguir a uno mismo ni dos veces al mismo usuario.

**5. Notificaciones**
Se generan al comentar, valorar, marcar "Me interesa", seguir o recibir un mensaje. Indican el tipo de evento, el usuario que lo generó y la fecha; se pueden marcar como vistas y borrar.

**6. Colecciones y favoritos**
Colecciones **privadas**: solo las ve su dueño. Botón de favoritos (colección "Favoritos") y colecciones propias; una publicación no se puede guardar dos veces en la misma colección.

**Otras:** mensajería privada (editar y borrar mensajes con aviso), perfil con avatar, borrado de cuenta (la cuenta queda oculta, no se elimina).

---

## Base de datos

PostgreSQL. Las tablas se crean desde los modelos de Sequelize (`modelos/tablas/`) y las asociaciones están en `modelos/index.js`.

| Tabla | Contenido |
|-------|-----------|
| Usuarios | Cuentas (rol administrador con `esAdmin`, baneo, avatar) |
| Publicacion, Imagen, Etiqueta | Contenido y su clasificación |
| ImagenesPublicacion, PublicacionEtiqueta, PublicacionComentario | Tablas intermedias (N:M) |
| Comentario, Valoracion, Seguidores | Interacciones |
| Coleccion, ColeccionPublicaciones, ColeccionImagenes | Colecciones y favoritos |
| Denuncia, Notificaciones, Mensajes | Moderación y comunicación |

**Restricciones adicionales** (`modelos/restricciones.sql`, se aplican solas al iniciar y con `db:init`):
- Únicas: un seguidor por par de usuarios, una valoración por usuario y publicación, una denuncia por usuario y contenido, `username` y `email` de usuario, etiquetas sin repetir.
- `CHECK`: valoración de 1 a 5, no seguirse a uno mismo, una denuncia apunta a una publicación **o** a un comentario, estados válidos de denuncias y mensajes, copyright implica marca de agua.
- Claves foráneas e integridad referencial definidas en los modelos.

---

## Endpoints

Acceso: **V** visitante, **U** usuario registrado, **A** administrador.

### Cuenta
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET | `/` | V | Página principal (destacadas y descubrimiento) |
| GET/POST | `/registrarse` | V | Registro |
| GET/POST | `/ingresar` | V | Inicio de sesión |
| GET | `/cerrarSesion` | U | Cierra la sesión |

### Usuarios y seguimiento
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET | `/usuarios`, `/usuario` | U | Listado de usuarios |
| GET | `/usuario/:username` | U | Perfil con sus publicaciones |
| GET/POST | `/usuario/:username/editar` | U | Editar el propio perfil (avatar, datos, contraseña) |
| POST | `/usuario/:username/eliminar` | U | Eliminar (ocultar) la propia cuenta |
| POST | `/usuario/:username/:id/seguir` | U | Seguir o dejar de seguir |
| GET | `/usuario/:username/seguidores` | U | Lista de seguidores |
| GET | `/usuario/:username/siguiendo` | U | Lista de seguidos |

### Publicaciones
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET | `/publicaciones` | U | Listado completo con el formulario de búsqueda |
| GET | `/publicaciones/buscar` | U | Búsqueda con filtros combinables |
| GET | `/seguidos` | U | Publicaciones de los usuarios que sigo |
| GET | `/etiquetas` | U | Listado de etiquetas |
| GET | `/publicaciones/etiqueta/:nombre` | U | Publicaciones de una etiqueta |
| GET/POST | `/publicacion/crearPublicacion` | U | Crear publicación |
| GET | `/publicacion/:id` | V* | Ver publicación (*visitantes: solo si es pública) |
| GET/POST | `/publicacion/:id/editar` | U (autor) | Editar |
| POST | `/publicacion/:id/eliminar` | U (autor) | Borrar |
| POST | `/publicacion/:id/valoracion` | U | Valorar (una sola vez) |
| POST | `/publicacion/:id/favorito` | U | Agregar o quitar de favoritos |

### Comentarios
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| POST | `/publicacion/:id/comentario` | U | Comentar |
| POST | `/publicacion/:id/comentario/:idComentario/editar` | U (autor del comentario) | Editar |
| POST | `/publicacion/:id/comentario/:idComentario/borrar` | U | Borrar |
| POST | `/publicacion/:id/comentarios/toggle` | U (autor de la publicación) | Cerrar o abrir comentarios |

### Imágenes
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET | `/imagen/:id` | U | Ver una imagen y su autor |
| GET | `/imagen/:id/descargar` | U | Descargar (según licencia) |
| POST | `/imagen/:id/pedir-derechos` | U | "Me interesa": abre el chat con el autor |

### Colecciones (privadas)
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET | `/colecciones` | U | Mis colecciones |
| GET/POST | `/colecciones/nueva` | U | Crear colección |
| GET | `/coleccion/:id` | U (dueño) | Ver colección |
| GET/POST | `/coleccion/:id/editar` | U (dueño) | Editar |
| POST | `/coleccion/:id/eliminar` | U (dueño) | Borrar |
| GET/POST | `/coleccion/guardar/:tipo/:id` | U | Guardar una publicación o imagen |
| POST | `/coleccion/:id/quitar/:tipo/:idItem` | U (dueño) | Quitar un elemento |

### Mensajes
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET | `/mensajes` | U | Mis conversaciones |
| GET/POST | `/mensajes/:username` | U | Ver chat y enviar mensaje |
| POST | `/mensajes/:username/:idMensaje/editar` | U (emisor) | Editar mensaje |
| POST | `/mensajes/:username/:idMensaje/borrar` | U (emisor) | Borrar mensaje |
| POST | `/mensajes/:username/:idMensaje/ceder` | U (autor) | Ceder los derechos de una imagen |
| POST | `/mensajes/:username/:idMensaje/cancelar` | U | Cancelar la solicitud |
| GET | `/mensajes/:idMensaje/original` | U | Descargar la original cedida |

### Notificaciones
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET | `/notificaciones` | U | Listado |
| GET | `/notificaciones/:id/abrir` | U | Marca como vista y abre el enlace |
| POST | `/notificaciones/:id/vista` | U | Marcar como vista |
| POST | `/notificaciones/marcar-todas` | U | Marcar todas como vistas |
| POST | `/notificaciones/:id/borrar` | U | Borrar |
| POST | `/notificaciones/borrar-vistas` | U | Borrar las vistas |

### Denuncias
| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| GET/POST | `/publicacion/:id/denunciar` | U | Denunciar una publicación |
| GET/POST | `/publicacion/:id/comentario/:idComentario/denunciar` | U | Denunciar un comentario |
| GET | `/admin/denuncias` | A | Listado (pendientes, confirmadas, descartadas) |
| GET | `/admin/denuncias/:id` | A | Detalle con la prueba |
| POST | `/admin/denuncias/:id/confirmar` | A | Confirmar y ocultar el contenido |
| POST | `/admin/denuncias/:id/descartar` | A | Descartar |
| GET | `/admin/denunciados` | A | Usuarios denunciados e infracciones |
| POST | `/admin/usuarios/:id/banear` | A | Banear cuenta |
| POST | `/admin/usuarios/:id/quitar-baneo` | A | Restaurar cuenta |

---

## Estructura del proyecto

```
app.js            Configuración de Express y arranque
routes/           Rutas por módulo
controler/        Lógica de cada módulo
middleware/       Autenticación (obligatoria, opcional y de administrador)
modelos/          Conexión, modelos (tablas/), asociaciones y restricciones.sql
utils/            Marca de agua, borrado en cascada, notificaciones, denuncias
views/            Plantillas Pug
public/           CSS y scripts del navegador
scripts/dbInit.js Inicialización de la base de datos
seeders/          Carga de usuarios de prueba
```

