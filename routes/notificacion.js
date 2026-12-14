import { Router } from 'express'
import {
    listarNotificaciones, 
    abrirNotificacion, 
    marcarVista,
    marcarTodasVistas, 
    borrarNotificacion, 
    borrarVistas
} from '../controler/notificacion.js'
import { authMiddleware } from '../middleware/autentificacion.js'

const notificacionRouter = Router()

// Lista de notificaciones
notificacionRouter.get('/notificaciones', authMiddleware, listarNotificaciones)
// Acciones sobre todas
notificacionRouter.post('/notificaciones/marcar-todas', authMiddleware, marcarTodasVistas)
notificacionRouter.post('/notificaciones/borrar-vistas', authMiddleware, borrarVistas)
// Acciones sobre una
notificacionRouter.get('/notificaciones/:id/abrir', authMiddleware, abrirNotificacion)
notificacionRouter.post('/notificaciones/:id/vista', authMiddleware, marcarVista)
notificacionRouter.post('/notificaciones/:id/borrar', authMiddleware, borrarNotificacion)

export default notificacionRouter