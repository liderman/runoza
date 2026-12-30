---
title: "Herramientas web y de escritorio"
sidebar:
  label: "Búsqueda, navegador y ventanas"
---

La búsqueda web y el lector de páginas del chat requieren un proveedor de búsqueda. Puedes utilizarlos en las aplicaciones web y de escritorio. Para compartir una página con el agente y trabajar en la misma pestaña, abre el navegador incrustado en la [app de escritorio](guide:desktop/). En Mac, también puedes compartir ventanas individuales de aplicaciones.:

## Búsqueda web

Como administrador del sistema, abre **Configuración → Administración → Búsqueda web**. Las nuevas ejecuciones utilizan la lista actualizada de conexiones de la organización. Cada llamada verifica que la conexión siga habilitada y utiliza la clave actual.:

1. Elige **Agregar proveedor**. La versión actual soporta Exa para búsqueda web. Selecciónalo e introduce un nombre único de hasta 60 caracteres. El agente distingue las conexiones por nombre. Los nombres son insensibles a mayúsculas y minúsculas.:
2. Pega la clave API del servicio de búsqueda. Selecciona **Probar conexión**. Esto buscará “Software de código abierto” y puede consumir créditos. La prueba deja los cambios sin guardar.:
3. Mantén **Disponible para el agente** marcado. Selecciona **Usar por defecto** para enrutar las consultas aquí cuando no se especifique un proveedor. Elige **Guardar**.:
4. En un nuevo chat, pregunta: 'Encuentra la documentación oficial de PostgreSQL sobre copias de seguridad, lee la página y enlázala'. Verifica la fuente y abre el enlace. Las consultas de búsqueda están limitadas a 400 caracteres. El lector puede abrir solo los resultados encontrados durante la ejecución actual, a través de la conexión que los encontró. Para abrir otra URL, usa el navegador incrustado. El proveedor recibe términos de búsqueda y URLs de página. Mantén los detalles privados fuera de ambos.

**Para cambiar una conexión**, elige **Editar**. Deja la clave en blanco para probar o guardar con la clave anterior. Una nueva clave la reemplaza después de guardar. Si el proveedor rechaza consultas, revisa la clave, los créditos restantes y [límites de búsqueda y lectura](guide:assistant/).

**Para cambiar el predeterminado**, selecciona **Usar por defecto** en otra conexión habilitada y guárdala. Si deshabilitas o eliminas el predeterminado actual, Runóza selecciona la conexión habilitada más antigua restante. Deshabilitar todas las conexiones desactiva la búsqueda. Deshabilitar preserva la clave. Confirmar **Eliminar** elimina la conexión y su clave.

## Navegar juntos

Para que el agente utilice el navegador, habilite **Código** para la organización y envíe una nueva solicitud fuera del **Modo Plan**. El agente puede abrir una página por sí mismo. Para elegir la página de inicio usted mismo, siga estos pasos.

1. En un chat de escritorio puedes editar, seleccionar el icono del globo **Navegador incrustado** en el encabezado. Introduce una dirección HTTP o HTTPS sin credenciales incrustadas. Runóza añade `https://` cuando omites el esquema. Elige **Ir** o presiona Enter.
2. Pide al agente que busque una sección en la página, compare dos pestañas o complete un formulario de ejemplo. Comparte las mismas pestañas y sigue el [modo de aprobación](guide:permissions/). El texto de la página y los controles pueden llegar al modelo. Para el análisis de capturas de pantalla, configura [análisis de imágenes](guide:images/).
3. Usa Atrás, Atrás, Recargar y la cinta de pestañas. Puedes tener hasta 12 pestañas. Se bloquean descargas, ventanas emergentes y solicitudes de permisos del sitio. Para usar el navegador del sistema en su lugar, revisa el campo de dirección y elige **Abrir en navegador del sistema**. Podrías necesitar iniciar sesión por separado.
4. **Cerrar pestaña activa** cierra una página. Elija **Cerrar navegador** o cambiar conversaciones para finalizar la sesión. Esto borra las pestañas y los datos temporales del sitio. Guarde las direcciones que necesite primero.

HTTP 403 significa que el sitio denegó el acceso. Verifique si tiene acceso al material. HTTP 429 significa que el sitio está limitando las solicitudes. Intente de nuevo más tarde.

## CAPTCHA

Bajo **Configuración → Administración → Navegador**, el administrador del sistema establece la posición inicial del interruptor **Salto de CAPTCHA** para todos los usuarios en el servidor. Comienza desactivado en una nueva instalación. Para **Modelo de CAPTCHA**, elija una organización habilitada [chat model](guide:models/) o **No modelo · pregunte directamente al usuario**. Seleccione **Guardar**. Si el modelo anterior no está disponible, reemplácelo o elija la opción sin modelo.

En el navegador incrustado, los usuarios pueden sobrescribir el interruptor para una pestaña individual. Desactivar el predeterminado sigue permitiendo a los usuarios activarlo. Para solicitar siempre asistencia humana en su organización, seleccione la opción sin modelo. Cuando el interruptor está activado y se ha configurado un modelo, el agente principal se pausa durante la verificación. Un asistente separado recibe una descripción de la tarea y la verificación. También puede acceder a los detalles de la pestaña y los resultados del análisis de imágenes. El agente principal continúa la tarea después de la verificación.

Si el interruptor está apagado, no se ha configurado un modelo o el sitio requiere una persona, complete la verificación en la pestaña usted mismo y responda “Hecho” en la misma conversación.

![Configuración del navegador que muestra un modelo dedicado para CAPTCHA](/browser-es.webp)

## Uso de ordenador

Para compartir una ventana de aplicación, activa **Código** y envía una nueva solicitud fuera del **Modo Plan**. En macOS 14 o posterior, selecciona el icono de monitor **Uso de la computadora** en el chat o espera a que se solicite acceso. Para instrucciones detalladas, sigue [Compartir ventanas en Mac](guide:desktop/#compartir-ventanas-en-mac). Cubre permisos del sistema, selección de aplicación, acceso visual y reanudación tras reinicio. Para detener la compartición inmediatamente, presiona **Comando + Mayús + punto**.

[Referencia técnica en GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md#embedded-browser)
