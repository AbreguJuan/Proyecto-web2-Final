import { Notificaciones } from '../modelos/tablas/Notificaciones.js'

// Nombre con el que se muestra a un usuario en los avisos
export function nombreDe(usuario) {
    return usuario.firstName || usuario.username
}

// Crea una notificación. Nunca lanza error: si falla, no debe romper la acción principal
export async function notificar({ idUsuario, descripcion, tipo = 'General', enlace = null, idPublicacion = null, idComentario = null }) {    try {
        if (!idUsuario) return

        // Si ya hay una igual sin ver, no se repite (evita spam de mensajes o de seguir y dejar de seguir)
        const repetida = await Notificaciones.findOne({
            where: { idUsuario, descripcion, enlace, visto: false },
            attributes: ['idNotificacion']
        })
        if (repetida) return

        await Notificaciones.create({ idUsuario, descripcion, tipo, enlace, idPublicacion, idComentario })    } catch (error) {
        console.log('No se pudo crear la notificación:', error)
    }
}