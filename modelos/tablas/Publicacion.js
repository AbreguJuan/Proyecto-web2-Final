import { Model, DataTypes } from "sequelize";
import sequelize from "../config.js";

export class Publicacion extends Model { }

Publicacion.init(
    {
        idPublicacion: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        titulo: {
            type: DataTypes.STRING,
            allowNull: false
        },
        contenido: {
            type: DataTypes.TEXT,
            allowNull: false
        },
        fecha: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW
        },
        // Si es true, nadie puede agregar comentarios nuevos
        comentariosCerrados: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        // true cuando el admin confirma una denuncia: el contenido no se muestra pero se conserva como prueba
        oculto: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
    },
    {
        sequelize,
        modelName: "Publicacion",
        tableName: "Publicacion",
        createdAt: true,
        deletedAt: true,
        updatedAt: false
    }
);

export default Publicacion