---
title: "Conexiones MCP"
---

Conecta MCP para permitir que el agente utilice herramientas proporcionadas por otro servicio, como una herramienta de búsqueda para tu base de conocimientos interna. Para reutilizar un flujo de trabajo, crea una [habilidad](guide:skills/).

Habilitar **conexiones MCP** bajo **Administración → Características disponibles**. Seleccione un [model](guide:models/) con soporte de herramientas. Utilice Streamable HTTP para un servicio con URL. Para un programa que se ejecuta en un espacio de trabajo, seleccione stdio y habilite también **Código**.

## Conectar un servicio HTTP

1. Abrir **Extensiones → MCP → Añadir MCP**. Seleccione quién puede usar la conexión. Por defecto es personal. Compartir con un proyecto requiere acceso de escritura. Los administradores pueden añadir conexiones para toda la organización. El público verá la configuración de la conexión. Cada persona proporciona sus propias credenciales.
2. Ingrese un nombre de hasta 100 caracteres y seleccione **Streamable HTTP**. Bajo **Punto final de MCP**, ingrese la URL final del servicio (hasta 2.000 caracteres), como `https://example.org/mcp`. Incluya la ruta del endpoint. Omita nombres de usuario, contraseñas, parámetros de consulta después de `?` y fragmentos después de `#`. Se bloquean las redirecciones.:
3. Deje **Herramientas permitidas** en blanco si aún no conoce los nombres exactos. Esto bloqueará todas las llamadas. Mantenga **Disponible en el chat** marcado y seleccione **Guardar**.:
4. Si el servicio requiere autorización, conecte su cuenta en la tarjeta MCP. Salte este paso para un servicio público.:
5. Seleccione **Configurar → Descubrir usando mi clave**. El descubrimiento consulta el punto final guardado. Seleccione solo las herramientas que necesita y guárdelas. Comience con una herramienta de solo lectura. **Permitir todas las herramientas descubiertas** reemplaza su selección con la lista completa, que puede incluir operaciones de escritura.

También puede ingresar nombres exactos, uno por línea. Utilice hasta 2.000 nombres únicos de 1 a 64 caracteres. Utilice letras A-Z o a-z, dígitos, `-`, `_` y `.`. Descubrir o actualizar herramientas no otorga acceso.

### Clave personal o OAuth

- Para OAuth, seleccione **Conectar OAuth → Abrir autorización**, complete el inicio de sesión en el sitio web del servicio, vuelva a Runóza y seleccione **Listo**. Para cambiar cuentas, use **Reconectar OAuth**.
- Para un token, selecciona **Mi clave** o **Cambiar mi clave**. Pega solo el token (hasta 8.000 caracteres) en **Bearer token**, sin el prefijo `Bearer`. Selecciona **Guardar**. Guardar un campo vacío elimina tu clave. **Cancelar** lo mantiene sin cambios.
- Si configuras ambos métodos, la autorización OAuth disponible tiene prioridad. Para eliminar ambos, desconecta OAuth y elimina el token por separado.

Borrar **Disponible en el chat** y guardar desactiva la conexión para todos los usuarios que la utilizan. Para desactivarla solo para usted, elija **Extensiones → Gestionar → Catálogo → Para mí** y desactive la conexión en la lista. Renombrar o desactivar una conexión conserva las credenciales. Guardar un transporte, punto de finalización o comando diferente borra la caché de herramientas y elimina las claves y las credenciales OAuth **para todos los usuarios de esa conexión**. Vuelva a autorizar y actualice las herramientas después de realizar un cambio.

## Permitir una dirección interna

Por defecto, Runóza se conecta a servicios HTTPS públicos en el puerto 443. El servidor debe poder resolver el host a IPv4 y acceder a él. En Compose, `localhost` se refiere al contenedor que llama. Utilice una dirección accesible tanto desde la API como desde el worker. Para HTTP, una red interna o un puerto diferente, un administrador del sistema abre **Administración → MCP**. Bajo **Orígenes MCP internos permitidos**, ingrese hasta 100 orígenes de confianza, uno por línea. Incluya solo el esquema, el host y el puerto.:

| Dónde ingresarlo: | Ejemplo: |
| --- | --- |
| Lista de administración: | `http://192.168.1.100:9584` |
| Punto de conexión: | `http://192.168.1.100:9584/mcp` |

Omite comodines, rutas y secretos de la lista de permisos. Seleccione **Guardar**. Los cambios se aplican sin reiniciar, incluidas las solicitudes posteriores en sesiones abiertas. Eliminar la lista quita las excepciones de la organización. Las entradas adicionales de `MCP_ALLOWED_INTERNAL_ORIGINS` aparecen como solo lectura. En el entorno del servidor, separe los orígenes con comas. Si OAuth usa un host separado, añada su origen exacto a `MCP_OAUTH_ALLOWED_ORIGINS` también. Esta lista no otorga acceso de red por sí sola.

## Ejecutar un programa por stdio

Selecciona **Extensiones → MCP → Añadir MCP → stdio · en el espacio de trabajo**. Instala el programa y las dependencias en el objetivo [espacio de trabajo](guide:workspace/) primero. Bajo **Comandos y argumentos**, introduce el ejecutable en la primera línea y cada argumento en una línea separada. Usa hasta 32 líneas de 2.000 caracteres cada una. Mantén los secretos fuera de los argumentos. Para un servidor instalado invocado como `node server.mjs`, introduce

```text
node
server.mjs
```

