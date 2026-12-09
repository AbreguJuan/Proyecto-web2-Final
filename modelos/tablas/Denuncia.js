import { Model, DataTypes } from "sequelize";
import sequelize from "../config.js";
import Usuario from "./Usuario.js";
import Publicacion from "./Publicacion.js";
import Comentario from "./Comentario.js";

export class Denuncia extends Model { }

Denuncia.init(
    {
        idDenuncia: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        motivo: {
            type: DataTypes.STRING,
            allowNull: false
        },
        descripcion: {
            type: DataTypes.STRING,
            allowNull: true
        },
        fecha: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW
        },
        // Estado de la denuncia: 'pendiente' o 'descartada'
        estado: {
            type: DataTypes.STRING(20),
            defaultValue: 'pendiente'
        },
        idUsuario: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: Usuario,
                key: 'idUsuario'
            }
        },
        idPublicacion: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: Publicacion,
                key: 'idPublicacion'
            }
        },
        idComentario: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: Comentario,
                key: 'idComentario'
            }
        },
        // Explicación del admin sobre su decisión
        respuesta: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        // Cuándo se resolvió. Para las confirmadas, de acá se cuenta la caducidad
        fechaResolucion: {
            type: DataTypes.DATE,
            allowNull: true
        },
        // Autor del contenido denunciado (para llevar su registro de infracciones)
        idDenunciado: {
            type: DataTypes.INTEGER,
            allowNull: true
        },
    },
    {
        sequelize,
        modelName: "Denuncia",
        tableName: "Denuncia",
        createdAt: true,
        deletedAt: true,
        updatedAt: false
    }
);

export default Denuncia