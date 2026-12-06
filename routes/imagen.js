import { Router } from 'express'
import { verImagen,
    descargarImagen
 } from '../controler/imagen.js'
import { pedirDerechos } from '../controler/mensaje.js'
import { authMiddleware } from '../middleware/autentificacion.js'

const imagenRouter = Router()

// Ver una imagen sola
imagenRouter.get('/imagen/:id', authMiddleware, verImagen)
// Descargar una imagen (restringido si tiene copyright)
imagenRouter.get('/imagen/:id/descargar', authMiddleware, descargarImagen)
// Pedir los derechos de autor de una imagen protegida
imagenRouter.post('/imagen/:id/pedir-derechos', authMiddleware, pedirDerechos)

export default imagenRouter