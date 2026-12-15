import { Op } from 'sequelize'
import sequelize from '../modelos/config.js'
//IMPORT TABLAS DE MODELOS
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Etiqueta } from '../modelos/tablas/Etiqueta.js'
import { Comentario } from '../modelos/tablas/Comentario.js'
import { MeGusta } from '../modelos/tablas/MeGusta.js'
import { Valoracion } from '../modelos/tablas/Valoracion.js'
import { Seguidores } from '../modelos/tablas/Seguidores.js'
import { Notificaciones } from '../modelos/tablas/Notificaciones.js'
import { Denuncia } from '../modelos/tablas/Denuncia.js'
import { ImagenesPublicacion } from '../modelos/tablas/ImagenesPublicacion.js'
import { PublicacionEtiqueta } from '../modelos/tablas/PublicacionEtiqueta.js'
import { PublicacionComentario } from '../modelos/tablas/PublicacionComentarios.js'
import { ColeccionPublicaciones } from '../modelos/tablas/ColeccionPublicaciones.js'
import { Mensajes } from '../modelos/tablas/Mensajes.js'
import { Coleccion } from '../modelos/tablas/Coleccion.js'
//IMPORT SCRIPT DE UTILS
import { aplicarMarcaDeAgua } from '../utils/marcaAgua.js'
import { borrarPublicacionCompleta } from '../utils/borrado.js'
import { tieneDenunciaActiva } from '../utils/denuncias.js'
import { notificar, nombreDe } from '../utils/notificaciones.js'
import { esPublica } from '../utils/publico.js'

//Muestra la publicacion seleccionada (findOne)
export async function mostrarPublicacion(req, res) {
    try {
        const idPublicacion = req.params.id

        const publicacion = await Publicacion.findOne({
            where: { idPublicacion },
            include: [
                { model: Usuario, as: 'Autor', required: true }, // si el autor está borrado, el post no aparece
                { model: Imagen, attributes: { exclude: ['original'] } },
                { model: Etiqueta },
                {
                    model: Comentario,
                    where: { oculto: false },
                    required: false,
                    include: [{ model: Usuario, as: 'AutorDelComentario' }]
                },
                { model: Valoracion }
            ]
        })

        if (!publicacion) {
            return res.redirect('/publicacion')
        }

        // Me gustas por separado
        const meGustas = await MeGusta.findAll({
            where: { idPublicacion }
        })

        const publicacionJson = publicacion.toJSON()

        // Un visitante sin sesión solo puede ver publicaciones públicas
        if (!res.locals.currentUser && !esPublica(publicacionJson)) {
            return res.redirect('/ingresar')
        }

        publicacionJson.Imagens = publicacionJson.Imagens.map(img => ({
            ...img,
            src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
        }))

        // Solicitudes de derechos que hizo el usuario sobre las imágenes de este post
        const solicitudes = res.locals.currentUser && publicacionJson.Imagens.length
            ? await Mensajes.findAll({
                where: {
                    tipo: 'solicitud',
                    idUsuarioEmisor: res.locals.currentUser.id,
                    idImagen: publicacionJson.Imagens.map(img => img.idImagen),
                    estado: { [Op.in]: ['pendiente', 'cedida'] }
                },
                attributes: ['idImagen', 'estado']
            })
            : []
        // Cada imagen guarda el estado de su solicitud (undefined si no hay ninguna)
        publicacionJson.Imagens = publicacionJson.Imagens.map(img => ({
            ...img,
            solicitud: (solicitudes.find(s => s.idImagen === img.idImagen) || {}).estado
        }))

        // ¿La publicación está en los Favoritos del usuario? (para mostrar el botón ⭐ correcto)
        publicacionJson.esFavorita = false
        if (res.locals.currentUser) {
            const favoritos = await Coleccion.findOne({
                where: { idUsuario: res.locals.currentUser.id, nombre: 'Favoritos' }
            })
            if (favoritos) publicacionJson.esFavorita = await favoritos.hasPublicacion(publicacionJson.idPublicacion)
        }

        publicacionJson.MeGustas = meGustas


        res.render('publicacion/mostrarPublicacion', { Publicacion: publicacionJson })
    } catch (error) {
        console.log(error)
    }
}
//Muestra todas las publicaciones (findAll)
export async function mostrarPublicaciones(req, res) {
    try {
        const publicaciones = await Publicacion.findAll({
            where: { oculto: false }, // los posts ocultos por una denuncia no se muestran
            include: [
                { model: Usuario, as: 'Autor', required: true }, // si el autor está borrado, el post no aparece
                { model: Imagen, attributes: { exclude: ['original'] } },
                { model: Etiqueta },
                { model: Comentario, where: { oculto: false }, required: false }, // sin comentarios ocultos
                { model: Valoracion }
            ],
            order: [['createdAt', 'DESC']]
        })

        const publicacionesConImagenes = await Promise.all(publicaciones.map(async post => {
            const postJson = post.toJSON()
            postJson.Imagens = postJson.Imagens.map(img => ({
                ...img,
                src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
            }))
            // Me gustas por separado para cada publicacion
            postJson.MeGustas = await MeGusta.findAll({
                where: { idPublicacion: postJson.idPublicacion }
            })
            postJson.Valoraciones = await Valoracion.findAll({
                where: { idPublicacion: postJson.idPublicacion }
            })
            return postJson
        }))

        res.render('publicacion/publicaciones', { Publicacion: publicacionesConImagenes })
    } catch (error) {
        console.log(error)
    }
}

