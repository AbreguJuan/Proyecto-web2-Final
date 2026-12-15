import { Op } from 'sequelize'
import sequelize from '../modelos/config.js'
//IMPORT TABLAS DE MODELOS
import { Denuncia } from '../modelos/tablas/Denuncia.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Comentario } from '../modelos/tablas/Comentario.js'
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Etiqueta } from '../modelos/tablas/Etiqueta.js'
import { Seguidores } from '../modelos/tablas/Seguidores.js'
//IMPORT SCRIPT DE UTILS
import { LIMITE_BANEO, VIGENCIA_DIAS, resumenDenuncias } from '../utils/denuncias.js'
import { notificar } from '../utils/notificaciones.js'

// Motivos entre los que se puede elegir al denunciar
const MOTIVOS = [
    'Spam o publicidad',
    'Contenido ofensivo',
    'Acoso',
    'Contenido inapropiado',
    'Violación de derechos de autor',
    'Otro'
]
const MAX_DESCRIPCION = 255 // el campo descripcion es un STRING de 255
const MAX_RESPUESTA = 500
const ESTADOS = ['pendiente', 'confirmada', 'descartada']

// Avisos del panel de denunciados según el resultado de cada acción
const MENSAJES = {
    baneado: { status: 'success', text: 'Cuenta baneada' },
    desbaneado: { status: 'success', text: 'Baneo quitado, la cuenta fue restaurada' },
    motivo: { status: 'error', text: `Escribí el motivo del baneo (hasta ${MAX_RESPUESTA} caracteres)` },
    limite: { status: 'error', text: `Todavía no tiene ${LIMITE_BANEO} infracciones vigentes` },
    invalido: { status: 'error', text: 'No se puede realizar esa acción sobre esa cuenta' }
}

// Recorta un texto largo para mostrarlo en las listas
const corto = (texto) => (texto || '').slice(0, 100)

// Busca lo que se quiere denunciar (post o comentario). Devuelve null si no existe o ya está oculto
async function buscarObjetivo(req) {
    const publicacion = await Publicacion.findByPk(req.params.id, {
        attributes: ['idPublicacion', 'titulo', 'idUsuario', 'oculto']
    })
    if (!publicacion || publicacion.oculto) return null

    // Si la URL no trae idComentario, se denuncia la publicación
    if (!req.params.idComentario) {
        return {
            tipo: 'publicación',
            campo: 'idPublicacion',
            id: publicacion.idPublicacion,
            idAutor: publicacion.idUsuario,
            resumen: corto(publicacion.titulo),
            idPublicacion: publicacion.idPublicacion
        }
    }

    // Si la trae, se denuncia un comentario, que tiene que pertenecer a ese post
    const comentario = await Comentario.findByPk(req.params.idComentario)
    if (!comentario || comentario.oculto || !(await publicacion.hasComentario(comentario))) return null
    return {
        tipo: 'comentario',
        campo: 'idComentario',
        id: comentario.idComentario,
        idAutor: comentario.idUsuario,
        resumen: corto(comentario.comentario),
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
        // Si no existe, está oculto o es contenido propio, no se puede denunciar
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
            idDenunciado: objetivo.idAutor, // para llevar el registro de infracciones del autor
            [objetivo.campo]: objetivo.id // idPublicacion o idComentario, según lo denunciado
        })

        // Redirige para que recargar la página no vuelva a enviar el formulario
        res.redirect(req.originalUrl.split('?')[0] + '?enviada=1')
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// ---------------------------------------------------------------- ADMIN

// Valida la respuesta del admin. Devuelve el mensaje de error, o null si está bien
function validarRespuesta(texto) {
    if (!texto) return 'Tenés que explicar tu decisión'
    if (texto.length > MAX_RESPUESTA) return `La respuesta no puede pasar de ${MAX_RESPUESTA} caracteres`
    return null
}

