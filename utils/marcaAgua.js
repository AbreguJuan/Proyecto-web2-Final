import sharp from 'sharp'

// Escapa caracteres especiales para poder meter el texto dentro del SVG
function escaparXml(texto) {
    return texto
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

// Graba un texto repetido en diagonal sobre la imagen y devuelve la imagen nueva
export async function aplicarMarcaDeAgua(buffer, texto) {
    // rotate() respeta la orientación de las fotos de celular antes de medir
    const base = await sharp(buffer).rotate().toBuffer()
    const { width, height } = await sharp(base).metadata()

    // El tamaño del texto depende del ancho de la imagen
    const tamano = Math.max(16, Math.round(width / 18))
    const anchoTexto = Math.round(tamano * 0.65 * texto.length) + tamano * 2
    const textoSeguro = escaparXml(texto)

    // Repite el texto formando una grilla que cubre toda la imagen
    const repeticiones = []
    for (let y = -height; y < height * 2; y += tamano * 4) {
        for (let x = -width; x < width * 2; x += anchoTexto) {
            repeticiones.push(`<text x="${x}" y="${y}">${textoSeguro}</text>`)
        }
    }

    // Blanco semitransparente con borde oscuro: se ve sobre fondos claros y oscuros
    const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <g transform="rotate(-30 ${width / 2} ${height / 2})"
           font-size="${tamano}" font-family="sans-serif" font-weight="bold"
           fill="white" fill-opacity="0.5" stroke="black" stroke-opacity="0.35" stroke-width="1">
            ${repeticiones.join('')}
        </g>
    </svg>`

    // Pega el SVG encima de la imagen y devuelve el resultado
    return sharp(base).composite([{ input: Buffer.from(svg) }]).toBuffer()
}