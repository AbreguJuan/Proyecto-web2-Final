import { Router } from "express"
import { 
    mostrarPublicaciones, 
    getCrearPublicacion,
    postCrearPublicaion,
    mostrarPublicacion,
    buscarPublicaciones,
    postMeGusta,
    postValoracion,
    getEditarPublicacion,
    putEditarPublicacion,
    deletePublicacion
} from "../controler/publicacion.js"
import { postPublicarComentario } from "../controler/comentario.js"
import { authMiddleware } from '../middleware/autentificacion.js'

const publicacionRouter = Router()

//Publicacion
publicacionRouter.get('/publicaciones', authMiddleware, mostrarPublicaciones)

publicacionRouter.get('/publicaciones/buscar', authMiddleware, buscarPublicaciones)

publicacionRouter.get('/publicacion/crearPublicacion', authMiddleware, getCrearPublicacion)

publicacionRouter.post('/publicacion/crearPublicacion', authMiddleware, postCrearPublicaion)

publicacionRouter.get('/publicacion/:id', authMiddleware, mostrarPublicacion)

publicacionRouter.post('/publicacion/:id/comentario', authMiddleware, postPublicarComentario)

publicacionRouter.post('/publicacion/:id/megusta', authMiddleware, postMeGusta)

publicacionRouter.post('/publicacion/:id/valoracion', authMiddleware, postValoracion)

publicacionRouter.get('/publicacion/:id/editar', authMiddleware, getEditarPublicacion)

publicacionRouter.post('/publicacion/:id/editar', authMiddleware, putEditarPublicacion)
// Borra una publicación (solo el autor)
publicacionRouter.post('/publicacion/:id/eliminar', authMiddleware, deletePublicacion)
export default publicacionRouter