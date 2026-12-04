import sequelize from '../modelos/config.js'
import { Comentario } from '../modelos/tablas/Comentario.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { PublicacionComentario } from '../modelos/tablas/PublicacionComentarios.js'
import { Notificaciones } from '../modelos/tablas/Notificaciones.js'
import { Denuncia } from '../modelos/tablas/Denuncia.js'
import publicacionRouter from '../routes/publicacion.js'

// Crea un comentario nuevo y lo vincula a la publicación
export async function postPublicarComentario(req, res) {
    const idPublicacion = req.params.id
    const idUsuario = req.session.Usuario.id
    const { comentario } = req.body

    try {
        // Primero busco la publicación, antes de crear nada
        const publicacion = await Publicacion.findByPk(idPublicacion)

        if (!publicacion) {
            return res.redirect('/publicaciones')
        }

        // Si los comentarios están cerrados, corto acá sin crear el comentario
        if (publicacion.comentariosCerrados) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }

        const comentarioCreado = await Comentario.create({ comentario, idUsuario })

        // Vincula el comentario con la publicación (tabla intermedia)
        await publicacion.addComentario(comentarioCreado)

        res.redirect(`/publicacion/${idPublicacion}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/publicacion/${idPublicacion}`)
    }
}

// Edita un comentario (solo su autor)
export async function editarComentario(req, res) {
    const { id, idComentario } = req.params
    try {
        const comentario = await Comentario.findByPk(idComentario)

        // Solo el autor del comentario puede editarlo
        if (comentario && comentario.idUsuario === req.session.Usuario.id) {
            await comentario.update({ comentario: req.body.comentario })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/publicacion/${id}`)
}

// Borra un comentario (su autor o el dueño de la publicación)
export async function borrarComentario(req, res) {
    const { id, idComentario } = req.params
    const idUsuario = req.session.Usuario.id
    // Transacción: se borra todo o nada
    const t = await sequelize.transaction()

    try {
        const comentario = await Comentario.findByPk(idComentario, { transaction: t })
        const publicacion = await Publicacion.findByPk(id, { transaction: t })

        // Permiso: autor del comentario o dueño del post
        const puedeBorrar = comentario && publicacion &&
            (comentario.idUsuario === idUsuario || publicacion.idUsuario === idUsuario)

        if (!puedeBorrar) {
            await t.rollback()
            return res.redirect(`/publicacion/${id}`)
        }

        // Primero lo que apunta al comentario, después el comentario
        await PublicacionComentario.destroy({ where: { idComentario }, transaction: t })
        await Notificaciones.destroy({ where: { idComentario }, transaction: t })
        await Denuncia.destroy({ where: { idComentario }, transaction: t })
        await comentario.destroy({ transaction: t })

        await t.commit()
    } catch (error) {
        await t.rollback()
        console.log(error)
    }
    res.redirect(`/publicacion/${id}`)
}

// Abre o cierra los comentarios de un post (solo el dueño)
export async function toggleComentarios(req, res) {
    const { id } = req.params
    try {
        const publicacion = await Publicacion.findByPk(id)

        if (publicacion && publicacion.idUsuario === req.session.Usuario.id) {
            // Invierte el valor actual: true pasa a false y viceversa
            await publicacion.update({ comentariosCerrados: !publicacion.comentariosCerrados })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/publicacion/${id}`)
}