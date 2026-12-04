// Lee la imagen elegida, la muestra en pantalla y la deja como base64 en el input oculto
const inputAvatar = document.getElementById('avatar')
const inputBase64 = document.getElementById('avatarBase64')
const preview = document.getElementById('avatarPreview')

inputAvatar.addEventListener('change', (e) => {
    const file = e.target.files[0]
    if (!file) return

    // Solo imágenes de hasta 2MB
    if (!file.type.startsWith('image/') || file.size > 2000000) {
        alert('El avatar debe ser una imagen de hasta 2MB')
        inputAvatar.value = ''
        return
    }

    const reader = new FileReader()
    reader.onload = () => {
        inputBase64.value = reader.result
        preview.src = reader.result
        preview.style.display = 'block'
    }
    reader.readAsDataURL(file)
})