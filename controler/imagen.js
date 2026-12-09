import { Op } from 'sequelize'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Mensajes } from '../modelos/tablas/Mensajes.js'

// Muestra una imagen sola, con su autor y su estado de protección
export async function verImagen(req, res) {
    try {
        const imagen = await Imagen.findByPk(req.params.id, {
            attributes: { exclude: ['original'] }, // la original nunca viaja a la vista
            include: [{
                model: Publicacion,
                where: { oculto: false },
                include: [{
                    model: Usuario,
                    as: 'Autor',
                    required: true,
                    attributes: ['username', 'firstName', 'avatar', 'avatarTipo']
                }]
            }]
        })

        const post = imagen && imagen.Publicacions[0]
        if (!post) return res.redirect('/publicaciones')

        const autor = post.Autor.toJSON()
        if (autor.avatar && autor.avatarTipo) {
            autor.avatarSrc = `${autor.avatarTipo},${Buffer.from(autor.avatar).toString('base64')}`
        }
        delete autor.avatar

        // Estado de mi solicitud de derechos sobre esta imagen, si la hice
        const solicitud = await Mensajes.findOne({
            where: {
                tipo: 'solicitud',
                idUsuarioEmisor: res.locals.currentUser.id,
                idImagen: imagen.idImagen,
                estado: { [Op.in]: ['pendiente', 'cedida'] }
            },
            attributes: ['estado']
        })

        res.render('imagen/imagen', {
            Imagen: {
                idImagen: imagen.idImagen,
                titulo: imagen.titulo,
                src: `${imagen.metadata},${Buffer.from(imagen.contenido).toString('base64')}`,
                copyright: imagen.copyright,
                watermark: imagen.watermark
            },
            Solicitud: solicitud ? solicitud.estado : null,
            Autor: autor,
            // Para mostrar el botón de descarga correcto
            EsAutor: autor.username === res.locals.currentUser.username,
            idPublicacion: post.idPublicacion
        })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Descarga la imagen. Con copyright, solo el autor puede y recibe la original
export async function descargarImagen(req, res) {
    try {
        const imagen = await Imagen.findByPk(req.params.id, {
            include: [{
                model: Publicacion,
                where: { oculto: false },
                include: [{ model: Usuario, as: 'Autor', required: true, attributes: ['username'] }]
            }]
        })

        const post = imagen && imagen.Publicacions[0]
        if (!post) return res.redirect('/publicaciones')

        const esAutor = post.Autor.username === res.locals.currentUser.username

        // ¿El autor le cedió los derechos a este usuario?
        const cedida = await Mensajes.findOne({
            where: {
                tipo: 'solicitud',
                estado: 'cedida',
                idImagen: imagen.idImagen,
                idUsuarioEmisor: res.locals.currentUser.id
            }
        })
        const puedeOriginal = esAutor || Boolean(cedida)

        // Imagen con copyright y usuario sin derechos: no se descarga
        if (imagen.copyright && !puedeOriginal) {
            return res.redirect(`/imagen/${imagen.idImagen}`)
        }

        // Con derechos recibe la original sin marca (si existe); los demás, la versión visible
        const archivo = puedeOriginal && imagen.original ? imagen.original : imagen.contenido

        res.attachment(imagen.titulo) // fuerza la descarga con el nombre original
        res.set('Content-Type', imagen.metadata.replace('data:', '').replace(';base64', ''))
        res.send(Buffer.from(archivo))
        
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}