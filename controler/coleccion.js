import sequelize from '../modelos/config.js'
import { Coleccion } from '../modelos/tablas/Coleccion.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Etiqueta } from '../modelos/tablas/Etiqueta.js'
import { Usuario } from '../modelos/tablas/Usuario.js'

const MAX_NOMBRE = 80
const MAX_DESCRIPCION = 255 // el campo descripcion es un STRING de 255

// Métodos que Sequelize genera para cada tipo de elemento guardado en una colección
const TIPOS = {
    publicacion: { agregar: 'addPublicacion', quitar: 'removePublicacion', tiene: 'hasPublicacion' },
    imagen: { agregar: 'addImagen', quitar: 'removeImagen', tiene: 'hasImagen' }
}

// Lee y valida el formulario de crear o editar una colección
function leerFormulario(body) {
    const nombre = (body.nombre || '').trim()
    const descripcion = (body.descripcion || '').trim()
    let error = null
    if (!nombre) error = 'El nombre es obligatorio'
    else if (nombre.length > MAX_NOMBRE) error = `El nombre no puede pasar de ${MAX_NOMBRE} caracteres`
    else if (descripcion.length > MAX_DESCRIPCION) error = `La descripción no puede pasar de ${MAX_DESCRIPCION} caracteres`
    return { nombre, descripcion, error }
}

// Busca una publicación o imagen que se pueda guardar: tiene que estar visible
// (post no oculto y con el autor activo). Devuelve null si no existe o no es visible
async function buscarItem(tipo, id) {
    if (!TIPOS[tipo] || !/^\d+$/.test(id)) return null

    if (tipo === 'publicacion') {
        const post = await Publicacion.findOne({
            where: { idPublicacion: id, oculto: false },
            attributes: ['idPublicacion', 'titulo'],
            include: [{ model: Usuario, as: 'Autor', required: true, attributes: ['idUsuario'] }]
        })
        return post ? { tipo, id: post.idPublicacion, titulo: post.titulo, volver: `/publicacion/${post.idPublicacion}` } : null
    }

    // Una imagen es visible si su post lo es
    const imagen = await Imagen.findByPk(id, {
        attributes: ['idImagen', 'titulo'],
        include: [{
            model: Publicacion,
            where: { oculto: false },
            attributes: ['idPublicacion'],
            through: { attributes: [] },
            include: [{ model: Usuario, as: 'Autor', required: true, attributes: ['idUsuario'] }]
        }]
    })
    return imagen ? { tipo, id: imagen.idImagen, titulo: imagen.titulo, volver: `/imagen/${imagen.idImagen}` } : null
}

