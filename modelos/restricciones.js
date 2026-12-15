import fs from 'fs'
import sequelize from './config.js'

// Aplica las restricciones de modelos/restricciones.sql (únicas y CHECK).
// Se puede ejecutar muchas veces: cada bloque comprueba si ya existe.
export async function aplicarRestricciones() {
    const texto = fs.readFileSync(new URL('./restricciones.sql', import.meta.url), 'utf8')

    // Los bloques están separados por una línea que dice solo --#
    for (const bloque of texto.split(/^--#\s*$/m)) {
        // Saco los comentarios; si no queda nada, no hay nada que ejecutar
        const sql = bloque.split('\n').filter(l => !l.trim().startsWith('--')).join('\n').trim()
        if (!sql) continue
        try {
            await sequelize.query(sql)
        } catch (error) {
            // Un dato viejo que no cumple la regla no tiene que impedir que arranque la app
            console.warn(`Restricción no aplicada (${sql.split('\n')[0].trim()}): ${error.message}`)
        }
    }
    console.log('Restricciones de la base de datos aplicadas.')
}
