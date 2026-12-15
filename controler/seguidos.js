import { Op } from 'sequelize'
import { Seguidores } from '../modelos/tablas/Seguidores.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Etiqueta } from '../modelos/tablas/Etiqueta.js'

// Muestra las publicaciones de los usuarios que sigo (TP sección 4)
export async function mostrarSeguidos(req, res) {
    try {
        const idUsuario = req.session.Usuario.id

        // 1) Busco a quién sigo: filas donde yo soy el seguidor
        const filas = await Seguidores.findAll({ where: { idUsuario } })
        const ids = filas.map(f => f.idUsuarioSeguido)

        // Si no sigo a nadie, muestro la vista vacía
        if (ids.length === 0) {
            return res.render('publicacion/seguidos', { Publicacion: [], sinSeguidos: true })
        }

        // 2) Publicaciones de esos usuarios, las más nuevas primero (sin las ocultas)
        const posts = await Publicacion.findAll({
            where: { idUsuario: { [Op.in]: ids }, oculto: false },
            include: [
                { model: Usuario, as: 'Autor' },
                { model: Imagen },
                { model: Etiqueta }
            ],
            order: [['createdAt', 'DESC']]
        })

        const lista = posts.map(p => {
            const json = p.toJSON()
            json.Imagens = json.Imagens.map(img => ({
                ...img,
                src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
            }))
            return json
        })

        res.render('publicacion/seguidos', { Publicacion: lista, sinSeguidos: false })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}