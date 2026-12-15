import sequelize from '../modelos/config.js'
//IMPORT TABLAS DE MODELOS
import { Comentario } from '../modelos/tablas/Comentario.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { PublicacionComentario } from '../modelos/tablas/PublicacionComentarios.js'
import { Notificaciones } from '../modelos/tablas/Notificaciones.js'
import { Denuncia } from '../modelos/tablas/Denuncia.js'
//IMPORT SCRIPT DE UTILS
import { borrarComentarioCompleto } from '../utils/borrado.js'
import { tieneDenunciaActiva } from '../utils/denuncias.js'
import { notificar, nombreDe } from '../utils/notificaciones.js'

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

        // Avisa al autor del post (si el que comenta no es él mismo)
        if (publicacion.idUsuario !== idUsuario) {
            const actual = res.locals.currentUser
            await notificar({
                idUsuario: publicacion.idUsuario,
                tipo: 'Comentario',
                descripcion: `${nombreDe(actual)} comentó tu publicación "${publicacion.titulo}"`,
                enlace: `/publicacion/${idPublicacion}`,
                idPublicacion: publicacion.idPublicacion,
                idComentario: comentarioCreado.idComentario
            })
        }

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
        if (comentario && comentario.idUsuario === req.session.Usuario.id
            && !(await tieneDenunciaActiva('idComentario', comentario.idComentario))) {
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
    try {
        const comentario = await Comentario.findByPk(idComentario)
        const publicacion = await Publicacion.findByPk(id)

        // Permiso: autor del comentario o dueño del post
        const puedeBorrar = comentario && publicacion &&
            (comentario.idUsuario === idUsuario || publicacion.idUsuario === idUsuario)
        // Utiliza la siguiente funcion en Utils/Borrado
        if (puedeBorrar && !(await tieneDenunciaActiva('idComentario', comentario.idComentario))) {
            await borrarComentarioCompleto(comentario.idComentario)
        }
    } catch (error) {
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