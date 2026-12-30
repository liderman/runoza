---
title: "Conectar un modelo"
---

Un administrador del sistema conecta una API y selecciona los modelos disponibles para la organización. Para la primera respuesta, habilita tanto una conexión como al menos un modelo de chat. Abre **Configuración** en la barra lateral.:

[Configuración de proveedor y endpoints](guide:providers/) · <span id="model-capability-matrix">[Matriz de capacidades del modelo y comparación de APIs](guide:capabilities/)</span> · [Configuración de dictado](guide:dictation/#configuración-de-la-organización) · [Herramientas de imagen](guide:images/):

## Agregar una conexión

1. Selecciona **Proveedores de modelos → Añadir proveedor**. Busca **Plantilla de proveedor** por nombre o URL. Una plantilla rellena el nombre, tipo y URL. Algunos servicios [requieren campos adicionales](guide:providers/). Elige **Servidor personalizado / LiteLLM** para una configuración manual. Asigna un nombre reconocible de hasta 120 caracteres, como GPU Local. Tu equipo lo ve al seleccionar un modelo.
2. Para **OpenRouter**, mantén `https://openrouter.ai/api/v1`. Para **OpenAI-compatible / LiteLLM**, introduce la URL base de la API, que suele terminar en `/v1`. Usa la dirección HTTP o HTTPS final sin redirecciones, credenciales, parámetros de consulta o fragmentos. Runóza añade la ruta de operación, como `/chat/completions` para chat o `/audio/transcriptions` para dictado.
3. Verifique la URL y pegue la **clave API** de su proveedor. Seleccione el preset y el tipo primero, ya que cambiar cualquiera de ellos borrará el campo de clave. Para un servidor compatible que acepta solicitudes sin clave, seleccione explícitamente **Este servidor no requiere autenticación**.
4. Deja **Activado** marcado y selecciona **Guardar proveedor**. Runóza guarda la conexión y solicita el catálogo donde sea posible. **Probar catálogo** repite la descubierta sin actualizar la lista. **Probar respuesta** envía un mensaje corto al modelo seleccionado. [Probar una respuesta puede generar cargos](guide:providers/#conectar-y-probar).

**Para chat**, elija **Administrar modelos** y active un modelo. Si el proveedor no tiene catálogo, [añada el modelo por ID](#curar-el-catálogo). Inicie un [chat](guide:chat/), seleccione ese modelo y pida un resumen de un párrafo de muestra corto.

**Para la dictado**, vaya directamente a [configuración de reconocimiento de voz](guide:dictation/#configuración-de-la-organización). Una conexión que solo se usa para la dictado necesita solo la operación `/audio/transcriptions`.

**Para Docker Desktop.** Si la API se ejecuta en tu host y Runóza se ejecuta en un contenedor, intenta `http://host.docker.internal:11434/v1` con tu propio puerto. Asegúrate de que la API acepte conexiones desde el contenedor. Dentro de un contenedor, `localhost` se refiere a ese contenedor.

**Para reemplazar una clave**, elige **Editar**, introduce la nueva clave y guarda. Dejarla en blanco en la misma URL mantiene la clave encriptada. Cambiar la URL requiere introducir la clave nuevamente. Guardar con la opción de sin autenticación elimina la clave antigua. La casilla comienza desmarcada cada vez que abres el formulario. Deja la clave en blanco para conservar la configuración actual en la misma dirección. Para suspender todos los modelos en la conexión, desmarca **Habilitado** y guarda. Se conservan las configuraciones del modelo. Los administradores aún pueden probar el catálogo y las respuestas del modelo en conexiones deshabilitadas. El contador en su tarjeta muestra cuántos modelos están habilitados, incluidos los modelos solo de imagen.

Runóza identifica las solicitudes de modelos y catálogos usando `User-Agent` con el valor `Runoza (+https://runoza.app)`. Las solicitudes directas a OpenRouter también incluyen `HTTP-Referer` establecido en `https://runoza.app` y `X-OpenRouter-Title` establecido en `Runoza`. OpenRouter puede agregar el uso a través de instalaciones en una [página de aplicación pública](https://openrouter.ai/docs/app-attribution). Estos encabezados no contienen URL de instalación, nombre de usuario o ID de conversación. Un proxy controla qué encabezados llegan a su proveedor de origen.

## Curar el catálogo

Abre **Configuración → Modelos**. Al abrir esta sección, se actualizan los catálogos faltantes y los que tienen más de 24 horas. Selecciona **Actualizar** junto a un proveedor para actualizar inmediatamente. Si la descubierta falla, el catálogo anterior permanece disponible. Una actualización preserva los IDs anteriores, los estados habilitados y la configuración manual. Los nuevos modelos comienzan deshabilitados.

![Una GPU interna y OpenRouter en el catálogo de modelos](/models-es.webp)

- **Búsqueda** coincide con nombres, IDs, grupos, conexiones y capacidades mostradas. Intente buscar **Razonamiento** o **Edición de imágenes**. Cambiar la búsqueda elimina cualquier selección. Los conteos de grupo muestran los modelos habilitados de todos los resultados coincidentes.
- **El interruptor a la derecha** cambia inmediatamente la disponibilidad para un modelo. Las casillas de verificación a la izquierda seleccionan filas para **Habilitar** y **Deshabilitar**. **Seleccionar coincidencias** incluye todas las coincidencias, incluso fuera del área visible.
- **Activar grupo** y **Desactivar grupo** afectan inmediatamente a todas las coincidencias en ese grupo, independientemente de las casillas de verificación. Con una búsqueda vacía, afectan a todo el grupo. Una sola acción soporta hasta 2.000 modelos. Refine tu búsqueda para catálogos más grandes.
- **Agregar por ID** funciona para APIs sin descubrimiento de modelos. Elige una conexión, copia el identificador exacto de la API (hasta 200 caracteres) y selecciona **Agregar**. Activa la nueva entrada. Si el ID ya existe en esta conexión, haz clic en su nombre para editarlo. Añadirlo de nuevo reinicia la configuración manual.

## Revisar los detalles del modelo

Haz clic en el nombre del modelo. Donde esté disponible, el diálogo muestra los tipos de entrada y salida admitidos, el soporte de herramientas y los precios de referencia por millón de tokens, incluidas las tasas de caché. Verifica los precios reales y el acceso contra tu plan de proveedor.

| Campo | Qué introducir |
| --- | --- |
| Grupo | Un nombre compartido de hasta 100 caracteres para organizar las entradas del catálogo. Bórralo para agrupar automáticamente por datos del proveedor o ID del modelo. |
| Tokens de contexto del modelo | La ventana total de entrada y salida, desde 1,024 hasta 2,147,483,647 tokens. Introduce la ventana real para un alias local. Déjalo en blanco para el valor del catálogo. Para APIs compatibles, Runóza también verifica los datos de referencia. Si es desconocido, Runóza asume 131,072 tokens. |
| Tokens de salida máximos | Un entero positivo. Deja espacio para la pregunta, el historial, las herramientas y un margen de seguridad. El razonamiento puede contar hacia el resultado. Limpia el campo para restaurar el límite del catálogo. |

Si el límite de salida es desconocido, el proveedor determina la longitud de la respuesta. Runóza reserva hasta 8192 tokens, como máximo un cuarto de la ventana, al calcular el contexto disponible. Runóza también reserva el 1% de la ventana, redondeado hacia arriba a al menos 128 tokens. Un límite de salida que llene la ventana restante no deja espacio para la entrada. Si el proveedor omite el límite de salida, Runóza puede usar un valor de referencia cuando el proveedor y el ID coinciden. Los precios de referencia son estimaciones.

Abre **Imágenes** para configurar [generación, edición y máscaras](guide:images/). Los modelos exclusivos de imágenes pueden no aparecer en el selector de chat. Guarda los cambios en el diálogo del modelo.

## Configurar razonamiento

Empieza con **Automático**. Runóza verifica los niveles en el catálogo. Para OpenRouter puede rellenar los niveles faltantes con datos de referencia del proveedor correspondiente. Si los niveles siguen siendo desconocidos, Runóza verifica el perfil integrado para el ID exacto. Los niveles desconocidos permanecen ocultos en el chat. **No soportado** oculta el control. El modelo puede seguir razonando internamente.

Para un alias local con una API conocida, elige **Configuración manual** y selecciona un formato de solicitud.

| Formato | Lo que recibe la API |
| --- | --- |
| `openrouter` | `reasoning.effort` para un nivel seleccionado o `reasoning.enabled=false` para Apagado. |
| `reasoning_effort` | El nombre del nivel en el campo del mismo nombre, incluyendo `none` para Off. Úsalo para servidores compatibles que acepten este parámetro. |
| `thinking_budget` | `thinking.type=enabled` y un valor `thinking.budget_tokens` para cada nivel. Off envía `thinking.type=disabled`. Introduce un número entero de al menos 1024 y estrictamente por debajo del límite de salida. Por ejemplo, reserva 2048 tokens con un límite de salida de 8192. |
| `enable_thinking` | Un interruptor `chat_template_kwargs.enable_thinking`. Todos los niveles excepto Off tienen el mismo efecto. |

Verifica al menos un nivel compatible entre **Apagado**, `minimal`, `low`, `medium`, `high`, `xhigh` y `max`. Elige un **Nivel por defecto**. **Por defecto del proveedor** deja la elección al servidor. **Apagado** solicita explícitamente el razonamiento deshabilitado cuando está disponible. Guarda e intenta una respuesta. Cambiar modelos en el chat reinicia el nivel seleccionado. Para eliminar el perfil manual, selecciona Automático de nuevo y guarda.

## Depurar un modelo faltante

- **Catálogo vacío.** Compruebe la URL base, la conectividad desde el servidor Runóza y la clave. Si el proveedor carece de `/models`, añada el ID manualmente.
- **Listado solo en el catálogo.** Compruebe ambos interruptores de conexión y modelo. Verifique **Imágenes → Mostrar como modelo de chat** en el diálogo del modelo. Limpie los filtros de búsqueda y de proveedor en el chat.
- **El descubrimiento funciona pero las respuestas fallan.** Compruebe el acceso a la clave y el saldo restante. Restablezca el razonamiento automático y compare la configuración de contexto y salida con los límites reales del servidor.

Antes de utilizar información sensible, revise los proveedores para [títulos y análisis de imágenes](guide:assistant/), [dictación](guide:dictation/), [aprobación automática](guide:review/) y [verificaciones del navegador](guide:browser/#captcha). Cada uno puede utilizar un proveedor diferente del modelo de chat.

[Referencia técnica en GitHub](https://github.com/liderman/runoza/blob/main/docs/models.md)
