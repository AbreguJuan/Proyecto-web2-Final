import { Imagen } from '../modelos/tablas/Imagen.js'

// Muestra una imagen sola, sin la publicación
export async function verImagen(req, res) {
    try {
        const imagen = await Imagen.findByPk(req.params.id)

        // Si no existe, vuelve al listado
        if (!imagen) return res.redirect('/publicaciones')

        res.render('imagen/imagen', {
            Imagen: {
                titulo: imagen.titulo,
                // metadata guarda el tipo (data:image/png;base64), contenido el binario
                src: `${imagen.metadata},${Buffer.from(imagen.contenido).toString('base64')}`
            }
        })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}