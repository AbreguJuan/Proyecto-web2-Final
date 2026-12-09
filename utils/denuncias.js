import { Op } from 'sequelize'
import { Denuncia } from '../modelos/tablas/Denuncia.js'

// Infracciones vigentes necesarias para poder banear, y días que dura cada una
export const LIMITE_BANEO = 3
export const VIGENCIA_DIAS = 7

// Fecha desde la cual una infracción confirmada todavía cuenta
export function fechaLimite() {
    return new Date(Date.now() - VIGENCIA_DIAS * 24 * 60 * 60 * 1000)
}

// Cuenta las denuncias por usuario denunciado. Sin parámetro devuelve todos, con id solo ese usuario.
// Resultado: Map idUsuario -> { total, pendientes, confirmadas, vigentes }
export async function resumenDenuncias(idDenunciado) {
    const denuncias = await Denuncia.findAll({
        where: idDenunciado ? { idDenunciado } : { idDenunciado: { [Op.ne]: null } },
        attributes: ['idDenunciado', 'idPublicacion', 'idComentario', 'estado', 'fechaResolucion']
    })

    const limite = fechaLimite()
    const acumulado = new Map()
    for (const d of denuncias) {
        if (!acumulado.has(d.idDenunciado)) {
            acumulado.set(d.idDenunciado, { total: 0, pendientes: 0, confirmadas: new Set(), vigentes: new Set() })
        }
        const r = acumulado.get(d.idDenunciado)
        r.total++
        if (d.estado === 'pendiente') r.pendientes++
        if (d.estado === 'confirmada') {
            // Varias denuncias sobre el mismo contenido cuentan como una sola infracción
            const contenido = d.idPublicacion ? `p${d.idPublicacion}` : `c${d.idComentario}`
            r.confirmadas.add(contenido)
            // Solo cuentan las resueltas dentro de la ventana de vigencia
            if (d.fechaResolucion && d.fechaResolucion >= limite) r.vigentes.add(contenido)
        }
    }

    // Pasa los Set a números para que las vistas no tengan que contarlos
    const resultado = new Map()
    for (const [id, r] of acumulado) {
        resultado.set(id, { total: r.total, pendientes: r.pendientes, confirmadas: r.confirmadas.size, vigentes: r.vigentes.size })
    }
    return resultado
}

// ¿El contenido tiene denuncias pendientes o confirmadas? Si sí, es prueba y no se edita ni se borra
export async function tieneDenunciaActiva(campo, id) {
    const denuncia = await Denuncia.findOne({
        where: { [campo]: id, estado: { [Op.in]: ['pendiente', 'confirmada'] } },
        attributes: ['idDenuncia']
    })
    return Boolean(denuncia)
}