Ingrese los nombres exactos de las herramientas permitidas y guárdelas. El programa comienza cuando se solicita en un espacio de trabajo adecuado. La ejecución del servidor requiere Open Terminal. Para el trabajo local, conecte [desktop app](guide:desktop/) y seleccione una carpeta en el dispositivo derecho en el chat.

### Conectar una configuración local

Añade una definición a tu usuario `config.toml` o a `.runoza/config.toml` en el espacio de trabajo seleccionado. El ejemplo utiliza una variable de entorno llamada `MY_MCP_TOKEN` en el dispositivo. Reemplaza `search` con el nombre de tu herramienta.:

```toml
[mcp_servers.docs]
command = "node"
args = ["server.mjs"]
allowed_tools = ["search"]
env = { TOKEN = "env:MY_MCP_TOKEN" }
```

Para stdio, establece `cwd` en un subdirectorio de espacio de trabajo utilizando una ruta relativa sin `..`. En `env`, usa referencias como `env:MY_MCP_TOKEN` únicamente. Ambos nombres de variable deben comenzar con una letra ASCII o un guion bajo y también pueden contener dígitos después del primer carácter. Para HTTP, reemplaza `command`, `args`, `env` y `cwd` con `url = "https://example.org/mcp"`. El servidor Runóza se conecta sin un enlace de dispositivo. Para cualquiera de los transportes, `enabled = false` deshabilita la conexión y un `allowed_tools` vacío bloquea las llamadas.:

En la aplicación de escritorio, abra **Extensiones → Gestionar → Fuentes locales → Actualizar**. Seleccione **Conectar** en la entrada. Revise el comando, los argumentos, el directorio de trabajo, las referencias a variables y el alcance de la instalación, luego confirme. Runóza registra las referencias a variables y resuelve los valores en el dispositivo. El programa local recibe los valores y puede incluirlos en su salida. Conecte solo programas que confíe. Actualice el registro después de los cambios de configuración. Una conexión stdio vinculada a un dispositivo puede ser personal o compartida con un proyecto. Requiere un espacio de trabajo en ese dispositivo.:

En el [CLI](https://github.com/liderman/runoza/blob/main/docs/extensions-guide.md#cli-and-local-sources), `mcp list --local` muestra entradas locales y `mcp test docs --local` inicia el programa guardado en la carpeta actual para verificar la conexión y la lista de herramientas. Vista previa de importaciones TOML o JSON compatibles con `mcp import ./mcp.json`. Añade `--apply` para guardar entradas en el `config.toml` del usuario o incluye `--scope project` para escribir en `.runoza/config.toml` en la carpeta actual. Revisa conflictos de nombres antes de reemplazar entradas con `--replace`. Conecta las entradas bajo Fuentes locales.:

## Verificar acceso en un chat:

Abre **Extensiones → Gestionar → Catálogo**, selecciona el proyecto y verifica **Alcance de configuración**. Cambiar de proyecto restablece el alcance a **Para mí**. El habilitado tiene efecto inmediato. La configuración de proyectos compartidos requiere acceso de escritura. La configuración de organización requiere un administrador del sistema. La tarjeta muestra tu acceso efectivo después de las restricciones de organización.:

La pestaña **Activado** muestra las extensiones activadas para usted. La disponibilidad también depende de la configuración del servidor, del espacio de trabajo y del dispositivo. Para HTTP, seleccione **Actualizar herramientas**. Compare the counts of allowed tools and schemas in your cache. **Fijar** preloads available schemas and becomes available once you have schemas to load. Without pinning, the agent requests schemas when needed. Authorization and [action approvals](guide:permissions/) are separate checks.

En un chat, abre el menú de añadir → **Conexiones MCP → Probar**. Edita el ejemplo, como “Usa la base de conocimientos para encontrar la política de devoluciones y dame su enlace. Deja todo sin cambios.” Envíalo y revisa la herramienta en el historial de actividad. Si el agente buscó el catálogo o consultó un esquema, verifica una llamada de herramienta MCP separada y su resultado. Si una conexión cae durante una escritura, verifica el resultado externo antes de reintentar.

### Si una herramienta hace una pregunta

Abre el chat marcado. Verifica el servidor, la herramienta y la pregunta en la tarjeta de actividad. Solo el propietario de la ejecución puede enviar una respuesta, rechazar o cancelar. Los formularios soportan hasta 16 campos. Una herramienta puede pedir texto de hasta 4.000 caracteres, una fecha, un número, un entero, una respuesta de sí o no o una opción única. Un asterisco marca los campos obligatorios. Revisa los límites y los valores prellenados. Limpia los campos opcionales para omitirlos.

**Enviar respuesta** pasa los valores a la herramienta. **Rechazar** y **Cancelar** informan a la herramienta tu elección sin enviar valores de campo. Para terminar toda la ejecución, selecciona **Detener respuesta** en el chat. Una respuesta proporciona datos a la llamada actual sin otorgar permisos adicionales. Introduce contraseñas y claves solo en la configuración de conexión.

Habilitar **Preguntas desde herramientas MCP** en **Administración → Características disponibles**. Los formularios no están disponibles en Acceso completo y [tareas](guide:schedules/). La ventana de respuesta predeterminada es de 120 segundos. Establezca `MCP_FORM_TIMEOUT_SECONDS` en el entorno del trabajador como un entero entre 5 y 300. Puede reabrir un chat mientras la llamada está activa. Los formularios caducados ya no aceptan respuestas.
