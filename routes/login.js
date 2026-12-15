import { Router } from "express"
import { 
    ingresarFormulario, 
    ingresarUsuario, 
    registrarseFormulario, 
    registrarseUsuario, 
    cerrarSesion 
} from "../controler/login.js"
import { mostrarHome } from '../controler/home.js'
import { authOpcional } from '../middleware/autentificacion.js'

const loginRouter = Router()

// Página principal: pública, pero si hay sesión reconoce al usuario
loginRouter.get('/', authOpcional, mostrarHome)

loginRouter.get('/ingresar', ingresarFormulario)

loginRouter.post('/ingresar', ingresarUsuario)

loginRouter.get('/registrarse', registrarseFormulario)

loginRouter.post('/registrarse', registrarseUsuario)

loginRouter.get('/cerrarSesion', cerrarSesion)

export default loginRouter