import { Router } from 'express'
import { verImagen,
    descargarImagen
 } from '../controler/imagen.js'
import { authMiddleware } from '../middleware/autentificacion.js'

const imagenRouter = Router()

// Ver una imagen sola
imagenRouter.get('/imagen/:id', authMiddleware, verImagen)
// Descargar una imagen (restringido si tiene copyright)
imagenRouter.get('/imagen/:id/descargar', authMiddleware, descargarImagen)

export default imagenRouter