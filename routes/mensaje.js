import { Router } from 'express'
import {
    listarConversaciones, 
    verConversacion, 
    enviarMensaje,
    editarMensaje, 
    borrarMensaje, 
    descargarOriginal
} from '../controler/mensaje.js'
import { authMiddleware } from '../middleware/autentificacion.js'

const mensajeRouter = Router()

// Lista de conversaciones
mensajeRouter.get('/mensajes', authMiddleware, listarConversaciones)
// Chat con un usuario y envío de mensajes
mensajeRouter.get('/mensajes/:username', authMiddleware, verConversacion)
mensajeRouter.post('/mensajes/:username', authMiddleware, enviarMensaje)
// Editar y borrar un mensaje propio
mensajeRouter.post('/mensajes/:username/:idMensaje/editar', authMiddleware, editarMensaje)
mensajeRouter.post('/mensajes/:username/:idMensaje/borrar', authMiddleware, borrarMensaje)
// Descargar la imagen original adjunta
mensajeRouter.get('/mensajes/:idMensaje/original', authMiddleware, descargarOriginal)

export default mensajeRouter