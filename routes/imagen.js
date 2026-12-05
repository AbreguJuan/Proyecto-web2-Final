import { Router } from 'express'
import { verImagen } from '../controler/imagen.js'
import { authMiddleware } from '../middleware/autentificacion.js'

const imagenRouter = Router()

// Ver una imagen sola
imagenRouter.get('/imagen/:id', authMiddleware, verImagen)

export default imagenRouter