//IMPORT TABLAS DE MODELOS
import { Denuncia } from '../modelos/tablas/Denuncia.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Comentario } from '../modelos/tablas/Comentario.js'
import { Usuario } from '../modelos/tablas/Usuario.js'
//IMPORT SCRIPT DE UTILS
import { borrarPublicacionCompleta, borrarComentarioCompleto } from '../utils/borrado.js'

// Motivos entre los que se puede elegir al denunciar
const MOTIVOS = [
    'Spam o publicidad',
    'Contenido ofensivo',
    'Acoso',
    'Contenido inapropiado',
    'Violación de derechos de autor',
    'Otro'
]
// Largo máximo del detalle (el campo descripcion es un STRING de 255)
const MAX_DESCRIPCION = 255
const ESTADOS = ['pendiente', 'descartada']

// Busca lo que se quiere denunciar (post o comentario). Devuelve null si no existe
async function buscarObjetivo(req) {
    const publicacion = await Publicacion.findByPk(req.params.id, {
        attributes: ['idPublicacion', 'titulo', 'idUsuario']
    })
    if (!publicacion) return null

    // Si la URL no trae idComentario, se denuncia la publicación
    if (!req.params.idComentario) {
        return {
            tipo: 'publicación',
            campo: 'idPublicacion',
            id: publicacion.idPublicacion,
            idAutor: publicacion.idUsuario,
            resumen: publicacion.titulo.slice(0, 100),
            idPublicacion: publicacion.idPublicacion
        }
    }

    // Si la trae, se denuncia un comentario, que tiene que pertenecer a ese post
    const comentario = await Comentario.findByPk(req.params.idComentario)
    if (!comentario || !(await publicacion.hasComentario(comentario))) return null
    return {
        tipo: 'comentario',
        campo: 'idComentario',
        id: comentario.idComentario,
        idAutor: comentario.idUsuario,
        resumen: comentario.comentario.slice(0, 100),
        idPublicacion: publicacion.idPublicacion
    }
}

// Datos que necesita la vista del formulario de denuncia
function datosFormulario(req, objetivo, extra = {}) {
    return {
        Objetivo: objetivo,
        Motivos: MOTIVOS,
        Action: req.originalUrl.split('?')[0], // la misma URL, sin parámetros
        IdPublicacion: objetivo.idPublicacion,
        ...extra
    }
}

