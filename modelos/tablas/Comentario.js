import { Model, DataTypes } from "sequelize";
import sequelize from "../config.js";
import Usuario from "./Usuario.js";

export class Comentario extends Model { }

Comentario.init(
    {
        idComentario: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        comentario: {
            type: DataTypes.STRING,
            allowNull: false
        },
        idUsuario: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: Usuario,
                key: 'idUsuario'
            }
        },
        fecha: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW
        },
        // true cuando el admin confirma una denuncia: el contenido no se muestra pero se conserva como prueba
        oculto: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
    },
    {
        sequelize,
        modelName: "Comentario",
        tableName: "Comentario",
        createdAt: true,
        deletedAt: true,
        updatedAt: false
    }
);

export default Comentario