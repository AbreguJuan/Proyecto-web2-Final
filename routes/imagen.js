import { Router } from 'express'
import { verImagen,
    descargarImagen
 } from '../controler/imagen.js'
 import { enviarOriginal } from '../controler/mensaje.js'
import { authMiddleware } from '../middleware/autentificacion.js'

const imagenRouter = Router()

// Ver una imagen sola
imagenRouter.get('/imagen/:id', authMiddleware, verImagen)
// Descargar una imagen (restringido si tiene copyright)
imagenRouter.get('/imagen/:id/descargar', authMiddleware, descargarImagen)
// El autor envía la original por mensaje
imagenRouter.post('/imagen/:id/enviar-original', authMiddleware, enviarOriginal)

export default imagenRouter