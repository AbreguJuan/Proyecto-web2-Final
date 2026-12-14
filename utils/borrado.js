import { Op } from 'sequelize'
import sequelize from '../modelos/config.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Comentario } from '../modelos/tablas/Comentario.js'
import { Mensajes } from '../modelos/tablas/Mensajes.js'
import { Notificaciones } from '../modelos/tablas/Notificaciones.js'
import { Denuncia } from '../modelos/tablas/Denuncia.js'
import { MeGusta } from '../modelos/tablas/MeGusta.js'
import { Valoracion } from '../modelos/tablas/Valoracion.js'
import { ImagenesPublicacion } from '../modelos/tablas/ImagenesPublicacion.js'
import { PublicacionEtiqueta } from '../modelos/tablas/PublicacionEtiqueta.js'
import { PublicacionComentario } from '../modelos/tablas/PublicacionComentarios.js'
import { ColeccionPublicaciones } from '../modelos/tablas/ColeccionPublicaciones.js'
import ColeccionImagenes from '../modelos/tablas/ColeccionImagen.js'

// Borra una publicación de verdad y todo lo que depende de ella. Devuelve false si no existe
export async function borrarPublicacionCompleta(idPublicacion) {
    // La transacción hace que se borre todo o nada: si algo falla, se deshace
    const t = await sequelize.transaction()
    try {
        // Solo se piden los ids de imágenes y comentarios (no el binario de las imágenes)
        const publicacion = await Publicacion.findByPk(idPublicacion, {
            include: [
                { model: Imagen, attributes: ['idImagen'] },
                { model: Comentario, attributes: ['idComentario'] }
            ],
            transaction: t
        })
        if (!publicacion) {
            await t.rollback()
            return false
        }

        // Guardo los ids ahora, porque después de borrar las relaciones ya no los puedo consultar
        const idsImagenes = publicacion.Imagens.map(img => img.idImagen)
        const idsComentarios = publicacion.Comentarios.map(com => com.idComentario)

        // 1. Registros que apuntan a la publicación o a sus comentarios
        await Notificaciones.destroy({ where: { [Op.or]: [{ idPublicacion }, { idComentario: idsComentarios }] }, transaction: t })
        await Denuncia.destroy({ where: { [Op.or]: [{ idPublicacion }, { idComentario: idsComentarios }] }, transaction: t })
        await Valoracion.destroy({ where: { idPublicacion }, transaction: t })
        await MeGusta.destroy({ where: { idPublicacion }, transaction: t })
        // Los mensajes que tenían una de estas imágenes quedan, pero sin el adjunto
        await Mensajes.update({ idImagen: null }, { where: { idImagen: idsImagenes }, transaction: t })

        // 2. Tablas intermedias (las etiquetas no se borran, las comparten otros posts)
        await ImagenesPublicacion.destroy({ where: { idPublicacion }, transaction: t })
        await PublicacionEtiqueta.destroy({ where: { idPublicacion }, transaction: t })
        await PublicacionComentario.destroy({ where: { idPublicacion }, transaction: t })
        await ColeccionPublicaciones.destroy({ where: { idPublicacion }, transaction: t })
        // Imágenes guardadas en colecciones: se sacan antes de borrar la imagen
        await ColeccionImagenes.destroy({ where: { idImagen: idsImagenes }, transaction: t })

        // 3. Comentarios e imágenes del post, y por último la publicación
        await Comentario.destroy({ where: { idComentario: idsComentarios }, transaction: t })
        await Imagen.destroy({ where: { idImagen: idsImagenes }, transaction: t })
        await publicacion.destroy({ transaction: t })

        await t.commit()
        return true
    } catch (error) {
        await t.rollback()
        throw error // el que la llamó decide qué mostrar
    }
}

// Borra un comentario de verdad con lo que depende de él. Devuelve false si no existe
export async function borrarComentarioCompleto(idComentario) {
    const t = await sequelize.transaction()
    try {
        const comentario = await Comentario.findByPk(idComentario, { transaction: t })
        if (!comentario) {
            await t.rollback()
            return false
        }

        // Primero lo que apunta al comentario, después el comentario
        await PublicacionComentario.destroy({ where: { idComentario }, transaction: t })
        await Notificaciones.destroy({ where: { idComentario }, transaction: t })
        await Denuncia.destroy({ where: { idComentario }, transaction: t })
        await comentario.destroy({ transaction: t })

        await t.commit()
        return true
    } catch (error) {
        await t.rollback()
        throw error
    }
}