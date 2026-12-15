const fileInput = document.getElementById('img')
const errores = document.getElementById('errores')
const contenedorImgs = document.getElementById('imgsBase64')

const form = document.forms[0]

// Cada elemento: { src, name, licencia }
const arregloImgs = []

// Envía el formulario como JSON (las imágenes van en base64, cada una con su licencia)
form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bodyToSend = {
        imgs: arregloImgs,
        fecha: new Date().toLocaleTimeString(),
        titulo: document.getElementById('titulo').value,
        contenido: document.getElementById('contenido').value,
        etiqueta: document.getElementById('etiqueta').value
    }
    fetch(form.action, {
        method: 'post',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(bodyToSend)
    }).then(() => {
        window.location.assign('/publicaciones')
    }).catch((err) => {
        console.log(err)
    })
})

// Al elegir archivos, los lee y les arma la vista previa con su selector de licencia
fileInput.addEventListener('change', (e) => {
    for (let i = 0; i < e.target.files.length; i++) {
        const file = e.target.files[i]
        if (!validarFile(file)) {
            const li = document.createElement('li')
            li.innerText = `Error imagen ${file.name}`
            errores.appendChild(li)
            continue
        }
        const reader = new FileReader();
        reader.onload = () => {
            // Por defecto la imagen queda sin protección
            const imagen = { src: reader.result, name: file.name, licencia: 'libre' }
            arregloImgs.push(imagen)
            createImgPreview(imagen)
        }
        reader.readAsDataURL(file)
    }
})

// Vista previa de una imagen con su selector de licencia
function createImgPreview(imagen) {
    const caja = document.createElement('div')

    const imgPreview = document.createElement('img')
    imgPreview.src = imagen.src
    imgPreview.style.width = '300px'

    // Selector de licencia: al cambiarlo se actualiza el dato de esa imagen
    const selector = document.createElement('select')
    const opciones = [
        ['libre', 'Sin protección'],
        ['marca', 'Con marca de agua'],
        ['copyright', 'Con copyright (incluye marca de agua)']
    ]
    for (const [valor, texto] of opciones) {
        const opcion = document.createElement('option')
        opcion.value = valor
        opcion.textContent = texto
        selector.appendChild(opcion)
    }
    selector.addEventListener('change', () => {
        imagen.licencia = selector.value
    })

    caja.appendChild(imgPreview)
    caja.appendChild(selector)
    contenedorImgs.appendChild(caja)
}

function validarFile(file) {
    if (!file) return false
    if (file.size > 10000000) {
        console.error('No podes subir mas de 10mb')
        return false
    }
    return true
}