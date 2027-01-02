---
title: "Copias de seguridad y actualizaciones"
---

Lee las [notas de versión](https://github.com/liderman/runoza/releases) y planifica una ventana de mantenimiento. Deja que las tareas en ejecución y las aprobaciones se completen. Registra el digest actual de la imagen, el nombre del proyecto Compose y cualquier capa superpuesta.:

## Realiza una copia de seguridad consistente

Previene nuevas solicitudes y pausa las tareas programadas. Guarda el anterior `compose.yaml`, las capas superpuestas y `.env` con ambas claves de cifrado. Realiza una captura de estado consistente de la base de datos, los objetos y los volúmenes de terminal (`terminal-home` y `terminal-key`) con los escritores detenidos.:

- **PostgreSQL y RustFS integrados.** El [script de respaldo en el repositorio de fuentes](https://github.com/liderman/runoza/blob/main/docs/operations.md#backup-copy) requiere un contenedor PostgreSQL en ejecución y un volumen RustFS nombrado. Ejecute desde el directorio de instalación con el correcto `BACKUP_PROJECT`. Detiene los escritores y normalmente los reinicia. Configure `BACKUP_KEEP_STOPPED=true` para mantenerlos detenidos tras un respaldo exitoso. Guarde los archivos Compose por separado.:
- **Servicios externos.** Coordine los respaldos de bases de datos externas, cubos y archivos de terminal con sus operadores. El script local no puede capturar una instalación externa.:

Realice respaldos separados de carpetas de escritorio locales. Verifique la restauración en aislamiento antes de actualizar.:

## Actualizar la pila

Verifique el nuevo `compose.yaml` contra los checksums de la versión y reemplace el archivo Compose antiguo. Mantenga el entorno existente. Revise las nuevas variables y elimine o actualice cualquier `RUNOZA_IMAGE` override. Utilice el mismo nombre de proyecto y overlays que antes.

<!-- upgrade -->

Confirme que ambas tareas de inicialización salieron con el código 0. Verifique `/health/ready`, inicie sesión, abra un archivo y ejecute un chat de prueba. Verifique el acceso al terminal, actualice el cliente de escritorio a la misma etiqueta y reanude las agendas que pausó. Si la migración falla, inspeccione los registros y el esquema antes de la restauración. Las imágenes antiguas pueden requerir una restauración completa.

## Si la actualización falla

1. Restringe el acceso durante la investigación. En el directorio de instalación, inspeccione `docker compose ps -a` y `docker compose logs --tail 100 migrate api worker`. Mantenga los detalles de error libres de credenciales e información personal.
2. Para un esquema incompatible, restaure la imagen anterior y el archivo Compose, la base de datos, los objetos, los volúmenes de terminal y las claves originales juntos en un proyecto separado. Inicie solo la API y el trabajador después de restaurar cada componente. Realice copias de seguridad de las carpetas de escritorio por separado.
3. Verifique el inicio de sesión, un chat anterior, la descarga de un archivo, la conexión del modelo, la terminal y el procesamiento de la cola. Evite llamadas externas en vivo y tareas programadas duplicadas durante una simulación de restauración. Cambie el tráfico después de la verificación.

[Referencia técnica en GitHub](https://github.com/liderman/runoza/blob/main/docs/releases.md#deploy-or-upgrade)

## Memoria personal y de proyecto

Crea una copia antes de la migración 068. Los mensajes anteriores se excluyen inicialmente de la memoria. Conserva la versión principal de PostgreSQL. Si activaste pgvector, restaura en una base con esa extensión. Detén los procesos de trabajo y comprueba los lotes pendientes antes de reanudarlos. Para revertir, restaura aplicación, base, almacenamiento y claves desde la misma copia.

[Memoria personal y de proyecto](guide:memory/)
