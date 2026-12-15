import { Router } from 'express'
import {
    listarColecciones, 
    verColeccion, 
    getCrearColeccion, 
    postCrearColeccion,
    getEditarColeccion, 
    postEditarColeccion, 
    eliminarColeccion,
    getGuardar, 
    postGuardar, 
    quitarItem,
    toggleFavorito
} from '../controler/coleccion.js'
import { authMiddleware } from '../middleware/autentificacion.js'

const coleccionRouter = Router()

// Listas de colecciones (las propias, o las de otro usuario)
coleccionRouter.get('/colecciones', authMiddleware, listarColecciones)
// Crear
coleccionRouter.get('/colecciones/nueva', authMiddleware, getCrearColeccion)
coleccionRouter.post('/colecciones/nueva', authMiddleware, postCrearColeccion)
// Guardar una publicación o imagen en una colección
coleccionRouter.get('/coleccion/guardar/:tipo/:id', authMiddleware, getGuardar)
coleccionRouter.post('/coleccion/guardar/:tipo/:id', authMiddleware, postGuardar)
// Ver, editar y borrar una colección
coleccionRouter.get('/coleccion/:id', authMiddleware, verColeccion)
coleccionRouter.get('/coleccion/:id/editar', authMiddleware, getEditarColeccion)
coleccionRouter.post('/coleccion/:id/editar', authMiddleware, postEditarColeccion)
coleccionRouter.post('/coleccion/:id/eliminar', authMiddleware, eliminarColeccion)
// Sacar un elemento de la colección
coleccionRouter.post('/coleccion/:id/quitar/:tipo/:idItem', authMiddleware, quitarItem)
// Marcar o desmarcar una publicación como favorita
coleccionRouter.post('/publicacion/:id/favorito', authMiddleware, toggleFavorito)

export default coleccionRouter