// Muestra el formulario para denunciar un post o un comentario
export async function getDenunciar(req, res) {
    try {
        const objetivo = await buscarObjetivo(req)
        // Si no existe, o es contenido propio, no se puede denunciar
        if (!objetivo || objetivo.idAutor === res.locals.currentUser.id) return res.redirect('/publicaciones')

        // Después de enviar, vuelve acá con ?enviada=1 para mostrar la confirmación
        const enviada = req.query.enviada === '1'
        res.render('denuncia/denunciar', datosFormulario(req, objetivo, enviada
            ? { Enviada: true, alert: { status: 'success', text: 'Denuncia enviada. Un administrador la va a revisar.' } }
            : {}))
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Guarda la denuncia
export async function postDenunciar(req, res) {
    const yo = res.locals.currentUser.id
    try {
        const objetivo = await buscarObjetivo(req)
        if (!objetivo || objetivo.idAutor === yo) return res.redirect('/publicaciones')

        const motivo = (req.body.motivo || '').trim()
        const descripcion = (req.body.descripcion || '').trim()

        // Vuelve a mostrar el formulario con un error, conservando lo que se escribió
        const mostrarError = (texto) => res.status(400).render('denuncia/denunciar',
            datosFormulario(req, objetivo, {
                alert: { status: 'error', text: texto },
                Motivo: motivo,
                Descripcion: descripcion
            }))

        if (!MOTIVOS.includes(motivo)) return mostrarError('Elegí un motivo de la lista')
        if (descripcion.length > MAX_DESCRIPCION) return mostrarError('El detalle no puede pasar de 255 caracteres')

        // Un usuario no puede denunciar lo mismo dos veces
        const yaDenuncio = await Denuncia.findOne({ where: { idUsuario: yo, [objetivo.campo]: objetivo.id } })
        if (yaDenuncio) return mostrarError('Ya denunciaste este contenido')

        await Denuncia.create({
            motivo,
            descripcion: descripcion || null,
            idUsuario: yo,
            [objetivo.campo]: objetivo.id // idPublicacion o idComentario, según lo denunciado
        })

        // Redirige para que recargar la página no vuelva a enviar el formulario
        res.redirect(req.originalUrl.split('?')[0] + '?enviada=1')
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// ADMIN: lista las denuncias (por defecto las pendientes)
export async function listarDenuncias(req, res) {
    try {
        const filtro = req.query.estado
        const where = filtro === 'todas' ? {} : { estado: ESTADOS.includes(filtro) ? filtro : 'pendiente' }

        const denuncias = await Denuncia.findAll({
            where,
            include: [
                { model: Usuario, as: 'Denunciante', attributes: ['username'], required: false },
                {
                    model: Publicacion, attributes: ['idPublicacion', 'titulo'], required: false,
                    include: [{ model: Usuario, as: 'Autor', attributes: ['username'], required: false }]
                },
                {
                    model: Comentario, required: false,
                    include: [
                        { model: Usuario, as: 'AutorDelComentario', attributes: ['username'], required: false },
                        // Para saber en qué post está el comentario y poder enlazarlo
                        { model: Publicacion, attributes: ['idPublicacion'], through: { attributes: [] }, required: false }
                    ]
                }
            ],
            order: [['createdAt', 'DESC']]
        })

        // Arma una versión simple de cada denuncia para que el pug no tenga que navegar relaciones
        const lista = denuncias.map(d => {
            const j = d.toJSON()
            const esPost = Boolean(j.idPublicacion)
            const autor = esPost ? (j.Publicacion && j.Publicacion.Autor) : (j.Comentario && j.Comentario.AutorDelComentario)
            const idPost = esPost
                ? j.idPublicacion
                : (j.Comentario && j.Comentario.Publicacions[0] && j.Comentario.Publicacions[0].idPublicacion)
            return {
                idDenuncia: j.idDenuncia,
                estado: j.estado,
                motivo: j.motivo,
                descripcion: j.descripcion,
                createdAt: j.createdAt,
                denunciante: j.Denunciante ? j.Denunciante.username : null,
                tipo: esPost ? 'Publicación' : 'Comentario',
                resumen: esPost ? (j.Publicacion && j.Publicacion.titulo) : (j.Comentario && j.Comentario.comentario),
                autor: autor ? autor.username : null,
                enlace: idPost ? `/publicacion/${idPost}` : null
            }
        })

        res.render('denuncia/denuncias', { Denuncias: lista })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// ADMIN: descarta una denuncia pendiente
export async function descartarDenuncia(req, res) {
    try {
        const denuncia = await Denuncia.findByPk(req.params.id)
        if (denuncia && denuncia.estado === 'pendiente') await denuncia.update({ estado: 'descartada' })
    } catch (error) {
        console.log(error)
    }
    res.redirect('/admin/denuncias')
}

// ADMIN: borra el contenido denunciado (sus denuncias se borran con él)
export async function eliminarContenido(req, res) {
    try {
        const denuncia = await Denuncia.findByPk(req.params.id)
        if (denuncia) {
            if (denuncia.idPublicacion) await borrarPublicacionCompleta(denuncia.idPublicacion)
            else if (denuncia.idComentario) await borrarComentarioCompleto(denuncia.idComentario)
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect('/admin/denuncias')
}

// ADMIN: borra el registro de una denuncia ya descartada
export async function borrarDenuncia(req, res) {
    try {
        const denuncia = await Denuncia.findByPk(req.params.id)
        if (denuncia && denuncia.estado === 'descartada') await denuncia.destroy()
    } catch (error) {
        console.log(error)
    }
    res.redirect('/admin/denuncias?estado=descartada')
}