export async function getCrearPublicacion(req, res) {
    res.render('publicacion/crearPublicacion')
}
// Crea una publicación con sus imágenes (con marca de agua si el autor lo pide) y etiquetas
export const postCrearPublicacion = async (req, res) => {
    const { titulo, contenido, etiqueta } = req.body
    const idUsuario = req.session.Usuario.id
    const imagenes = req.body.imgs || []
    // Tipos de imagen sobre los que se puede grabar la marca de agua
    const TIPOS_VALIDOS = ['data:image/png;base64', 'data:image/jpeg;base64', 'data:image/webp;base64']
    const LICENCIAS = ['libre', 'marca', 'copyright']
    // Licencia de cada imagen; si llega algo raro, queda "libre"
    const licenciaDe = (img) => LICENCIAS.includes(img.licencia) ? img.licencia : 'libre'

    try {
        // Las imágenes protegidas tienen que ser de un tipo soportado
        if (imagenes.some(img => licenciaDe(img) !== 'libre' && !TIPOS_VALIDOS.includes(img.src.split(',')[0]))) {
            return res.redirect('/publicacion/crearPublicacion')
        }

        // PUBLICACION
        const post = await Publicacion.create({ titulo, contenido, idUsuario })

        // IMAGENES (cada una con su propia licencia)
        for (const img of imagenes) {
            const licencia = licenciaDe(img)
            // Marca de agua y copyright llevan marca: el copyright la obliga
            const protegida = licencia !== 'libre'
            const [tipo, base64] = img.src.split(',')
            const original = Buffer.from(base64, 'base64')
            // Con protección, lo que se muestra es la imagen con la marca grabada (texto fijo: © usuario)
            const visible = protegida
                ? await aplicarMarcaDeAgua(original, `© ${res.locals.currentUser.username}`)
                : original

            const imagenCreada = await Imagen.create({
                contenido: visible,
                original: protegida ? original : null, // la original solo se guarda si hay marca
                titulo: img.name,
                metadata: tipo,
                watermark: protegida,
                copyright: licencia === 'copyright'
            })
            // Llena la tabla relación ImagenesPublicacion
            await post.addImagen(imagenCreada)
        }

        // ETIQUETAS
        if (etiqueta) {
            // Separa por coma o espacio y elimina los vacíos
            const nombres = etiqueta.split(/[\s,]+/).filter(e => e !== '')
            for (const nombre of nombres) {
                // Si la etiqueta existe la usa, si no la crea
                const [etiquetaEncontrada] = await Etiqueta.findOrCreate({
                    where: { etiqueta: nombre.toLowerCase() }
                })
                await post.addEtiqueta(etiquetaEncontrada)
            }
        }

        res.redirect('/publicaciones')
    } catch (error) {
        console.log(error)
        res.redirect('/publicacion/crearPublicacion')
    }
}
// Buscador con filtros combinables.
export async function buscarPublicaciones(req, res) {
    // Filtros que llegan por la URL (?q=...&etiqueta=...); si no vienen quedan vacíos
    const {
        q = '', etiqueta = '', usuario = '',
        minVal = '', desde = '', hasta = '',
        licencia = 'todas', orden = 'recientes'
    } = req.query

    try {
        const where = { oculto: false }

        // Texto: busca en el título o en la descripción
        if (q.trim()) {
            where[Op.or] = [
                { titulo: { [Op.iLike]: `%${q.trim()}%` } },
                { contenido: { [Op.iLike]: `%${q.trim()}%` } }
            ]
        }

        // Rango de fechas (el "hasta" incluye todo ese día)
        if (desde || hasta) {
            where.createdAt = {}
            if (desde) where.createdAt[Op.gte] = new Date(`${desde}T00:00:00`)
            if (hasta) where.createdAt[Op.lte] = new Date(`${hasta}T23:59:59`)
        }

        // Usuario: si se pidió, el join con el autor pasa a filtrar
        const incluirAutor = { model: Usuario, as: 'Autor', required: true }
        if (usuario.trim()) {
            incluirAutor.where = { username: { [Op.iLike]: `%${usuario.trim()}%` } }
        }

        const publicaciones = await Publicacion.findAll({
            where,
            include: [
                incluirAutor,
                { model: Imagen, attributes: { exclude: ['original'] } },
                { model: Etiqueta },
                { model: Comentario, where: { oculto: false }, required: false },
                { model: Valoracion }
            ],
            order: [['createdAt', 'DESC']]
        })

        let lista = publicaciones.map(post => post.toJSON())

        // Etiqueta: la publicación debe tener alguna etiqueta que coincida
        if (etiqueta.trim()) {
            const buscada = etiqueta.trim().toLowerCase()
            lista = lista.filter(p => (p.Etiqueta || []).some(e => e.etiqueta.includes(buscada)))
        }

        // Promedio de cada publicación (se guarda en el objeto para usarlo abajo y en la vista)
        lista.forEach(p => {
            const vals = p.Valoracions || []
            p.cantidadVotos = vals.length
            p.promedio = vals.length ? vals.reduce((a, v) => a + v.puntuacion, 0) / vals.length : 0
        })

        // Valoración mínima
        if (minVal) lista = lista.filter(p => p.promedio >= Number(minVal))

        // Licencia: "copyright" si alguna imagen está protegida, "libre" si ninguna
        if (licencia === 'copyright') lista = lista.filter(p => p.Imagens.some(i => i.copyright))
        if (licencia === 'libre') lista = lista.filter(p => !p.Imagens.some(i => i.copyright))

        // Orden (el de "recientes")
        if (orden === 'antiguas') lista.reverse()
        if (orden === 'mejor') lista.sort((a, b) => b.promedio - a.promedio || b.cantidadVotos - a.cantidadVotos)
        if (orden === 'votadas') lista.sort((a, b) => b.cantidadVotos - a.cantidadVotos)

        // Imágenes a base64
        lista.forEach(p => {
            p.Imagens = p.Imagens.map(img => ({
                ...img,
                src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
            }))
        })

        // "filtros" se manda a la vista para que el formulario recuerde lo que se escribió
        res.render('publicacion/publicaciones', {
            Publicacion: lista,
            filtros: { q, etiqueta, usuario, minVal, desde, hasta, licencia, orden },
            buscando: true
        })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}
// Valorar una publicación de 1 a 5 estrellas. Solo se puede UNA vez y no se puede cambiar (TP)
export async function postValoracion(req, res) {
    const idPublicacion = req.params.id
    const idUsuario = req.session.Usuario.id
    const puntuacionInt = parseInt(req.body.puntuacion) // viene como texto, lo paso a número

    try {
        const publicacion = await Publicacion.findByPk(idPublicacion)
        if (!publicacion) {
            return res.redirect('/publicaciones')
        }

        // Validación en el servidor: tiene que ser un entero entre 1 y 5
        if (!Number.isInteger(puntuacionInt) || puntuacionInt < 1 || puntuacionInt > 5) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }

        // El autor no puede valorar su propia publicación
        if (publicacion.idUsuario === idUsuario) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }

        // Si ya valoró, no se hace nada: el voto es definitivo
        const yaVoto = await Valoracion.findOne({ where: { idPublicacion, idUsuario } })
        if (yaVoto) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }

        // Primera vez: guarda el voto y avisa al autor
        await Valoracion.create({ idPublicacion, idUsuario, puntuacion: puntuacionInt })
        const actual = res.locals.currentUser
        await notificar({
            idUsuario: publicacion.idUsuario,
            tipo: 'Valoración',
            descripcion: `${nombreDe(actual)} valoró tu publicación "${publicacion.titulo}" con ${puntuacionInt} ⭐`,
            enlace: `/publicacion/${idPublicacion}`,
            idPublicacion: publicacion.idPublicacion
        })

        res.redirect(`/publicacion/${idPublicacion}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/publicacion/${idPublicacion}`)
    }
}
// Muestra el formulario de edición (UPDATE)
export async function getEditarPublicacion(req, res) {
    try {
        const idPublicacion = req.params.id
        const publicacion = await Publicacion.findByPk(idPublicacion)

        if (!publicacion) return res.redirect('/publicaciones')

        // Solo el autor puede editar
        if (publicacion.idUsuario !== req.session.Usuario.id) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }
        // Llama a la funcion tieneDenunciaActiva en Utils
        if (await tieneDenunciaActiva('idPublicacion', idPublicacion)) return res.redirect(`/publicacion/${idPublicacion}`)

        res.render('publicacion/editarPublicacion', { Publicacion: publicacion.toJSON() })
    } catch (error) {
        console.log(error)
    }
}
// Procesa el formulario de edición (UPDATE)
export async function putEditarPublicacion(req, res) {
    try {
        const idPublicacion = req.params.id
        const { titulo, contenido } = req.body

        const publicacion = await Publicacion.findByPk(idPublicacion)

        if (!publicacion) return res.redirect('/publicaciones')

        // Solo el autor puede editar
        if (publicacion.idUsuario !== req.session.Usuario.id) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }

        // Llama a la funciona tieneDenunciaActiva de Utils
        if (await tieneDenunciaActiva('idPublicacion', idPublicacion)) return res.redirect(`/publicacion/${idPublicacion}`)

        await publicacion.update({ titulo, contenido })

        res.redirect(`/publicacion/${idPublicacion}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/publicacion/${idPublicacion}`)
    }
}
// Borra una publicación (solo el autor puede)
export async function deletePublicacion(req, res) {
    try {
        const publicacion = await Publicacion.findByPk(req.params.id, { attributes: ['idPublicacion', 'idUsuario'] })

        // Solo el autor borra su publicación
        if (publicacion && publicacion.idUsuario === req.session.Usuario.id
            && !(await tieneDenunciaActiva('idPublicacion', publicacion.idPublicacion))) {
            // Utiliza la siguiente funcion en Utils/Borrado
            await borrarPublicacionCompleta(publicacion.idPublicacion)
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect('/publicaciones')
}

// Lista todas las etiquetas con la cantidad de publicaciones que usan cada una
export async function listarEtiquetas(req, res) {
    try {
        const etiquetas = await Etiqueta.findAll({
            // Solo trae los ids de las publicaciones, para poder contarlas y que no esten ocultos.
            include: [{ model: Publicacion, attributes: ['idPublicacion'], through: { attributes: [] }, where: { oculto: false }, required: false }],
            order: [['etiqueta', 'ASC']]
        })

        const lista = etiquetas
            .map(e => {
                const json = e.toJSON()
                return { etiqueta: json.etiqueta, cantidad: json.Publicacions.length }
            })
            // Las etiquetas de posts borrados quedan en la tabla, acá se ocultan
            .filter(e => e.cantidad > 0)

        res.render('publicacion/etiquetas', { Etiquetas: lista })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Muestra solo las publicaciones que tienen exactamente la etiqueta elegida
export async function publicacionesPorEtiqueta(req, res) {
    try {
        const nombre = req.params.nombre.toLowerCase()

        // Paso 1: busca los ids de las publicaciones que tienen esa etiqueta
        const conEtiqueta = await Publicacion.findAll({
            attributes: ['idPublicacion'],
            include: [{ model: Etiqueta, where: { etiqueta: nombre }, attributes: [], through: { attributes: [] } }]
        })
        const ids = conEtiqueta.map(p => p.idPublicacion)

        // Si ninguna publicación tiene la etiqueta, muestra el mensaje de "no se encontraron"
        if (ids.length === 0) {
            return res.render('publicacion/publicaciones', { Publicacion: [] })
        }

        // Paso 2: trae esas publicaciones completas (así muestran todas sus etiquetas, no solo la elegida)
        const publicaciones = await Publicacion.findAll({
            where: { idPublicacion: ids, oculto: false },
            include: [
                { model: Usuario, as: 'Autor', required: true }, // oculta posts de usuarios borrados
                { model: Imagen, attributes: { exclude: ['original'] } },
                { model: Etiqueta },
                { model: Comentario, where: { oculto: false }, required: false },
                { model: Valoracion }
            ],
            order: [['createdAt', 'DESC']]
        })

        // Convierte las imágenes guardadas en binario a base64 para mostrarlas
        const lista = publicaciones.map(post => {
            const postJson = post.toJSON()
            postJson.Imagens = postJson.Imagens.map(img => ({
                ...img,
                src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
            }))
            return postJson
        })

        res.render('publicacion/publicaciones', { Publicacion: lista })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}