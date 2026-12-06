import { Imagen } from '../modelos/tablas/Imagen.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Usuario } from '../modelos/tablas/Usuario.js'

// Muestra una imagen sola, con su autor y su estado de protección
export async function verImagen(req, res) {
    try {
        const imagen = await Imagen.findByPk(req.params.id, {
            attributes: { exclude: ['original'] }, // la original nunca viaja a la vista
            include: [{
                model: Publicacion,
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

        res.render('imagen/imagen', {
            Imagen: {
                idImagen: imagen.idImagen,
                titulo: imagen.titulo,
                src: `${imagen.metadata},${Buffer.from(imagen.contenido).toString('base64')}`,
                copyright: imagen.copyright
            },
            Autor: autor,
            // Para mostrar el botón de descarga correcto
            EsAutor: autor.username === res.locals.currentUser.username,
            idPublicacion: post.idPublicacion
        })
    } catch (error) {
        console.log(error)
        // Para mostrar un aviso si el envío de la original falló
        ErrorEnvio: req.query.error === '1',
        res.redirect('/publicaciones')
    }
}

// Descarga la imagen. Con copyright, solo el autor puede y recibe la original
export async function descargarImagen(req, res) {
    try {
        const imagen = await Imagen.findByPk(req.params.id, {
            include: [{
                model: Publicacion,
                include: [{ model: Usuario, as: 'Autor', required: true, attributes: ['username'] }]
            }]
        })

        const post = imagen && imagen.Publicacions[0]
        if (!post) return res.redirect('/publicaciones')

        const esAutor = post.Autor.username === res.locals.currentUser.username

        // Imagen con copyright y usuario que no es el autor: no se descarga
        if (imagen.copyright && !esAutor) {
            return res.redirect(`/imagen/${imagen.idImagen}`)
        }

        // El autor recibe la original sin marca (si existe); los demás, la versión visible
        const archivo = esAutor && imagen.original ? imagen.original : imagen.contenido
        res.attachment(imagen.titulo) // fuerza la descarga con el nombre original
        res.set('Content-Type', imagen.metadata.replace('data:', '').replace(';base64', ''))
        res.send(Buffer.from(archivo))
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}