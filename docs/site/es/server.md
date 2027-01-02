---
title: "Configuración del servidor"
---

Comienza con [instalación](guide:install/). Una implementación estándar requiere los seis secretos en `.env`. Estas configuraciones adicionales se aplican a la versión `compose.yaml`. Edítalas en el directorio de instalación. Ver [roles](guide:team/) para acceder a la configuración web.

## Dirección y conectividad

- `BIND_ADDRESS` y `PORT` establecen la unión del host. Utilice `127.0.0.1` y `3000` para trabajo local o un proxy en el mismo host. Si el puerto está ocupado, cámbielo y verifique la configuración del proxy.
- Establezca `PUBLIC_ORIGIN` en el origen exacto del navegador, incluyendo el esquema y cualquier puerto no estándar, sin ruta ni barra final. HTTP solo se acepta para `localhost`, `127.0.0.1` y `[::1]`. Para otros hosts utilice HTTPS, por ejemplo `https://ai.example.org`. Redirija las solicitudes al puerto Runóza. Verifique una respuesta en tiempo real y la conexión terminal. Desactive el almacenamiento por proxy para los flujos de eventos HTTP para que las respuestas aparezcan a medida que se generan.
- Para [Artefactos](guide:artifacts/), usa el mismo `PUBLIC_ORIGIN` para la API y el worker. Dirige `/a/` a la API sin caché y conserva los encabezados de seguridad. Excluye del registro las URL temporales de archivos.
- Para un error de origen, compare la barra de direcciones con `PUBLIC_ORIGIN`. Después de cambiarlo, verifique también [OIDC callback](guide:team/). Mantenga `OIDC_ALLOW_INSECURE_HTTP=false` en producción.

## Base de datos y archivos

Por defecto, `COMPOSE_PROFILES=local-db,local-storage` inicia PostgreSQL y RustFS. Configure servicios externos antes de la instalación. Cambiar un endpoint por sí solo no mueve los datos existentes. [Realice una copia de seguridad](guide:upgrades/) de una instalación funcional primero.

| Servicio | Configuración |
| --- | --- |
| PostgreSQL externo | Elimina `local-db` de los perfiles. Configura `DATABASE_URL` con el host, puerto, base de datos y credenciales. Otorga al usuario de la base de datos los permisos para las migraciones.: |
| S3 externo | Elimina `local-storage`. Configura `S3_ENDPOINT` con el esquema, un `S3_BUCKET` dedicado, `S3_REGION`, `S3_ACCESS_KEY` y `S3_SECRET_KEY`. Mantén `S3_PATH_STYLE=true` para `host/bucket/key`. Usa `false` para `bucket.host/key`.: |
| Ambos externos | Deja `COMPOSE_PROFILES=` vacío y configura ambas conexiones. Verifica la conectividad desde los contenedores, sube un archivo pequeño y descárgalo.: |

Dedique almacenamiento a cada instalación. Limpieza elimina objetos que faltan en la base de datos. Mantenga `SECRETS_KEY` y `PROVIDER_SECRETS_KEY` a través de movimientos y actualizaciones. Perderlos puede hacer que las configuraciones encriptadas sean inaccesibles.

## Terminal compartida

`TERMINAL_MEMORY=2g` y `TERMINAL_CPUS=2` limitan todo el contenedor. Para el servicio empaquetado, deje `SHARED_TERMINAL_URL` y `SHARED_TERMINAL_API_KEY` sin establecer. La tarea `terminal-init` crea una clave. Para apuntar al trabajador a un Open Terminal externo, establezca ambas variables. El terminal empaquetado y su tarea de inicialización aún se inician en el proyecto Compose estándar. Para `SHARED_TERMINAL_URL` use un origen HTTP o HTTPS sin credenciales, ruta, consulta o fragmento. Proporcione una clave de API de una sola línea con al menos 32 caracteres de longitud. Utilice una instancia dedicada con `OPEN_TERMINAL_MULTI_USER=true` y un `OPEN_TERMINAL_USER_PREFIX` vacío. Un proxy entre el trabajador y Open Terminal debe soportar conexiones WebSocket. Verifique [ejecución y persistencia de archivos](guide:workspace/) en un chat de prueba.:

## Características opcionales