// Lista las colecciones del usuario logueado. Son privadas: nadie ve las de otro
export async function listarColecciones(req, res) {
    try {
        const actual = res.locals.currentUser

        const colecciones = await Coleccion.findAll({
            where: { idUsuario: actual.id },
            order: [['createdAt', 'DESC']]
        })

        // Cuenta lo guardado en cada colección
        const lista = await Promise.all(colecciones.map(async c => ({
            ...c.toJSON(),
            cantPublicaciones: await c.countPublicacions(),
            cantImagenes: await c.countImagens()
        })))

        res.render('coleccion/colecciones', {
            Duenio: actual,
            EsDuenio: true,
            Colecciones: lista
        })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Muestra una colección con sus publicaciones e imagenes visibles
export async function verColeccion(req, res) {
    try {
        // Solo el dueño puede ver su colección (son privadas)
        const coleccion = await Coleccion.findOne({
            where: { idColeccion: req.params.id, idUsuario: res.locals.currentUser.id },
            // required: true => si el dueño borró su cuenta o fue baneado, la colección no se ve
            include: [{ model: Usuario, required: true, attributes: ['username', 'firstName'] }]
        })
        if (!coleccion) return res.redirect('/colecciones')

        // Primero solo los ids de lo guardado, sin cargar datos pesados
        const guardadas = await coleccion.getPublicacions({ attributes: ['idPublicacion'], joinTableAttributes: [] })
        const guardadasImg = await coleccion.getImagens({ attributes: ['idImagen'], joinTableAttributes: [] })

        // Publicaciones completas, solo las visibles (no ocultas y con autor activo)
        const publicaciones = guardadas.length === 0 ? [] : await Publicacion.findAll({
            where: { idPublicacion: guardadas.map(p => p.idPublicacion), oculto: false },
            include: [
                { model: Usuario, as: 'Autor', required: true, attributes: ['username', 'firstName'] },
                { model: Imagen, attributes: { exclude: ['original'] } }, // nunca se carga la original
                { model: Etiqueta }
            ],
            order: [['createdAt', 'DESC']]
        })
        // Convierte las imágenes guardadas en binario a base64 para mostrarlas
        const posts = publicaciones.map(p => {
            const json = p.toJSON()
            json.Imagens = json.Imagens.map(img => ({
                ...img,
                src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
            }))
            return json
        })

        // Imágenes sueltas: el where del include deja solo las de posts visibles
        const imagenes = guardadasImg.length === 0 ? [] : await Imagen.findAll({
            where: { idImagen: guardadasImg.map(i => i.idImagen) },
            attributes: { exclude: ['original'] },
            include: [{
                model: Publicacion,
                where: { oculto: false },
                attributes: ['idPublicacion'],
                through: { attributes: [] },
                include: [{ model: Usuario, as: 'Autor', required: true, attributes: ['username'] }]
            }]
        })
        const imgs = imagenes.map(i => ({
            idImagen: i.idImagen,
            titulo: i.titulo,
            copyright: i.copyright,
            src: `${i.metadata},${Buffer.from(i.contenido).toString('base64')}`
        }))

        res.render('coleccion/coleccion', {
            Coleccion: coleccion.toJSON(),
            Duenio: coleccion.Usuario.toJSON(),
            EsDuenio: coleccion.idUsuario === res.locals.currentUser.id,
            Publicaciones: posts,
            Imagenes: imgs
        })
    } catch (error) {
        console.log(error)
        res.redirect('/colecciones')
    }
}

// Muestra el formulario para crear una colección
export function getCrearColeccion(req, res) {
    res.render('coleccion/formulario', { Titulo: 'Nueva colección', Action: '/colecciones/nueva', Cancelar: '/colecciones', Coleccion: {} })
}

// Crea la colección
export async function postCrearColeccion(req, res) {
    try {
        const { nombre, descripcion, error } = leerFormulario(req.body)
        if (error) {
            // Vuelve al formulario con el error, conservando lo escrito
            return res.status(400).render('coleccion/formulario', {
                Titulo: 'Nueva colección', Action: '/colecciones/nueva', Cancelar: '/colecciones',
                Coleccion: { nombre, descripcion }, alert: { status: 'error', text: error }
            })
        }
        const nueva = await Coleccion.create({ nombre, descripcion, idUsuario: res.locals.currentUser.id })
        res.redirect(`/coleccion/${nueva.idColeccion}`)
    } catch (error) {
        console.log(error)
        res.redirect('/colecciones')
    }
}

// Muestra el formulario para editar (solo el dueño)
export async function getEditarColeccion(req, res) {
    try {
        const coleccion = await Coleccion.findOne({ where: { idColeccion: req.params.id, idUsuario: res.locals.currentUser.id } })
        if (!coleccion) return res.redirect('/colecciones')

        res.render('coleccion/formulario', {
            Titulo: 'Editar colección', Action: `/coleccion/${coleccion.idColeccion}/editar`,
            Cancelar: `/coleccion/${coleccion.idColeccion}`, Coleccion: coleccion.toJSON()
        })
    } catch (error) {
        console.log(error)
        res.redirect('/colecciones')
    }
}

// Guarda los cambios (solo el dueño)
export async function postEditarColeccion(req, res) {
    try {
        const coleccion = await Coleccion.findOne({ where: { idColeccion: req.params.id, idUsuario: res.locals.currentUser.id } })
        if (!coleccion) return res.redirect('/colecciones')

        const { nombre, descripcion, error } = leerFormulario(req.body)
        if (error) {
            return res.status(400).render('coleccion/formulario', {
                Titulo: 'Editar colección', Action: `/coleccion/${coleccion.idColeccion}/editar`,
                Cancelar: `/coleccion/${coleccion.idColeccion}`,
                Coleccion: { nombre, descripcion }, alert: { status: 'error', text: error }
            })
        }
        await coleccion.update({ nombre, descripcion })
        res.redirect(`/coleccion/${coleccion.idColeccion}`)
    } catch (error) {
        console.log(error)
        res.redirect('/colecciones')
    }
}

// Borra la colección de verdad con sus vínculos (las publicaciones e imágenes no se tocan)
export async function eliminarColeccion(req, res) {
    try {
        const coleccion = await Coleccion.findOne({ where: { idColeccion: req.params.id, idUsuario: res.locals.currentUser.id } })
        if (coleccion) {
            // Transacción: se borra todo o nada
            const t = await sequelize.transaction()
            try {
                await coleccion.setPublicacions([], { transaction: t }) // vacía la tabla intermedia
                await coleccion.setImagens([], { transaction: t })
                await coleccion.destroy({ transaction: t })
                await t.commit()
            } catch (error) {
                await t.rollback()
                throw error
            }
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect('/colecciones')
}

// Muestra la página para elegir en qué colección guardar una publicación o imagen
export async function getGuardar(req, res) {
    try {
        const item = await buscarItem(req.params.tipo, req.params.id)
        if (!item) return res.redirect('/publicaciones')

        const colecciones = await Coleccion.findAll({
            where: { idUsuario: res.locals.currentUser.id },
            order: [['createdAt', 'DESC']]
        })
        res.render('coleccion/guardar', { Item: item, Colecciones: colecciones.map(c => c.toJSON()) })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Guarda la publicación o imagen en una colección propia
export async function postGuardar(req, res) {
    const { tipo, id } = req.params
    try {
        const item = await buscarItem(tipo, id)
        if (!item) return res.redirect('/publicaciones')

        // Solo se guarda en colecciones propias
        const idColeccion = req.body.idColeccion || ''
        const coleccion = /^\d+$/.test(idColeccion)
            ? await Coleccion.findOne({ where: { idColeccion, idUsuario: res.locals.currentUser.id } })
            : null
        if (!coleccion) return res.redirect(`/coleccion/guardar/${tipo}/${id}`)

        // Si ya estaba guardado, no se repite
        const metodos = TIPOS[tipo]
        if (!(await coleccion[metodos.tiene](item.id))) await coleccion[metodos.agregar](item.id)

        res.redirect(`/coleccion/${coleccion.idColeccion}`)
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Saca una publicación o imagen de la colección (solo el dueño). No borra la publicación
export async function quitarItem(req, res) {
    const { id, tipo, idItem } = req.params
    try {
        const coleccion = await Coleccion.findOne({ where: { idColeccion: id, idUsuario: res.locals.currentUser.id } })
        if (coleccion && TIPOS[tipo] && /^\d+$/.test(idItem)) {
            await coleccion[TIPOS[tipo].quitar](idItem)
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/coleccion/${id}`)
}

const NOMBRE_FAVORITOS = 'Favoritos'

// Marca o desmarca una publicación como favorita (botón ⭐).
// Los favoritos son una colección privada llamada "Favoritos", que se crea sola
export async function toggleFavorito(req, res) {
    try {
        const item = await buscarItem('publicacion', req.params.id)
        if (!item) return res.redirect('/publicaciones')

        // Busca la colección Favoritos del usuario o la crea la primera vez
        const [favoritos] = await Coleccion.findOrCreate({
            where: { idUsuario: res.locals.currentUser.id, nombre: NOMBRE_FAVORITOS },
            defaults: { descripcion: 'Mis publicaciones favoritas' }
        })

        // Si ya estaba, la saca; si no estaba, la agrega
        if (await favoritos.hasPublicacion(item.id)) await favoritos.removePublicacion(item.id)
        else await favoritos.addPublicacion(item.id)

        res.redirect(`/publicacion/${item.id}`)
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}