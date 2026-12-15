-- Restricciones de integridad extra (se aplican después de crear las tablas).
-- Cada bloque es independiente (los separa una línea con solo tres símbolos: guión, guión y numeral) y se puede ejecutar más de una vez.

-- ===== ÚNICAS: evitan duplicados aunque falle la validación de la app =====

--#
-- Un usuario no puede seguir dos veces al mismo usuario
CREATE UNIQUE INDEX IF NOT EXISTS unique_seguidor
    ON "Seguidores" ("idUsuario", "idUsuarioSeguido");

--#
-- Un usuario valora una sola vez cada publicación
CREATE UNIQUE INDEX IF NOT EXISTS unique_valoracion_usuario_publicacion
    ON "Valoracion" ("idUsuario", "idPublicacion");

--#
-- Un usuario no puede denunciar dos veces la misma publicación
CREATE UNIQUE INDEX IF NOT EXISTS unique_denuncia_usuario_publicacion
    ON "Denuncia" ("idUsuario", "idPublicacion");

--#
-- Un usuario no puede denunciar dos veces el mismo comentario
CREATE UNIQUE INDEX IF NOT EXISTS unique_denuncia_usuario_comentario
    ON "Denuncia" ("idUsuario", "idComentario");

--#
-- No hay etiquetas repetidas
CREATE UNIQUE INDEX IF NOT EXISTS unique_etiqueta
    ON "Etiqueta" ("etiqueta");

-- ===== CHECK: reglas de los datos que la base también hace cumplir =====

--#
-- La valoración va de 1 a 5
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_valoracion_puntuacion') THEN
        ALTER TABLE "Valoracion" ADD CONSTRAINT chk_valoracion_puntuacion
            CHECK ("puntuacion" BETWEEN 1 AND 5);
    END IF;
END $$;

--#
-- Un usuario no puede seguirse a sí mismo
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_seguidores_no_a_si_mismo') THEN
        ALTER TABLE "Seguidores" ADD CONSTRAINT chk_seguidores_no_a_si_mismo
            CHECK ("idUsuario" <> "idUsuarioSeguido");
    END IF;
END $$;

--#
-- Una denuncia es de una publicación o de un comentario, nunca de las dos cosas ni de ninguna
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_denuncia_un_solo_objetivo') THEN
        ALTER TABLE "Denuncia" ADD CONSTRAINT chk_denuncia_un_solo_objetivo
            CHECK (num_nonnulls("idPublicacion", "idComentario") = 1);
    END IF;
END $$;

--#
-- La denuncia solo puede estar pendiente, confirmada o descartada
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_denuncia_estado') THEN
        ALTER TABLE "Denuncia" ADD CONSTRAINT chk_denuncia_estado
            CHECK ("estado" IN ('pendiente', 'confirmada', 'descartada'));
    END IF;
END $$;

--#
-- Una imagen con copyright siempre lleva marca de agua
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_imagen_copyright_con_marca') THEN
        ALTER TABLE "Imagen" ADD CONSTRAINT chk_imagen_copyright_con_marca
            CHECK (NOT COALESCE("copyright", false) OR COALESCE("watermark", false));
    END IF;
END $$;

--#
-- Tipo y estado de los mensajes
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_mensajes_tipo_estado') THEN
        ALTER TABLE "Mensajes" ADD CONSTRAINT chk_mensajes_tipo_estado
            CHECK ("tipo" IN ('texto', 'solicitud')
                   AND ("estado" IS NULL OR "estado" IN ('pendiente', 'cedida', 'cancelada')));
    END IF;
END $$;