| Variable | Cuándo cambiarlo |
| --- | --- |
| `RUNOZA_MAX_SUBAGENT_DEPTH` | Profundidad inicial de delegación de 0 a 16, normalmente 4. Una vez guardada para una organización, ajústela en [Asistente](guide:assistant/). |
| `RUNOZA_READ_BATCH` | Habilitar lecturas agrupadas de resultados guardados y metadatos. |
| `RUNOZA_MODEL_JOURNAL` | Habilitar límites de ronda guardados y recuperación limitada tras interrupciones. |
| `RUNOZA_RESEARCH` | Habilitar junto al diario para [investigadores](guide:agents/) de solo lectura. |
| `RUNOZA_ROLLBACK_PREVIEW` | Verificar [revisiones](guide:workspace/) antiguas guardadas a través de la API sin escrituras. Esto no añade controles a la interfaz. |
| `RUNOZA_ROLLBACK_APPLY` | Habilitar junto a la vista previa para permitir restauraciones de archivos confirmadas por separado. |
| `RUNOZA_SKILL_DIRECTORIES` | Establecer directorios visibles para la API para [habilidades y conjuntos](guide:skills/). Montar también los directorios en el contenedor. |
| `MCP_ALLOWED_INTERNAL_ORIGINS`, `MCP_OAUTH_ALLOWED_ORIGINS` | Excepciones para servicios internos y puntos finales HTTPS OAuth adicionales. Vacío por defecto. Consulte [Formato MCP y acceso](guide:extensions/). |
| `MCP_CATALOG_MAX_TOOLS` | Herramientas máximas en un catálogo de conexiones. Acepta 1–20.000, normalmente 2.000. Los catálogos más grandes son rechazados. |
| `MCP_FORM_TIMEOUT_SECONDS` | Espera 5–300 segundos para una respuesta de formulario MCP, por defecto 120. |

Los interruptores de lecturas por lotes, diario, investigación y deshacer están desactivados por defecto. Por ejemplo, para permitir comprobaciones de deshacer sin escrituras, agregue o actualice los siguientes valores en `.env`.

```dotenv
RUNOZA_ROLLBACK_PREVIEW=true
RUNOZA_ROLLBACK_APPLY=false
```

## Versiones de contenedor

El archivo de lanzamiento proporciona imágenes para Runóza, PostgreSQL, RustFS y Open Terminal. El digest de RustFS se establece directamente en el archivo Compose. Deje `RUNOZA_IMAGE`, `POSTGRES_IMAGE` y `SHARED_TERMINAL_IMAGE` sin establecer para una instalación estándar. Para un registro privado, especifique copias verificadas con versiones y digests coincidentes. Revise todas las sobreescripciones durante la actualización. Una `RUNOZA_IMAGE` antigua en el entorno tiene prioridad sobre el nuevo archivo de lanzamiento.

## Aplicar cambios

Espera a que termine el trabajo activo. Mantenga el nombre original del proyecto Compose y cualquier superposición de configuración. Para una instalación estándar, ejecute estos comandos desde su directorio.

```sh
docker compose config --quiet &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

`/health/live` comprueba el proceso de la API. `/health/ready` comprueba el esquema de la base de datos, el almacenamiento de objetos y el latido del trabajador. Si devuelve 503, verifica esas tres dependencias. Una vez listo, intenta una solicitud de chat. Para fallos de inicio, inspecciona `docker compose logs --tail 100 migrate api worker` localmente. Para problemas de terminal, revisa `terminal-init terminal worker`. `LOG_LEVEL` acepta `info` por defecto, además de `debug`, `warn` y `error`. Mantén los registros crudos y `.env` privados. Sigue [instrucciones de actualización](guide:upgrades/) al cambiar versiones.

## Memoria

[Memoria personal y de proyecto](guide:memory/)

Compose utiliza PostgreSQL 18 con pgvector instalado. Haz una copia de seguridad antes de actualizar. En **Estado**, activa pgvector y asigna un modelo de vectores. Una base externa requiere la extensión compatible y permisos para activarla. Durante la reconstrucción o sin extensión, la búsqueda de texto completo sigue disponible. Cambiar de modelo inicia un índice nuevo aunque la dimensión sea la misma.
