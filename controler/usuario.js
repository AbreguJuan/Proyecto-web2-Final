import sequelize from '../modelos/config.js'
import { Op } from 'sequelize'
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Etiqueta } from '../modelos/tablas/Etiqueta.js'
import { Comentario } from '../modelos/tablas/Comentario.js'
import { MeGusta } from '../modelos/tablas/MeGusta.js'
import { Seguidores } from '../modelos/tablas/Seguidores.js'

import { notificar, nombreDe } from '../utils/notificaciones.js'

export async function mostrarUsuarios(req, res) {
    try {
        const usuario = await Usuario.findByPk(res.locals.currentUser.id)

        if (!usuario) {
            return res.redirect('/ingresar')
        }

        res.render('usuario/usuario', { Usuario: usuario.toJSON() })
    } catch (error) {
        console.log("Error al mostrar usuario: ", error)
    }
}

export async function perfilUsuario(req, res) {
    try {
        const name = req.params.username

        const usuario = await Usuario.findOne({
            where: { username: name },
            include: [
                {
                    model: Publicacion,
                    as: 'Publicaciones',
                    where: { oculto: false },
                    required: false, // sin esto, un usuario sin posts visibles no cargaría
                    include: [
                        { model: Imagen, attributes: { exclude: ['original'] } },
                        { model: Etiqueta },
                        { model: Comentario, where: { oculto: false }, required: false }
                    ]
                },
                { model: Seguidores, as: 'Seguidores' },
                { model: Seguidores, as: 'Siguiendo' }
            ],
        })

        if (!usuario) {
            return res.redirect('/usuario')
        }

        const usuarioJson = usuario.toJSON()
        // Avatar listo para mostrar y sin la contraseña encriptada
        if (usuarioJson.avatar) {
            usuarioJson.avatarSrc = `${usuarioJson.avatarTipo},${Buffer.from(usuarioJson.avatar).toString('base64')}`
        }
        delete usuarioJson.password

        const esSeguido = await Seguidores.findOne({
            where: {
                idUsuario: res.locals.currentUser.id,
                idUsuarioSeguido: usuario.idUsuario
            }
        })

        //Trae las publicaciones propias al perfil
        // Convertir imágenes y agregar autor a cada publicacion
        usuarioJson.Publicaciones = await Promise.all(usuarioJson.Publicaciones
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))  //Ordena los post
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))  //ordenar acá
            .map(async post => {
                post.Imagens = post.Imagens.map(img => ({
                    ...img,
                    src: `${img.metadata},${Buffer.from(img.contenido).toString('base64')}`
                }))
                post.MeGustas = await MeGusta.findAll({ where: { idPublicacion: post.idPublicacion } })
                post.Autor = usuarioJson
                return post
            }))

        res.render('usuario/usuario', { Usuario: usuarioJson, esSeguido: !!esSeguido })
    } catch (error) {
        console.log("Error al entrar al perfil: ", error)
    }
}
//Sigues a un usuario
export async function seguirUsuario(req, res) {
    const idUsuario = req.session.Usuario.id
    const idUsuarioSeguido = req.params.id  // id del usuario a seguir

    try {
        // No puede seguirse a sí mismo
        if (idUsuario === parseInt(idUsuarioSeguido)) {
            return res.redirect(`/usuario/${req.params.username}`)
        }

        // Verificar si ya lo sigue
        const seguidorExistente = await Seguidores.findOne({
            where: { idUsuario, idUsuarioSeguido }
        })

        if (seguidorExistente) {
            // Si ya lo sigue, deja de seguirlo
            await seguidorExistente.destroy()
        } else {
            // Si no lo sigue, lo sigue
            await Seguidores.create({ idUsuario, idUsuarioSeguido })
            // Avisa al usuario seguido
            const actual = res.locals.currentUser
            await notificar({
                idUsuario: idUsuarioSeguido,
                tipo: 'Nuevo seguidor',
                descripcion: `${nombreDe(actual)} empezó a seguirte`,
                enlace: `/usuario/${encodeURIComponent(actual.username)}`
            })
        }

        res.redirect(`/usuario/${req.params.username}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/usuario/${req.params.username}`)
    }
}
//Muestra los Seguidores
export async function mostrarSeguidores(req, res) {
    try {
        const name = req.params.username
        const usuario = await Usuario.findOne({
            where: { username: name },
            include: [{
                model: Seguidores,
                as: 'Seguidores',
                include: [{ model: Usuario, as: 'Seguidor' }]
            }]
        })

        if (!usuario) return res.redirect('/usuario')

        res.render('usuario/seguidores', { Usuario: usuario.toJSON() })
    } catch (error) {
        console.log(error)
    }
}
//Muestra a los que sigues
export async function mostrarSiguiendo(req, res) {
    try {
        const name = req.params.username
        const usuario = await Usuario.findOne({
            where: { username: name },
            include: [{
                model: Seguidores,
                as: 'Siguiendo',
                include: [{ model: Usuario, as: 'Seguido' }]
            }]
        })

        if (!usuario) return res.redirect('/usuario')

        res.render('usuario/siguiendo', { Usuario: usuario.toJSON() })
    } catch (error) {
        console.log(error)
    }
}

// Prepara el usuario para la vista: saca la contraseña y arma el src del avatar
function usuarioParaVista(usuario) {
    const json = usuario.toJSON()
    delete json.password
    if (json.avatar) {
        json.avatarSrc = `${json.avatarTipo},${Buffer.from(json.avatar).toString('base64')}`
    }
    return json
}

