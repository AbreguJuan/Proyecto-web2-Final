import { Router } from "express"
import { 
    mostrarUsuarios, 
    perfilUsuario, 
    seguirUsuario,
    mostrarSeguidores,
    mostrarSiguiendo,
    getEditarUsuario,
    postEditarUsuario,
    listarUsuarios,
    deleteUsuario
} from "../controler/usuario.js"
import { authMiddleware } from '../middleware/autentificacion.js'

const usuarioRouter = Router()

//Usuario
usuarioRouter.get('/usuario', authMiddleware, mostrarUsuarios)

usuarioRouter.get('/usuario/:username', authMiddleware, perfilUsuario)

usuarioRouter.post('/usuario/:username/:id/seguir', authMiddleware, seguirUsuario)

usuarioRouter.get('/usuario/:username/seguidores', authMiddleware, mostrarSeguidores)

usuarioRouter.get('/usuario/:username/siguiendo', authMiddleware, mostrarSiguiendo)
// Editar perfil (solo el dueño)
usuarioRouter.get('/usuario/:username/editar', authMiddleware, getEditarUsuario)
usuarioRouter.post('/usuario/:username/editar', authMiddleware, postEditarUsuario)
// Lista de todos los usuarios
usuarioRouter.get('/usuarios', authMiddleware, listarUsuarios)
// Borrar la propia cuenta
usuarioRouter.post('/usuario/:username/eliminar', authMiddleware, deleteUsuario)

export default usuarioRouter