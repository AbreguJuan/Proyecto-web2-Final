import { Op } from 'sequelize'
import { Mensajes } from '../modelos/tablas/Mensajes.js'
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'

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
                conversaciones.set(idOtro, {
                    username: otro ? otro.username : null,
                    nombre: otro ? (otro.firstName || otro.username) : 'Usuario eliminado',
                    ultimo: (m.idImagen ? '📎 ' : '') + m.chat,
                    noLeidos: 0
                })
            }
            // Cuenta los mensajes que recibí y todavía no leí
            if (!esMio && !m.leido) conversaciones.get(idOtro).noLeidos++
        }

        res.render('mensaje/mensajes', { Conversaciones: [...conversaciones.values()] })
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
        // Si no existe, o fue borrado, o soy yo mismo, vuelve a la lista
        if (!otro || otro.idUsuario === yo) return res.redirect('/mensajes')

        const mensajes = await Mensajes.findAll({
            where: {
                [Op.or]: [
                    { idUsuarioEmisor: yo, idUsuarioReceptor: otro.idUsuario },
                    { idUsuarioEmisor: otro.idUsuario, idUsuarioReceptor: yo }
                ]
            },
            // Solo id y título de la imagen adjunta, nunca el binario
            include: [{ model: Imagen, attributes: ['idImagen', 'titulo'] }],
            order: [['createdAt', 'ASC']]
        })

        // Los mensajes que me mandó esta persona pasan a leídos
        await Mensajes.update(
            { leido: true },
            { where: { idUsuarioEmisor: otro.idUsuario, idUsuarioReceptor: yo, leido: false } }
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
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// Edita un mensaje (solo su emisor)
export async function editarMensaje(req, res) {
    const { username, idMensaje } = req.params
    const texto = (req.body.chat || '').trim()
    try {
        const mensaje = await Mensajes.findByPk(idMensaje)

        if (mensaje && mensaje.idUsuarioEmisor === res.locals.currentUser.id
            && texto && texto.length <= MAX_CHAT) {
            await mensaje.update({ chat: texto, editado: true })
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// Borra un mensaje de verdad, para los dos lados (solo su emisor)
export async function borrarMensaje(req, res) {
    const { username, idMensaje } = req.params
    try {
        const mensaje = await Mensajes.findByPk(idMensaje)

        if (mensaje && mensaje.idUsuarioEmisor === res.locals.currentUser.id) {
            await mensaje.destroy()
        }
    } catch (error) {
        console.log(error)
    }
    res.redirect(`/mensajes/${encodeURIComponent(username)}`)
}

// El autor de una imagen se la manda a otro usuario con la original adjunta
export async function enviarOriginal(req, res) {
    const yo = res.locals.currentUser.id
    const idImagen = req.params.id
    const destinatario = (req.body.destinatario || '').trim()
    const texto = (req.body.chat || '').trim() || 'Te envío la imagen original'
    try {
        // Busca la imagen con el post al que pertenece, para saber quién es el autor
        const imagen = await Imagen.findByPk(idImagen, {
            attributes: ['idImagen'],
            include: [{ model: Publicacion, attributes: ['idUsuario'] }]
        })
        const post = imagen && imagen.Publicacions[0]

        // Solo el autor puede enviar la original
        if (!post || post.idUsuario !== yo) return res.redirect(`/imagen/${idImagen}`)

        const otro = await Usuario.findOne({ where: { username: destinatario }, attributes: ['idUsuario'] })

        // El destinatario tiene que existir, no ser yo, y el texto no pasarse del límite
        if (!otro || otro.idUsuario === yo || texto.length > MAX_CHAT) {
            return res.redirect(`/imagen/${idImagen}?error=1`)
        }

        await Mensajes.create({
            idUsuarioEmisor: yo,
            idUsuarioReceptor: otro.idUsuario,
            chat: texto,
            idImagen: imagen.idImagen
        })
        // Va directo al chat para que vea el mensaje enviado
        res.redirect(`/mensajes/${encodeURIComponent(destinatario)}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/imagen/${idImagen}`)
    }
}

// Descarga la imagen original adjunta a un mensaje (solo emisor y receptor)
export async function descargarOriginal(req, res) {
    const yo = res.locals.currentUser.id
    try {
        const mensaje = await Mensajes.findByPk(req.params.idMensaje)

        // Tiene que tener adjunto y yo tengo que ser parte de la conversación
        if (!mensaje || !mensaje.idImagen
            || ![mensaje.idUsuarioEmisor, mensaje.idUsuarioReceptor].includes(yo)) {
            return res.redirect('/mensajes')
        }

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