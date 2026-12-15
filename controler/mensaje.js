import { Op } from 'sequelize'
import { Mensajes } from '../modelos/tablas/Mensajes.js'
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Notificaciones } from '../modelos/tablas/Notificaciones.js'

import { notificar, nombreDe } from '../utils/notificaciones.js'

// Datos del usuario que se necesitan en los chats (nunca la contraseña ni el avatar)
const ATRIBUTOS_USUARIO = ['idUsuario', 'username', 'firstName', 'lastName']
// Largo máximo de un mensaje (el campo chat es un STRING de 255)
const MAX_CHAT = 255

// Lista las conversaciones del usuario: una por persona, con el último mensaje
export async function listarConversaciones(req, res) {
    const yo = res.locals.currentUser.id
    try {
        // Todos los mensajes donde participo, del más nuevo al más viejo
        const mensajes = await Mensajes.findAll({
            where: { [Op.or]: [{ idUsuarioEmisor: yo }, { idUsuarioReceptor: yo }] },
            include: [
                { model: Usuario, as: 'Emisor', attributes: ATRIBUTOS_USUARIO, required: false },
                { model: Usuario, as: 'Receptor', attributes: ATRIBUTOS_USUARIO, required: false }
            ],
            order: [['createdAt', 'DESC']]
        })

        // Agrupa por la otra persona. El primero que aparece de cada una es el más reciente
        const conversaciones = new Map()
        for (const m of mensajes) {
            const esMio = m.idUsuarioEmisor === yo
            const otro = esMio ? m.Receptor : m.Emisor // null si borró su cuenta
            const idOtro = esMio ? m.idUsuarioReceptor : m.idUsuarioEmisor

            if (!conversaciones.has(idOtro)) {
                // Texto de vista previa según el tipo de mensaje
                let ultimo = m.chat
                if (m.eliminado) ultimo = 'Mensaje eliminado'
                else if (m.tipo === 'solicitud') ultimo = '© Solicitud de derechos de autor'
                else if (m.idImagen) ultimo = '📎 ' + m.chat

                conversaciones.set(idOtro, {
                    username: otro ? otro.username : null,
                    nombre: otro ? (otro.firstName || otro.username) : 'Usuario eliminado',
                    ultimo,
                    noLeidos: 0
                })
            }
            // Cuenta los mensajes recibidos sin leer (los borrados no cuentan)
            if (!esMio && !m.leido && !m.eliminado) conversaciones.get(idOtro).noLeidos++
        }

        res.render('mensaje/mensajes', {
            Conversaciones: [...conversaciones.values()],
            // Aviso si se intentó abrir el chat de un usuario que no existe
            alert: req.query.error === 'usuario'
                ? { status: 'error', text: 'No se pudo abrir ese chat: el usuario no existe o ya no está disponible' }
                : undefined
        })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Muestra el chat con una persona y marca sus mensajes como leídos
export async function verConversacion(req, res) {
    const yo = res.locals.currentUser.id
    try {
        const otro = await Usuario.findOne({
            where: { username: req.params.username },
            attributes: ATRIBUTOS_USUARIO
        })
        // Si no existe, fue borrado, o soy yo mismo, vuelve a la lista con un aviso
        if (!otro || otro.idUsuario === yo) return res.redirect('/mensajes?error=usuario')

        const mensajes = await Mensajes.findAll({
            where: {
                [Op.or]: [
                    { idUsuarioEmisor: yo, idUsuarioReceptor: otro.idUsuario },
                    { idUsuarioEmisor: otro.idUsuario, idUsuarioReceptor: yo }
                ]
            },
            // Solo id y título de la imagen asociada, nunca el binario
            include: [{ model: Imagen, attributes: ['idImagen', 'titulo'] }],
            order: [['createdAt', 'ASC']]
        })

        // Los mensajes que me mandó esta persona pasan a leídos
        await Mensajes.update(
            { leido: true },
            { where: { idUsuarioEmisor: otro.idUsuario, idUsuarioReceptor: yo, leido: false } }
        )

        // Los avisos de esta conversación ya no hacen falta: pasan a vistos
        await Notificaciones.update(
            { visto: true },
            { where: { idUsuario: yo, visto: false, enlace: `/mensajes/${encodeURIComponent(otro.username)}` } }
        )

        res.render('mensaje/conversacion', {
            Otro: otro.toJSON(),
            Mensajes: mensajes.map(m => m.toJSON())
        })
    } catch (error) {
        console.log(error)
        res.redirect('/mensajes')
    }
}

// Envía un mensaje de texto
export async function enviarMensaje(req, res) {
    const yo = res.locals.currentUser.id
    const { username } = req.params
    const texto = (req.body.chat || '').trim()
    try {
        const otro = await Usuario.findOne({ where: { username }, attributes: ['idUsuario'] })

        // Solo se envía si el destinatario existe, no soy yo y el texto es válido
        if (otro && otro.idUsuario !== yo && texto && texto.length <= MAX_CHAT) {
            await Mensajes.create({
                idUsuarioEmisor: yo,
                idUsuarioReceptor: otro.idUsuario,
                chat: texto
            })
            // Avisa al destinatario (varios mensajes seguidos dan un solo aviso)
            const actual = res.locals.currentUser
            await notificar({
                idUsuario: otro.idUsuario,
                tipo: 'Mensaje',
                descripcion: `${nombreDe(actual)} te envió un mensaje`,
                enlace: `/mensajes/${encodeURIComponent(actual.username)}`
            })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// Edita un mensaje (solo su emisor; no se editan los borrados ni las solicitudes)
export async function editarMensaje(req, res) {
    const { username, idMensaje } = req.params
    const texto = (req.body.chat || '').trim()
    try {
        const mensaje = await Mensajes.findByPk(idMensaje)

        if (mensaje && mensaje.idUsuarioEmisor === res.locals.currentUser.id
            && !mensaje.eliminado && mensaje.tipo !== 'solicitud'
            && texto && texto.length <= MAX_CHAT) {
            await mensaje.update({ chat: texto, editado: true })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// Borra un mensaje (solo su emisor). La fila queda para mostrar el aviso, pero el contenido se vacía
export async function borrarMensaje(req, res) {
    const { username, idMensaje } = req.params
    try {
        const mensaje = await Mensajes.findByPk(idMensaje)

        // Las solicitudes de derechos no se borran: son el registro de quién tiene los derechos
        if (mensaje && mensaje.idUsuarioEmisor === res.locals.currentUser.id
            && mensaje.tipo !== 'solicitud' && !mensaje.eliminado) {
            await mensaje.update({ eliminado: true, chat: '', idImagen: null })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// Un usuario pide los derechos de autor de una imagen protegida y se abre el chat con el autor
export async function pedirDerechos(req, res) {
    const yo = res.locals.currentUser.id
    try {
        // Busca la imagen, su post y el autor del post
        const imagen = await Imagen.findByPk(req.params.id, {
            attributes: ['idImagen', 'titulo', 'copyright', 'watermark'],
            include: [{
                model: Publicacion,
                attributes: ['idPublicacion', 'idUsuario'],
                include: [{ model: Usuario, as: 'Autor', required: true, attributes: ['idUsuario', 'username'] }]
            }]
        })
        const post = imagen && imagen.Publicacions[0]
        if (!post) return res.redirect('/publicaciones')
        const autor = post.Autor

        // Solo se piden derechos de imágenes protegidas, y nunca de las propias
        if (!(imagen.copyright || imagen.watermark) || autor.idUsuario === yo) {
            return res.redirect(`/publicacion/${post.idPublicacion}`)
        }

        // Si ya hay una solicitud pendiente o cedida, no se crea otra
        const existente = await Mensajes.findOne({
            where: {
                tipo: 'solicitud',
                idUsuarioEmisor: yo,
                idImagen: imagen.idImagen,
                estado: { [Op.in]: ['pendiente', 'cedida'] }
            }
        })

        if (!existente) {
            await Mensajes.create({
                idUsuarioEmisor: yo,
                idUsuarioReceptor: autor.idUsuario,
                chat: `Solicitud de derechos de autor de la imagen "${imagen.titulo}"`.slice(0, MAX_CHAT),
                tipo: 'solicitud',
                estado: 'pendiente',
                idImagen: imagen.idImagen
            })
            // Notifica el pedir derechos
            const actual = res.locals.currentUser
            await notificar({
                idUsuario: autor.idUsuario,
                tipo: 'Me interesa',
                descripcion: `${nombreDe(actual)} marcó "Me interesa" en tu imagen "${imagen.titulo}"`,
                enlace: `/mensajes/${encodeURIComponent(actual.username)}`
            })
        }
        // Va al chat con el autor para que hablen
        res.redirect(`/mensajes/${encodeURIComponent(autor.username)}`)
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// El autor cede los derechos: el solicitante podrá descargar la original
export async function cederDerechos(req, res) {
    const { username, idMensaje } = req.params
    try {
        const mensaje = await Mensajes.findByPk(idMensaje)

        // Solo el autor (receptor de la solicitud) puede ceder, y solo si sigue pendiente
        if (mensaje && mensaje.tipo === 'solicitud' && mensaje.estado === 'pendiente'
            && mensaje.idUsuarioReceptor === res.locals.currentUser.id) {
            await mensaje.update({ estado: 'cedida' })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// Cancela una solicitud pendiente (la puede cancelar cualquiera de los dos)
export async function cancelarSolicitud(req, res) {
    const { username, idMensaje } = req.params
    const yo = res.locals.currentUser.id
    try {
        const mensaje = await Mensajes.findByPk(idMensaje)

        if (mensaje && mensaje.tipo === 'solicitud' && mensaje.estado === 'pendiente'
            && [mensaje.idUsuarioEmisor, mensaje.idUsuarioReceptor].includes(yo)) {
            await mensaje.update({ estado: 'cancelada' })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// Descarga la imagen original asociada a un mensaje (solo emisor y receptor)
export async function descargarOriginal(req, res) {
    const yo = res.locals.currentUser.id
    try {
        const mensaje = await Mensajes.findByPk(req.params.idMensaje)

        // Tiene que tener imagen, yo tengo que ser parte del chat, y si es una
        // solicitud el autor tiene que haber cedido los derechos
        const habilitado = mensaje && mensaje.idImagen
            && [mensaje.idUsuarioEmisor, mensaje.idUsuarioReceptor].includes(yo)
            && (mensaje.tipo !== 'solicitud' || mensaje.estado === 'cedida')
        if (!habilitado) return res.redirect('/mensajes')

        const imagen = await Imagen.findByPk(mensaje.idImagen)
        if (!imagen) return res.redirect('/mensajes')

        // La original sin marca (si no tiene marca, la visible es la original)
        const archivo = imagen.original || imagen.contenido
        res.attachment(imagen.titulo) // fuerza la descarga con el nombre original
        res.set('Content-Type', imagen.metadata.replace('data:', '').replace(';base64', ''))
        res.send(Buffer.from(archivo))
    } catch (error) {
        console.log(error)
        res.redirect('/mensajes')
    }
}