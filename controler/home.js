import { Op } from 'sequelize'

import { Publicacion } from '../modelos/tablas/Publicacion.js'
import { Usuario } from '../modelos/tablas/Usuario.js'
import { Imagen } from '../modelos/tablas/Imagen.js'
import { Etiqueta } from '../modelos/tablas/Etiqueta.js'
import { Valoracion } from '../modelos/tablas/Valoracion.js'
//IMPORT SCRIPT DE UTILS
import { esPublica } from '../utils/publico.js'

// ----- Criterio de la home (se ajusta acá) -----
const MIN_VOTOS = 3        // cantidad de votos que se considera "considerable"
const MIN_PROMEDIO = 4     // promedio mínimo para ser destacada
const CUPO_DESTACADAS = 8  // máximo de destacadas
const CUPO_TOTAL = 12      // publicaciones que muestra la home

// Mezcla una lista al azar (Fisher-Yates) sin modificar la original
function mezclar(lista) {
    const copia = [...lista]
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const temp = copia[i]
        copia[i] = copia[j]
        copia[j] = temp
    }
    return copia
}

// Página principal: pública. Un visitante solo ve contenido público; un usuario registrado ve todo
export async function mostrarHome(req, res) {
    try {
        const logueado = Boolean(res.locals.currentUser)

        // 1. Consulta liviana: solo lo necesario para decidir qué mostrar (sin el binario de las imágenes).
        // idValoracion va incluido para que Sequelize no junte votos con el mismo puntaje
        const todas = await Publicacion.findAll({
            where: { oculto: false },
            attributes: ['idPublicacion'],
            include: [
                { model: Usuario, as: 'Autor', required: true, attributes: [] }, // excluye cuentas borradas o baneadas
                { model: Imagen, attributes: ['idImagen', 'copyright', 'watermark'], through: { attributes: [] } },
                { model: Valoracion, attributes: ['idValoracion', 'puntuacion'] }
            ]
        })

        // 2. Un visitante solo cuenta con las publicaciones públicas
        const posts = todas.map(p => p.toJSON()).filter(p => logueado || esPublica(p))

        // 3. Promedio y votos de cada post, y promedio general de todos los votos
        const votosTotales = posts.flatMap(p => p.Valoracions.map(v => v.puntuacion))
        const mediaGeneral = votosTotales.length
            ? votosTotales.reduce((a, b) => a + b, 0) / votosTotales.length
            : 0
        for (const p of posts) {
            p.votos = p.Valoracions.length
            p.promedio = p.votos ? p.Valoracions.reduce((a, v) => a + v.puntuacion, 0) / p.votos : 0
            // Promedio ponderado: con pocos votos, el puntaje se acerca a la media general
            p.puntaje = (p.votos / (p.votos + MIN_VOTOS)) * p.promedio + (MIN_VOTOS / (p.votos + MIN_VOTOS)) * mediaGeneral
        }

        // 4. Destacadas: votos considerables y buen promedio, las mejor puntuadas primero
        const destacadas = posts
            .filter(p => p.votos >= MIN_VOTOS && p.promedio >= MIN_PROMEDIO)
            .sort((a, b) => b.puntaje - a.puntaje)
            .slice(0, CUPO_DESTACADAS)

        // 5. Balance: los lugares restantes se completan al azar con publicaciones que no son destacadas
        const idsDestacadas = new Set(destacadas.map(p => p.idPublicacion))
        const otras = mezclar(posts.filter(p => !idsDestacadas.has(p.idPublicacion)))
            .slice(0, CUPO_TOTAL - destacadas.length)

        // 6. Recién ahora se cargan los datos completos (con imágenes) de las elegidas
        const ids = [...destacadas, ...otras].map(p => p.idPublicacion)
        const completas = ids.length === 0 ? [] : await Publicacion.findAll({
            where: { idPublicacion: ids },
            include: [
                { model: Usuario, as: 'Autor', required: true, attributes: ['username', 'firstName'] },
                { model: Imagen, attributes: { exclude: ['original'] } }, // la original nunca sale del servidor
                { model: Etiqueta }
            ]
        })
        const porId = new Map(completas.map(p => [p.idPublicacion, p.toJSON()]))

        // Arma lo que necesita la vista, respetando el orden elegido
        const armar = (post) => {
            const completa = porId.get(post.idPublicacion)
            if (!completa) return null
            const primera = completa.Imagens[0] // la tarjeta muestra la primera imagen
            return {
                idPublicacion: completa.idPublicacion,
                titulo: completa.titulo,
                Autor: completa.Autor,
                Etiqueta: completa.Etiqueta,
                imagen: primera
                    ? { src: `${primera.metadata},${Buffer.from(primera.contenido).toString('base64')}`, copyright: primera.copyright }
                    : null,
                votos: post.votos,
                promedio: post.promedio.toFixed(1)
            }
        }

        res.render('index', {
            Destacadas: destacadas.map(armar).filter(Boolean),
            Descubri: otras.map(armar).filter(Boolean),
            EsAnonimo: !logueado
        })
    } catch (error) {
        console.log(error)
        res.status(500).send('No se pudo cargar la página principal')
    }
}