import { Model, DataTypes } from "sequelize";
import sequelize from "../config.js";
import Usuario from "./Usuario.js";

export class Mensajes extends Model { }

Mensajes.init(
    {
        idMensaje: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        idUsuarioEmisor: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: Usuario,
                key: 'idUsuario'
            }
        },
        idUsuarioReceptor: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: Usuario,
                key: 'idUsuario'
            }
        },
        chat: {
            type: DataTypes.STRING,
            allowNull: false
        },
        fecha: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW
        },
        // Imagen original adjunta (opcional). La relación con Imagen se define en las asociaciones
        idImagen: {
            type: DataTypes.INTEGER,
            allowNull: true
        },
        // Si el receptor ya abrió la conversación
        leido: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        // Si el emisor editó el mensaje
        editado: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        // Tipo de mensaje: 'texto' (normal) o 'solicitud' (pedido de derechos de autor)
        tipo: {
            type: DataTypes.STRING(20),
            defaultValue: 'texto'
        },
        // Solo para solicitudes: 'pendiente', 'cedida' o 'cancelada'
        estado: {
            type: DataTypes.STRING(20),
            allowNull: true
        },
        // Si el emisor borró el mensaje (el texto se vacía y se muestra un aviso del sistema)
        eliminado: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        }
    },
    {
        sequelize, //necesario para la coneccion a la base de datos
        modelName: 'Mensajes', //nombre del modelo en JavaScript
        tableName: 'Mensajes', //nombre de la tabla en la base de datos
        createdAt: true, //cada vez que cree un mensaje coloca la fecha de creacion
        deletedAt: true, //cada vez que borre un mensaje coloca la fecha de eliminacion
        updatedAt: false
    }
);

export default Mensajes