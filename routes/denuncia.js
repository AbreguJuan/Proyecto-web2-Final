import { Router } from 'express'
import {
    getDenunciar, 
    postDenunciar, 
    listarDenuncias,
    descartarDenuncia, 
    eliminarContenido, 
    borrarDenuncia,
} from '../controler/denuncia.js'
import { authMiddleware, soloAdmin } from '../middleware/autentificacion.js'

const denunciaRouter = Router()

// Denunciar un post o un comentario (cualquier usuario logueado)
denunciaRouter.get('/publicacion/:id/denunciar', authMiddleware, getDenunciar)
denunciaRouter.post('/publicacion/:id/denunciar', authMiddleware, postDenunciar)
denunciaRouter.get('/publicacion/:id/comentario/:idComentario/denunciar', authMiddleware, getDenunciar)
denunciaRouter.post('/publicacion/:id/comentario/:idComentario/denunciar', authMiddleware, postDenunciar)

// Panel de administración: pasa por dos controles, estar logueado y ser admin
denunciaRouter.get('/admin/denuncias', authMiddleware, soloAdmin, listarDenuncias)
denunciaRouter.post('/admin/denuncias/:id/descartar', authMiddleware, soloAdmin, descartarDenuncia)
denunciaRouter.post('/admin/denuncias/:id/eliminar-contenido', authMiddleware, soloAdmin, eliminarContenido)
denunciaRouter.post('/admin/denuncias/:id/borrar', authMiddleware, soloAdmin, borrarDenuncia)

export default denunciaRouter