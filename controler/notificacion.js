import { Notificaciones } from '../modelos/tablas/Notificaciones.js'

// Lista las notificaciones del usuario, las más nuevas primero (hasta 100)
export async function listarNotificaciones(req, res) {
    try {
        const notificaciones = await Notificaciones.findAll({
            where: { idUsuario: res.locals.currentUser.id },
            order: [['createdAt', 'DESC']],
            limit: 100
        })
        res.render('notificacion/notificaciones', { Lista: notificaciones.map(n => n.toJSON()) })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Marca la notificación como vista y lleva al lugar del aviso
export async function abrirNotificacion(req, res) {
    try {
        // El idUsuario en el where asegura que solo se abran las propias
        const notificacion = await Notificaciones.findOne({
            where: { idNotificacion: req.params.id, idUsuario: res.locals.currentUser.id }
        })
        if (!notificacion) return res.redirect('/notificaciones')

        if (!notificacion.visto) await notificacion.update({ visto: true })

        // Solo se redirige a rutas internas del sitio
        const enlace = notificacion.enlace
        const esInterno = enlace && enlace.startsWith('/') && !enlace.startsWith('//')
        res.redirect(esInterno ? enlace : '/notificaciones')
    } catch (error) {
        console.log(error)
        res.redirect('/notificaciones')
    }
}

// Marca una notificación como vista
export async function marcarVista(req, res) {
    try {
        await Notificaciones.update(
            { visto: true },
            { where: { idNotificacion: req.params.id, idUsuario: res.locals.currentUser.id } }
        )
    } catch (error) {
        console.log(error)
    }
    res.redirect('/notificaciones')
}

// Marca todas las notificaciones del usuario como vistas
export async function marcarTodasVistas(req, res) {
    try {
        await Notificaciones.update(
            { visto: true },
            { where: { idUsuario: res.locals.currentUser.id, visto: false } }
        )
    } catch (error) {
        console.log(error)
    }
    res.redirect('/notificaciones')
}

// Borra una notificación (solo las propias)
export async function borrarNotificacion(req, res) {
    try {
        await Notificaciones.destroy({
            where: { idNotificacion: req.params.id, idUsuario: res.locals.currentUser.id }
        })
    } catch (error) {
        console.log(error)
    }
    res.redirect('/notificaciones')
}

// Borra todas las notificaciones ya vistas
export async function borrarVistas(req, res) {
    try {
        await Notificaciones.destroy({
            where: { idUsuario: res.locals.currentUser.id, visto: true }
        })
    } catch (error) {
        console.log(error)
    }
    res.redirect('/notificaciones')
}