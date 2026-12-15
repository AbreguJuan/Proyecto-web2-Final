import { Router } from "express"
import { 
    mostrarPublicaciones, 
    getCrearPublicacion,
    postCrearPublicacion,
    mostrarPublicacion,
    buscarPublicaciones,
    postValoracion,
    getEditarPublicacion,
    putEditarPublicacion,
    deletePublicacion,
    listarEtiquetas,
    publicacionesPorEtiqueta
} from "../controler/publicacion.js"
import { 
    postPublicarComentario,
    editarComentario,
    borrarComentario,
    toggleComentarios 
} from "../controler/comentario.js"
import { mostrarSeguidos } from '../controler/seguidos.js'
import { authMiddleware, authOpcional } from '../middleware/autentificacion.js'
import { Coleccion } from '../modelos/tablas/Coleccion.js'

const publicacionRouter = Router()

//Publicacion
publicacionRouter.get('/publicaciones', authMiddleware, mostrarPublicaciones)

publicacionRouter.get('/publicaciones/buscar', authMiddleware, buscarPublicaciones)

publicacionRouter.get('/publicacion/crearPublicacion', authMiddleware, getCrearPublicacion)

publicacionRouter.post('/publicacion/crearPublicacion', authMiddleware, postCrearPublicacion)

// El detalle es público: un visitante puede verlo si la publicación es pública
publicacionRouter.get('/publicacion/:id', authOpcional, mostrarPublicacion)

//publicacionRouter.get('/publicacion/:id', authMiddleware, mostrarPublicacion)

publicacionRouter.post('/publicacion/:id/comentario', authMiddleware, postPublicarComentario)

publicacionRouter.post('/publicacion/:id/valoracion', authMiddleware, postValoracion)

publicacionRouter.get('/publicacion/:id/editar', authMiddleware, getEditarPublicacion)

publicacionRouter.post('/publicacion/:id/editar', authMiddleware, putEditarPublicacion)
// Borra una publicación (solo el autor)
publicacionRouter.post('/publicacion/:id/eliminar', authMiddleware, deletePublicacion)
// Comentarios: editar
publicacionRouter.post('/publicacion/:id/comentario/:idComentario/editar', authMiddleware, editarComentario)
// Comentarios: borrar
publicacionRouter.post('/publicacion/:id/comentario/:idComentario/borrar', authMiddleware, borrarComentario)
// Comentarios: abrir/cerrar
publicacionRouter.post('/publicacion/:id/comentarios/toggle', authMiddleware, toggleComentarios)
// Lista de todas las etiquetas
publicacionRouter.get('/etiquetas', authMiddleware, listarEtiquetas)
// Publicaciones de una etiqueta exacta
publicacionRouter.get('/publicaciones/etiqueta/:nombre', authMiddleware, publicacionesPorEtiqueta)

publicacionRouter.get('/seguidos', authMiddleware, mostrarSeguidos)

export default publicacionRouter