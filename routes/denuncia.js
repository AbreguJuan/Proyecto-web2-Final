import { Router } from 'express'
import {
    getDenunciar, 
    postDenunciar, 
    listarDenuncias, 
    verDenuncia,
    confirmarDenuncia, 
    descartarDenuncia, 
    listarDenunciados, 
    banearUsuario, 
    quitarBaneo
} from '../controler/denuncia.js'
import { authMiddleware, soloAdmin } from '../middleware/autentificacion.js'

const denunciaRouter = Router()

// Denunciar un post o un comentario (cualquier usuario logueado)
denunciaRouter.get('/publicacion/:id/denunciar', authMiddleware, getDenunciar)
denunciaRouter.post('/publicacion/:id/denunciar', authMiddleware, postDenunciar)
denunciaRouter.get('/publicacion/:id/comentario/:idComentario/denunciar', authMiddleware, getDenunciar)
denunciaRouter.post('/publicacion/:id/comentario/:idComentario/denunciar', authMiddleware, postDenunciar)


// Panel de administración: dos controles, estar logueado y ser admin
denunciaRouter.get('/admin/denuncias', authMiddleware, soloAdmin, listarDenuncias)
denunciaRouter.get('/admin/denuncias/:id', authMiddleware, soloAdmin, verDenuncia)
denunciaRouter.post('/admin/denuncias/:id/confirmar', authMiddleware, soloAdmin, confirmarDenuncia)
denunciaRouter.post('/admin/denuncias/:id/descartar', authMiddleware, soloAdmin, descartarDenuncia)
denunciaRouter.get('/admin/denunciados', authMiddleware, soloAdmin, listarDenunciados)
denunciaRouter.post('/admin/usuarios/:id/banear', authMiddleware, soloAdmin, banearUsuario)
denunciaRouter.post('/admin/usuarios/:id/quitar-baneo', authMiddleware, soloAdmin, quitarBaneo)

export default denunciaRouter