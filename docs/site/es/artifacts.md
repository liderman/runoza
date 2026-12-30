---
title: Artefactos
---

## Publicar desde el chat

En modo **Código**, pide «Usa la habilidad artifacts para publicar un panel privado llamado Cielo con index.html, estilos, un script y un logotipo. Devuélveme el enlace». Activa Código y MCP. La [habilidad](guide:skills/) fija seis herramientas integradas. No necesitas conectar un servidor MCP externo. Se aplican las [reglas de aprobación](guide:permissions/) habituales.

En **Artefactos**, busca por nombre, descripción o autor y consulta las fechas de creación y actualización. Pega el enlace o `/a/nombre-hash/` en el chat y describe los cambios. La versión publicada sigue disponible mientras se edita el borrador. Al volver a publicar se conserva el enlace.

En un chat personal del servidor, el [revisor](guide:review/) puede aprobar la publicación de una aplicación de uso exclusivo tuyo. Incluye el enlace para pedir cambios. Las aplicaciones compartidas, los cambios de acceso y los borradores con cambios de otra sesión requieren tu confirmación.

## Elegir quién puede abrir el enlace

El propietario pulsa **Compartir**, elige el acceso y guarda. La opción inicial es **Solo yo**. **Mi organización** permite leer a miembros que hayan iniciado sesión. **Cualquiera con el enlace** permite el acceso sin iniciar sesión. Para enlaces restringidos, inicia sesión en el mismo servidor desde el navegador que abre el enlace.

Introduce el correo de un miembro. El **Lector** ve los archivos publicados. El **Editor** también puede modificar borradores y publicar. Solo el propietario administra el acceso y elimina la aplicación. Las invitaciones se mantienen al cambiar el acceso general. Revócalas una a una o pide explícitamente al agente que deje el acceso solo para ti y revoque todas las invitaciones. El agente puede habilitar la lectura para la organización. El acceso anónimo se habilita en la interfaz.

## Preparar archivos

Coloca `index.html` en la raíz y usa rutas relativas. Incluye scripts, estilos, imágenes y fuentes locales. El entorno aislado bloquea solicitudes externas, envío de formularios, workers y almacenamiento local. Si los recursos privados caducan después de una hora, vuelve a abrir el enlace original. Evita publicar secretos.

El agente usa `artifact_list`, `artifact_create`, `artifact_read`, `artifact_upload`, `artifact_publish` y `artifact_visibility`. Se admiten 64 cambios por lote y hasta 256 archivos con un total de 64 MiB por borrador. El servidor guarda los archivos en S3 y comprueba el acceso en cada solicitud. Se permiten hasta 1000 aplicaciones y 1 GiB de archivos de artefactos por organización, incluidos los borradores.
