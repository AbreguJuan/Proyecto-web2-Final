import { Usuario } from "../modelos/tablas/Usuario.js"
import { Notificaciones } from '../modelos/tablas/Notificaciones.js'

export async function authMiddleware(req, res, next) {
    console.log('authMiddleware:', req.method, req.path)
    const user = req.session.Usuario; //Usuario de la sesion solo contiene id
    if (!user) {
        return res.redirect('/ingresar')
    }

    try {
        const usuarioEncontrado = await Usuario.findByPk(Number(user.id), {
            attributes: ['idUsuario', 'username', 'firstName', 'lastName', 'esAdmin'],
        })

        if (!usuarioEncontrado) {
            return res.redirect('/ingresar')
        }

        res.locals.currentUser = {
            id: usuarioEncontrado.idUsuario,
            username: usuarioEncontrado.username,
            firstName: usuarioEncontrado.firstName,
            lastName: usuarioEncontrado.lastName,
            esAdmin: usuarioEncontrado.esAdmin
        }

        // Cantidad de notificaciones sin ver, para el contador del menú
        res.locals.noVistas = await Notificaciones.count({
            where: { idUsuario: usuarioEncontrado.idUsuario, visto: false }
        })

    } catch (error) {
        console.error('error al autenticar usuario: ', error)
        return res.redirect('/ingresar')
    }

    next()
}

// Deja pasar solo a administradores (se usa después de authMiddleware)
export function soloAdmin(req, res, next) {
    if (!res.locals.currentUser || !res.locals.currentUser.esAdmin) {
        return res.redirect('/publicaciones')
    }
    next()
}

// Igual que authMiddleware, pero si no hay sesión deja pasar como visitante en vez de redirigir
export async function authOpcional(req, res, next) {
    try {
        const sesion = req.session.Usuario
        if (sesion) {
            const usuario = await Usuario.findByPk(Number(sesion.id), {
                attributes: ['idUsuario', 'username', 'firstName', 'lastName', 'esAdmin']
            })
            // Si la cuenta ya no existe (borrada o baneada), se la trata como visitante
            if (usuario) {
                res.locals.currentUser = {
                    id: usuario.idUsuario,
                    username: usuario.username,
                    firstName: usuario.firstName,
                    lastName: usuario.lastName,
                    esAdmin: usuario.esAdmin
                }
                // Contador de notificaciones sin ver, para el menú
                res.locals.noVistas = await Notificaciones.count({
                    where: { idUsuario: usuario.idUsuario, visto: false }
                })
            }
        }
    } catch (error) {
        // Ante un error sigue como visitante: estas páginas no exigen sesión
        console.log('Error en authOpcional:', error)
    }
    next()
}