// Muestra el formulario de edición (solo el dueño del perfil)
export async function getEditarUsuario(req, res) {
    try {
        // Solo se puede editar el propio perfil
        if (req.params.username !== res.locals.currentUser.username) {
            return res.redirect(`/usuario/${res.locals.currentUser.username}`)
        }

        const usuario = await Usuario.findByPk(res.locals.currentUser.id)
        if (!usuario) return res.redirect('/ingresar')

        res.render('usuario/editarUsuario', { Usuario: usuarioParaVista(usuario) })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Procesa el formulario: datos personales, avatar y (opcional) cambio de contraseña
export async function postEditarUsuario(req, res) {
    const username = res.locals.currentUser.username

    try {
        // Solo se puede editar el propio perfil
        if (req.params.username !== username) {
            return res.redirect(`/usuario/${username}`)
        }

        const usuario = await Usuario.findByPk(res.locals.currentUser.id)
        const { firstName, lastName, birthDate, phone, avatarBase64 } = req.body
        // Se les hace trim igual que en login y registro, si no la contraseña no coincidiría
        const passwordActual = (req.body.passwordActual || '').trim()
        const passwordNueva = (req.body.passwordNueva || '').trim()
        const confirmarPassword = (req.body.confirmarPassword || '').trim()

        // Vuelve a mostrar el formulario con un mensaje, conservando lo que se escribió
        const mostrarError = (texto) => res.status(400).render('usuario/editarUsuario', {
            alert: { status: 'error', text: texto },
            Usuario: { ...usuarioParaVista(usuario), firstName, lastName, birthDate, phone }
        })

        // Datos personales (un campo vacío se guarda como null)
        const datos = {
            firstName: (firstName || '').trim() || null,
            lastName: (lastName || '').trim() || null,
            birthDate: birthDate || null, // Postgres no acepta '' en una fecha
            phone: (phone || '').trim() || null
        }

        // Avatar: solo se cambia si se eligió una imagen nueva
        if (avatarBase64) {
            if (!avatarBase64.startsWith('data:image/')) {
                return mostrarError('El avatar tiene que ser una imagen')
            }
            const [tipo, imagen] = avatarBase64.split(',')
            datos.avatar = Buffer.from(imagen, 'base64')
            datos.avatarTipo = tipo
        }

        // Contraseña: solo se cambia si se escribió una nueva
        if (passwordNueva) {
            // Pide la actual para que una sesión ajena no pueda cambiarla
            if (!passwordActual || !(await usuario.validatePassword(passwordActual))) {
                return mostrarError('La contraseña actual es incorrecta')
            }
            if (passwordNueva.length < 6) {
                return mostrarError('La contraseña nueva debe tener al menos 6 caracteres')
            }
            if (passwordNueva !== confirmarPassword) {
                return mostrarError('Las contraseñas nuevas no coinciden')
            }
            datos.password = passwordNueva // el hook beforeSave la encripta
        }

        await usuario.update(datos)
        res.redirect(`/usuario/${username}`)
    } catch (error) {
        console.log(error)
        res.redirect(`/usuario/${username}`)
    }
}

// Lista todos los usuarios (se puede filtrar por nombre de usuario)
export async function listarUsuarios(req, res) {
    try {
        const { buscar } = req.query
        const usuarios = await Usuario.findAll({
            // Solo los campos necesarios: no se manda la contraseña a la vista
            attributes: ['idUsuario', 'username', 'firstName', 'lastName', 'avatar', 'avatarTipo'],
            where: buscar ? { username: { [Op.iLike]: `%${buscar}%` } } : {},
            order: [['username', 'ASC']]
        })

        const lista = usuarios.map(u => {
            const json = u.toJSON()
            // Arma el avatar solo si tiene el tipo guardado, y saca el binario de la vista
            if (json.avatar && json.avatarTipo) {
                json.avatarSrc = `${json.avatarTipo},${Buffer.from(json.avatar).toString('base64')}`
            }
            delete json.avatar
            return json
        })

        res.render('usuario/usuarios', { Usuarios: lista, buscar })
    } catch (error) {
        console.log(error)
        res.redirect('/publicaciones')
    }
}

// Borra la cuenta (solo el dueño, pidiendo la contraseña)
export async function deleteUsuario(req, res) {
    const username = res.locals.currentUser.username
    try {
        // Solo se puede borrar la propia cuenta
        if (req.params.username !== username) {
            return res.redirect(`/usuario/${username}`)
        }

        const usuario = await Usuario.findByPk(res.locals.currentUser.id)
        const password = (req.body.password || '').trim()

        // Pide la contraseña para evitar borrados accidentales o desde una sesión ajena
        if (!usuario || !(await usuario.validatePassword(password))) {
            return res.status(400).render('usuario/editarUsuario', {
                alert: { status: 'error', text: 'La contraseña es incorrecta, la cuenta no se borró' },
                Usuario: usuarioParaVista(usuario)
            })
        }

        // Transacción: se hace todo o nada
        const t = await sequelize.transaction()
        try {
            // Borra sus relaciones de seguimiento (los que lo siguen y a los que sigue)
            await Seguidores.destroy({
                where: { [Op.or]: [{ idUsuario: usuario.idUsuario }, { idUsuarioSeguido: usuario.idUsuario }] },
                transaction: t
            })
            // Con paranoid esto solo marca deletedAt, no borra la fila
            await usuario.destroy({ transaction: t })
            await t.commit()
        } catch (error) {
            await t.rollback()
            throw error
        }

        // Cierra la sesión y vuelve al inicio
        req.session.destroy(() => res.redirect('/'))
    } catch (error) {
        console.log(error)
        res.redirect(`/usuario/${username}`)
    }
}