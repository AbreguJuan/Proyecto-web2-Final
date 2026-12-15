// Si es true, una imagen con marca de agua pero sin copyright también es pública.
// Con false, solo es pública la imagen sin copyright y sin marca de agua
export const PUBLICA_CON_MARCA = false

// Una publicación es pública si tiene imágenes y ninguna está protegida.
// Con una sola imagen protegida, toda la publicación se considera privada
export function esPublica(post) {
    const imagenes = post.Imagens || []
    return imagenes.length > 0 && imagenes.every(img => !img.copyright && (PUBLICA_CON_MARCA || !img.watermark))
}