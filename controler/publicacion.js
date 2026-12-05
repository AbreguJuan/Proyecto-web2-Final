import { Usuario } from '../modelos/tablas/Usuario.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Etiqueta } from '../modelos/tablas/Etiqueta.js'
import { Comentario } from '../modelos/tablas/Comentario.js'
import { MeGusta } from '../modelos/tablas/MeGusta.js'
import { Valoracion } from '../modelos/tablas/Valoracion.js'
import { Seguidores } from '../modelos/tablas/Seguidores.js'
import usuarioRouter from '../routes/usuario.js'
import sequelize from '../modelos/config.js'
import { Notificaciones } from '../modelos/tablas/Notificaciones.js'
import { Denuncia } from '../modelos/tablas/Denuncia.js'
import { ImagenesPublicacion } from '../modelos/tablas/ImagenesPublicacion.js'
import { PublicacionEtiqueta } from '../modelos/tablas/PublicacionEtiqueta.js'
import { PublicacionComentario } from '../modelos/tablas/PublicacionComentarios.js'
import { ColeccionPublicaciones } from '../modelos/tablas/ColeccionPublicaciones.js'
import { Op } from 'sequelize'
//Muestra la publicacion seleccionada (findOne)
export async function mostrarPublicacion(req, res) {
    try {
        const idPublicacion = req.params.id

        const publicacion = await Publicacion.findOne({
            where: { idPublicacion },
            include: [
                { model: Usuario, as: 'Autor', required: true }, // si el autor está borrado, el post no aparece
                { model: Imagen },
                { model: Etiqueta },
                {
                    model: Comentario,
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
        publicacionJson.Imagens = publicacionJson.Imagens.map(img => ({
            ...img,
            src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
        }))
        publicacionJson.MeGustas = meGustas

        console.log('IDPUBLICACION:', publicacionJson.idPublicacion)

        res.render('publicacion/mostrarPublicacion', { Publicacion: publicacionJson })
    } catch (error) {
        console.log(error)
    }
}
//Muestra todas las publicaciones (findAll)
export async function mostrarPublicaciones(req, res) {
    try {
        const publicaciones = await Publicacion.findAll({
            include: [
                { model: Usuario, as: 'Autor', required: true }, // si el autor está borrado, el post no aparece
                { model: Imagen },
                { model: Etiqueta },
                { model: Comentario },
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
//Crea una nueva publicacion (POST)
export const postCrearPublicaion = async (req, res) => {
    const { titulo, contenido, img, etiqueta } = req.body;
    //Datos para obtener al usuario y mandarlo al pug
    const idUsuario = req.session.Usuario.id
    try {
        //PUBLICACION
        const post = await Publicacion.create({
            titulo,
            contenido,
            idUsuario
        })
        //IMAGEN
        if (req.body.imgs) {
            const imagenes = req.body.imgs
            for (const img of imagenes) {
                const textBase64 = img.src
                const arregloBase64 = textBase64.split(',')
                const imgBuffer = Buffer.from(arregloBase64[1], 'base64')
                const ImagenCreada = await Imagen.create({
                    contenido: imgBuffer,
                    titulo: img.name, // el nombre de cada imagen, no el de la primera
                    metadata: arregloBase64[0]
                })
                //Llena la tabla relacion de imagenesPublicacion
                await post.addImagen(ImagenCreada)
            }
        }
        // ETIQUETAS
        if (etiqueta) {
            // Separar por coma o espacio
            const nombresEtiquetas = etiqueta
                .split(/[\s,]+/)        // separa por espacio o coma
                .filter(e => e !== '')  // elimina strings vacíos

            for (const nombre of nombresEtiquetas) {
                // Si existe la usa, si no la crea
                const [etiquetaEncontrada] = await Etiqueta.findOrCreate({
                    where: { etiqueta: nombre.toLowerCase() }
                })
                await post.addEtiqueta(etiquetaEncontrada)
            }
        }
        //Si todo anda bien, me redirige al menu
        res.redirect('/publicaciones')
        //Sino entra al catch
    } catch (error) {
        console.log('ERROR COMPLETO: ', error)
        res.redirect('/publicacion/crearPublicacion')
    }
}
//Busca Publicaciones por etiqueta o Usuario (findAll)
export async function buscarPublicaciones(req, res) {
    const { buscar } = req.query
    try {
        // Descarta los posts cuyo autor fue borrado
        const visibles = publicaciones.filter(post => post.Autor)

        const publicaciones = await Publicacion.findAll({
            include: [
                { model: Usuario, as: 'Autor', required: false },
                { model: Imagen },
                { model: Etiqueta, required: false },
                { model: Comentario },
                { model: Valoracion }
            ],
            where: {
                [Op.or]: [
                    { '$Autor.username$': { [Op.iLike]: `%${buscar}%` } },
                    { '$Etiqueta.etiqueta$': { [Op.iLike]: `%${buscar}%` } }
                ]
            },
            order: [['createdAt', 'DESC']]
        })
        const publicacionesConImagenes = publicaciones.length > 0
            ? await Promise.all(publicaciones.map(async post => {
                const postJson = post.toJSON()
                postJson.Imagens = postJson.Imagens.map(img => ({
                    ...img,
                    src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
                }))
                postJson.Valoracions = await Valoracion.findAll({
                    where: { idPublicacion: postJson.idPublicacion }
                })
                return postJson
            }))
            : []
        res.render('publicacion/publicaciones', { Publicacion: publicacionesConImagenes })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}
//Dar Me Gusta a una publicacion
export async function postMeGusta(req, res) {
    console.log('entró a postMeGusta, id:', req.params.id)
    console.log('session:', req.session.Usuario)
    const idPublicacion = req.params.id
    const idUsuario = req.session.Usuario.id

    try {
        const publicacion = await Publicacion.findByPk(idPublicacion)

        if (!publicacion) {
            return res.redirect('/publicacion')
        }

        // No puede darse me gusta a su propia publicacion
        if (publicacion.idUsuario === idUsuario) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }

        // Verificar si ya le dio me gusta
        const meGustaExistente = await MeGusta.findOne({
            where: { idPublicacion, idUsuario }
        })

        if (meGustaExistente) {
            // Si ya existe lo elimina
            await meGustaExistente.destroy()
        } else {
            // Si no existe lo crea
            await MeGusta.create({ idPublicacion, idUsuario })
        }

        res.redirect(`/publicacion/${idPublicacion}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/publicacion/${idPublicacion}`)
    }
}
//Dejar una valorizacion a la publicacion de 1 a 5 estrellas
export async function postValoracion(req, res) {
    console.log('PARAMS:', req.params)
    console.log('ID:', req.params.id)
    const idPublicacion = req.params.id
    const idUsuario = req.session.Usuario.id
    const { puntuacion } = req.body
    const puntuacionInt = parseInt(puntuacion) //Lo convierto a numero

    try {
        const publicacion = await Publicacion.findByPk(idPublicacion)

        if (!publicacion) {
            return res.redirect('/publicacion')
        }

        // No puede valorar su propia publicacion
        if (publicacion.idUsuario === idUsuario) {
            return res.redirect(`/publicacion/${idPublicacion}`)
        }

        // Verificar si ya valoró
        const valoracionExistente = await Valoracion.findOne({
            where: { idPublicacion, idUsuario }
        })

        if (valoracionExistente) {
            // Si ya valoró, actualiza la puntuacion
            await valoracionExistente.update({ puntuacion: puntuacionInt })
        } else {
            // Si no valoró, crea la valoracion
            await Valoracion.create({ idPublicacion, idUsuario, puntuacion: puntuacionInt })
        }
        console.log('IDPUBLICACION:', publicacionJson.idPublicacion)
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

        await publicacion.update({ titulo, contenido })

        res.redirect(`/publicacion/${idPublicacion}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/publicacion/${idPublicacion}`)
    }
}
// Borra una publicación de verdad y todo lo que depende de ella (solo el autor puede)
export async function deletePublicacion(req, res) {
    const idPublicacion = req.params.id
    const idUsuario = req.session.Usuario.id
    // La transacción hace que se borre todo o nada: si algo falla, se deshace
    const t = await sequelize.transaction()

    try {
        const publicacion = await Publicacion.findByPk(idPublicacion, {
            include: [{ model: Imagen }, { model: Comentario }],
            transaction: t
        })

        // Si no existe o el usuario no es el autor, no borra nada
        if (!publicacion || publicacion.idUsuario !== idUsuario) {
            await t.rollback()
            return res.redirect('/publicaciones')
        }

        // Guardo los ids ahora, porque después de borrar las relaciones ya no los puedo consultar
        const idsImagenes = publicacion.Imagens.map(img => img.idImagen)
        const idsComentarios = publicacion.Comentarios.map(com => com.idComentario)

        // 1. Registros que apuntan a la publicación o a sus comentarios
        await Notificaciones.destroy({ where: { [Op.or]: [{ idPublicacion }, { idComentario: idsComentarios }] }, transaction: t })
        await Denuncia.destroy({ where: { [Op.or]: [{ idPublicacion }, { idComentario: idsComentarios }] }, transaction: t })
        await Valoracion.destroy({ where: { idPublicacion }, transaction: t })
        await MeGusta.destroy({ where: { idPublicacion }, transaction: t })

        // 2. Tablas intermedias (las etiquetas no se borran, las comparten otros posts)
        await ImagenesPublicacion.destroy({ where: { idPublicacion }, transaction: t })
        await PublicacionEtiqueta.destroy({ where: { idPublicacion }, transaction: t })
        await PublicacionComentario.destroy({ where: { idPublicacion }, transaction: t })
        await ColeccionPublicaciones.destroy({ where: { idPublicacion }, transaction: t })

        // 3. Comentarios e imágenes del post
        await Comentario.destroy({ where: { idComentario: idsComentarios }, transaction: t })
        await Imagen.destroy({ where: { idImagen: idsImagenes }, transaction: t })

        // 4. Por último, la publicación
        await publicacion.destroy({ transaction: t })

        await t.commit()
        res.redirect('/publicaciones')
    } catch (error) {
        await t.rollback()
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Lista todas las etiquetas con la cantidad de publicaciones que usan cada una
export async function listarEtiquetas(req, res) {
    try {
        const etiquetas = await Etiqueta.findAll({
            // Solo trae los ids de las publicaciones, para poder contarlas
            include: [{ model: Publicacion, attributes: ['idPublicacion'], through: { attributes: [] } }],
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
            where: { idPublicacion: ids },
            include: [
                { model: Usuario, as: 'Autor', required: true }, // oculta posts de usuarios borrados
                { model: Imagen },
                { model: Etiqueta },
                { model: Comentario },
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