// Arma todo lo que necesita la vista de una denuncia: datos, prueba (post o comentario) y registro del denunciado
async function armarDetalle(idDenuncia) {
    const d = await Denuncia.findByPk(idDenuncia, {
        include: [
            { model: Usuario, as: 'Denunciante', attributes: ['username'], required: false },
            // paranoid: false para ver también a usuarios baneados o borrados
            { model: Usuario, as: 'Denunciado', attributes: ['idUsuario', 'username'], required: false, paranoid: false }
        ]
    })
    if (!d) return null

    const datos = {
        Denuncia: {
            idDenuncia: d.idDenuncia,
            estado: d.estado,
            motivo: d.motivo,
            descripcion: d.descripcion,
            respuesta: d.respuesta,
            createdAt: d.createdAt,
            fechaResolucion: d.fechaResolucion,
            tipo: d.idPublicacion ? 'Publicación' : 'Comentario',
            denunciante: d.Denunciante ? d.Denunciante.username : null,
            denunciado: d.Denunciado ? d.Denunciado.username : null
        },
        Limite: LIMITE_BANEO,
        Vigencia: VIGENCIA_DIAS
    }

    if (d.idPublicacion) {
        // Prueba: la publicación completa (aunque esté oculta)
        const post = await Publicacion.findByPk(d.idPublicacion, {
            include: [
                { model: Usuario, as: 'Autor', attributes: ['username'], required: false, paranoid: false },
                { model: Imagen, attributes: { exclude: ['original'] } },
                { model: Etiqueta }
            ]
        })
        if (post) {
            const json = post.toJSON()
            json.Imagens = json.Imagens.map(img => ({
                ...img,
                src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
            }))
            datos.PostDenunciado = json
        }
    } else if (d.idComentario) {
        // Prueba: el comentario y el título de su publicación como contexto
        const comentario = await Comentario.findByPk(d.idComentario, {
            include: [
                { model: Usuario, as: 'AutorDelComentario', attributes: ['username'], required: false, paranoid: false },
                { model: Publicacion, attributes: ['titulo'], through: { attributes: [] } }
            ]
        })
        if (comentario) {
            const json = comentario.toJSON()
            datos.ComentarioDenunciado = {
                comentario: json.comentario,
                createdAt: json.createdAt,
                oculto: json.oculto,
                autor: json.AutorDelComentario ? json.AutorDelComentario.username : null,
                titulo: json.Publicacions[0] ? json.Publicacions[0].titulo : '(publicación borrada)'
            }
        }
    }

    // Registro de infracciones del denunciado
    if (d.idDenunciado) {
        const resumen = (await resumenDenuncias(d.idDenunciado)).get(d.idDenunciado)
        if (resumen) datos.Infracciones = resumen
    }
    return datos
}

// Muestra la vista de una denuncia (con datos extra, por ejemplo un error)
async function mostrarDetalle(res, idDenuncia, extra = {}, status = 200) {
    const datos = await armarDetalle(idDenuncia)
    if (!datos) return res.redirect('/admin/denuncias')
    res.status(status).render('denuncia/denuncia', { ...datos, ...extra })
}

// ADMIN: lista las denuncias (por defecto las pendientes)
export async function listarDenuncias(req, res) {
    try {
        const { estado, denunciado } = req.query
        const where = {}
        // "todas" muestra cualquier estado; si no, un estado válido o las pendientes
        if (estado !== 'todas') where.estado = ESTADOS.includes(estado) ? estado : 'pendiente'
        // Filtro por usuario denunciado (viene del panel de denunciados)
        if (/^\d+$/.test(denunciado || '')) where.idDenunciado = Number(denunciado)

        const denuncias = await Denuncia.findAll({
            where,
            include: [
                { model: Usuario, as: 'Denunciante', attributes: ['username'], required: false },
                { model: Usuario, as: 'Denunciado', attributes: ['username'], required: false, paranoid: false },
                { model: Publicacion, attributes: ['titulo'], required: false },
                { model: Comentario, attributes: ['comentario'], required: false }
            ],
            order: [['createdAt', 'DESC']]
        })

        // Versión simple de cada denuncia para que el pug no navegue relaciones
        const lista = denuncias.map(d => {
            const j = d.toJSON()
            const esPost = Boolean(j.idPublicacion)
            return {
                idDenuncia: j.idDenuncia,
                estado: j.estado,
                motivo: j.motivo,
                createdAt: j.createdAt,
                tipo: esPost ? 'Publicación' : 'Comentario',
                resumen: corto(esPost ? (j.Publicacion && j.Publicacion.titulo) : (j.Comentario && j.Comentario.comentario)),
                denunciante: j.Denunciante ? j.Denunciante.username : null,
                denunciado: j.Denunciado ? j.Denunciado.username : null
            }
        })

        res.render('denuncia/denuncias', { Denuncias: lista })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// ADMIN: muestra una denuncia con su prueba y el formulario de respuesta
export async function verDenuncia(req, res) {
    try {
        await mostrarDetalle(res, req.params.id)
    } catch (error) {
        console.log(error)
        res.redirect('/admin/denuncias')
    }
}

// ADMIN: confirma la denuncia, oculta el contenido (no lo borra) y guarda la respuesta
export async function confirmarDenuncia(req, res) {
    const respuesta = (req.body.respuesta || '').trim()
    try {
        const denuncia = await Denuncia.findByPk(req.params.id)
        // Solo se resuelven las pendientes
        if (!denuncia || denuncia.estado !== 'pendiente') return res.redirect('/admin/denuncias')

        const mensajeError = validarRespuesta(respuesta)
        if (mensajeError) {
            return mostrarDetalle(res, denuncia.idDenuncia, { alert: { status: 'error', text: mensajeError }, Respuesta: respuesta }, 400)
        }

        // El campo y el modelo dependen de si lo denunciado es un post o un comentario
        const campo = denuncia.idPublicacion ? 'idPublicacion' : 'idComentario'
        const modelo = denuncia.idPublicacion ? Publicacion : Comentario

        // Transacción: se oculta y se confirma todo, o nada
        const t = await sequelize.transaction()
        try {
            await modelo.update({ oculto: true }, { where: { [campo]: denuncia[campo] }, transaction: t })
            // Confirma esta y las demás pendientes sobre el mismo contenido (cuentan como una sola infracción)
            await Denuncia.update(
                { estado: 'confirmada', respuesta, fechaResolucion: new Date() },
                { where: { estado: 'pendiente', [campo]: denuncia[campo] }, transaction: t }
            )
            await t.commit()
        } catch (error) {
            await t.rollback()
            throw error
        }
        // Avisa al autor que su contenido fue ocultado, con la explicación del admin
        const contenido = await modelo.findByPk(denuncia[campo])
        if (contenido && denuncia.idDenunciado) {
            const esPost = Boolean(denuncia.idPublicacion)
            await notificar({
                idUsuario: denuncia.idDenunciado,
                tipo: 'Denuncia',
                descripcion: `Un administrador ocultó tu ${esPost ? 'publicación' : 'comentario'} "${corto(esPost ? contenido.titulo : contenido.comentario)}". Respuesta: ${respuesta}`
            })
        }
        res.redirect(`/admin/denuncias/${denuncia.idDenuncia}`)
    } catch (error) {
        console.log(error)
        res.redirect('/admin/denuncias')
    }
}

// ADMIN: descarta la denuncia y guarda la respuesta
export async function descartarDenuncia(req, res) {
    const respuesta = (req.body.respuesta || '').trim()
    try {
        const denuncia = await Denuncia.findByPk(req.params.id)
        if (!denuncia || denuncia.estado !== 'pendiente') return res.redirect('/admin/denuncias')

        const mensajeError = validarRespuesta(respuesta)
        if (mensajeError) {
            return mostrarDetalle(res, denuncia.idDenuncia, { alert: { status: 'error', text: mensajeError }, Respuesta: respuesta }, 400)
        }

        await denuncia.update({ estado: 'descartada', respuesta, fechaResolucion: new Date() })
        res.redirect(`/admin/denuncias/${denuncia.idDenuncia}`)
    } catch (error) {
        console.log(error)
        res.redirect('/admin/denuncias')
    }
}

// ADMIN: lista los usuarios denunciados con su registro de infracciones
export async function listarDenunciados(req, res) {
    try {
        const resumen = await resumenDenuncias()
        const ids = [...resumen.keys()]
        const alert = MENSAJES[req.query.msg]

        if (ids.length === 0) return res.render('denuncia/denunciados', { Usuarios: [], Limite: LIMITE_BANEO, Vigencia: VIGENCIA_DIAS, alert })

        // paranoid: false para incluir a los baneados o con cuenta borrada
        const usuarios = await Usuario.findAll({
            where: { idUsuario: ids },
            paranoid: false,
            attributes: ['idUsuario', 'username', 'firstName', 'esAdmin', 'baneado', 'motivoBaneo', 'deletedAt']
        })

        const lista = usuarios.map(u => {
            const r = resumen.get(u.idUsuario)
            const estado = u.baneado ? 'baneada' : (u.deletedAt ? 'eliminada' : 'activa')
            return {
                idUsuario: u.idUsuario,
                nombre: u.firstName || u.username,
                username: u.username,
                estado,
                motivoBaneo: u.motivoBaneo,
                total: r.total,
                pendientes: r.pendientes,
                confirmadas: r.confirmadas,
                vigentes: r.vigentes,
                // Se puede banear solo con el límite alcanzado, cuenta activa y que no sea admin
                puedeBanear: estado === 'activa' && !u.esAdmin && r.vigentes >= LIMITE_BANEO
            }
        }).sort((a, b) => b.vigentes - a.vigentes || b.total - a.total) // los más denunciados primero

        res.render('denuncia/denunciados', { Usuarios: lista, Limite: LIMITE_BANEO, Vigencia: VIGENCIA_DIAS, alert })
    } catch (error) {
        console.log(error)
        res.redirect('/admin/denuncias')
    }
}

// ADMIN: banea una cuenta (la oculta como si estuviera borrada, pero se puede restaurar)
export async function banearUsuario(req, res) {
    const motivo = (req.body.motivo || '').trim()
    const volver = (msg) => res.redirect(`/admin/denunciados?msg=${msg}`)
    try {
        if (!motivo || motivo.length > MAX_RESPUESTA) return volver('motivo')

        // findByPk ignora las cuentas ya borradas o baneadas
        const usuario = await Usuario.findByPk(req.params.id)
        // No se banea a administradores ni a uno mismo
        if (!usuario || usuario.esAdmin || usuario.idUsuario === res.locals.currentUser.id) return volver('invalido')

        // El servidor vuelve a comprobar el límite: no se confía en que el botón estaba habilitado
        const resumen = (await resumenDenuncias(usuario.idUsuario)).get(usuario.idUsuario)
        if (!resumen || resumen.vigentes < LIMITE_BANEO) return volver('limite')

        const t = await sequelize.transaction()
        try {
            // Igual que al borrar una cuenta, se cortan sus relaciones de seguimiento
            await Seguidores.destroy({
                where: { [Op.or]: [{ idUsuario: usuario.idUsuario }, { idUsuarioSeguido: usuario.idUsuario }] },
                transaction: t
            })
            await usuario.update({ baneado: true, motivoBaneo: motivo }, { transaction: t })
            // Con paranoid esto solo marca deletedAt: la cuenta queda oculta, no se borra
            await usuario.destroy({ transaction: t })
            await t.commit()
        } catch (error) {
            await t.rollback()
            throw error
        }
        volver('baneado')
    } catch (error) {
        console.log(error)
        volver('invalido')
    }
}

// ADMIN: quita el baneo y restaura la cuenta
export async function quitarBaneo(req, res) {
    const volver = (msg) => res.redirect(`/admin/denunciados?msg=${msg}`)
    try {
        // paranoid: false para encontrar la cuenta oculta
        const usuario = await Usuario.findByPk(req.params.id, { paranoid: false })
        if (!usuario || !usuario.baneado) return volver('invalido')

        const t = await sequelize.transaction()
        try {
            await usuario.restore({ transaction: t })
            await usuario.update({ baneado: false, motivoBaneo: null }, { transaction: t })
            await t.commit()
        } catch (error) {
            await t.rollback()
            throw error
        }
        volver('desbaneado')
    } catch (error) {
        console.log(error)
        volver('invalido')
    }
}