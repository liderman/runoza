---
title: "App de escritorio"
---

Primero [inicia el servidor](guide:install/). Runóza Desktop se conecta a esa instalación y abre tus conversaciones y modelos. La app soporta carpetas locales, el [navegador incrustado](guide:browser/) y, en Mac, ventanas nativas de la app.

## Elige una compilación

Elige la misma etiqueta que tu servidor en [GitHub Releases](https://github.com/liderman/runoza/releases). Descarga el archivo de tu sistema operativo y CPU. Elige **arm64** en Apple Silicon y **x64** en Macs con Intel. Windows y Linux también ofrecen x64 y arm64.

Antes de extraer, reemplace el nombre del archivo de ejemplo en el comando a continuación y compare el resultado con la entrada de ese archivo en `SHA256SUMS.txt` de la misma versión.

| Plataforma | Verificar el archivo | Iniciar después de extraer |
| --- | --- | --- |
| macOS | `shasum -a 256 archive.zip` | Mover Runóza.app a Aplicaciones y abrirlo |
| Windows | `Get-FileHash archive.zip` | Abrir `runoza.exe` |
| Linux | `sha256sum archive.tar.gz` | Ejecutar `./runoza` en un entorno de escritorio con GTK y NSS |

Si las sumas de verificación difieren, no inicie el archivo. Los paquetes carecen de firma de producción, notificación de macOS y actualizaciones automáticas. Utilice la versión web si su sistema operativo bloquea el cliente. Cierre la aplicación antes de reemplazar archivos durante una [actualización](guide:upgrades/).

**¿Por qué macOS podría pedir contraseña?** Runóza cifra la conexión y las permisos de carpeta en un perfil local. Electron utiliza el [macOS Keychain](https://www.electronjs.org/docs/latest/api/safe-storage) para abrirlo. Las versiones actuales carecen de una firma de desarrollador persistente, por lo que macOS podría preguntar de nuevo después de que reemplace la aplicación. Verifique el origen de la compilación y el nombre de la aplicación en el diálogo del sistema. Nunca envíe su contraseña de Mac en un chat ni escriba en un sitio web.

## Emparejar el dispositivo

Selecciona el idioma actual para cambiar el idioma de la pantalla de conexión. Este equipo recuerda la selección. **Cambiar tema** guarda el tema de esta pantalla en el equipo. Después de iniciar sesión, el espacio de trabajo usa sus propios ajustes de idioma y tema.

1. Ingrese la dirección exacta de su servidor `PUBLIC_ORIGIN` sin ruta. Compose local estándar usa `http://127.0.0.1:3000`. Verifique el puerto incluso si la dirección está prellenada. Los servidores remotos requieren HTTPS.
2. Elija **Iniciar sesión a través del navegador**. Inicie sesión en la cuenta deseada en el navegador y compare su código con la ventana de escritorio. Solo apruebe una conexión que haya iniciado cuando ambos códigos coincidan. Seleccione **Conectar dispositivo** y vuelva a la aplicación. Un código dura cinco minutos. Reinicie si expira.
3. Abra **Configuración → Cuenta → Dispositivos de escritorio**. Busque su computadora en la lista. **En línea** significa que la aplicación contactó al servidor en los últimos 15 segundos. Si muestra **Fuera de línea**, verifique la conectividad, abra la aplicación en esa computadora y vuelva a abrir la lista de dispositivos para actualizar.

Si no se puede guardar la conexión, verifique que el almacén de claves del SO esté disponible. Para cambiar de servidor, termine el trabajo local y seleccione **Runóza → Cambiar servidor o Conectar**. Esto detiene la ejecución local y elimina la conexión actual de la aplicación. Revocar el dispositivo antiguo por separado en el servidor original. Un nuevo emparejamiento obtendrá un nuevo ID de dispositivo, incluso en el mismo ordenador.

## Elegir una carpeta de espacio de trabajo

Antes de la primera solicitud en una nueva conversación, abre **Trabajo en → Local · elegir carpeta…**. Selecciona una carpeta de prueba y confirma **Permitir para esta carpeta**. Si falta la opción, verifica que estés en la aplicación de escritorio, puedas editar el proyecto y que tanto **Chat** como **Código** estén habilitados por el administrador. Después de la primera ejecución, inicia una nueva conversación para cambiar de carpetas o pasar al servidor.

Pide al agente que liste los archivos sin realizar cambios. Revisa el nombre de la carpeta y cualquier [solicitud de aprobación](guide:permissions/). La ejecución permanece en esa computadora. Para tareas [locales](guide:schedules/), deja la aplicación abierta y la computadora en línea. Las tareas no se mueven al servidor automáticamente.

Los comandos se ejecutan con privilegios de tu sistema operativo y pueden acceder fuera de la carpeta seleccionada. Los archivos leídos y los resultados de los comandos pasan por el servidor y pueden enviarse al modelo. Para carpetas compartidas, acuerda qué puede ser leído o modificado. Ver [archivos y terminal](guide:workspace/).

## Compartir ventanas en Mac

El uso de la computadora requiere macOS 14 o superior. Para una primera verificación, abre un documento en blanco y pide al agente que lea el título de la ventana.

1. Ve a **Configuración → Cuenta → Uso de la computadora**. Al lado de **Accesibilidad**, elige **Abrir configuración**. Permite Runóza en macOS. Si no aparece en la lista, arrástralo desde el panel flotante. Vuelve a la aplicación y verifica que aparezca **Permitido**.
2. Para capturas de pantalla y reconocimiento de texto, también permite **Grabación de pantalla**. Salte esto si solo necesita la estructura de ventana y las etiquetas de control. Reinicie la aplicación si macOS lo solicita.
3. En un chat con Code habilitado, seleccione el icono de monitor o espere a que el agente solicite acceso. Seleccione 1–12 ventanas o aplicaciones. Revíselas para información privada. Su contenido puede ser visible para el modelo y los participantes del chat.
4. Deje **Control** desactivado para ver las ventanas abiertas. Actívelo para clics, escritura, desplazamiento, arrastre y lanzamientos de aplicaciones. Una entrada **Lanzar** permite abrir la aplicación seleccionada y usar su primera ventana. **Acceso visual** permite enviar imágenes de ventanas compartidas y texto reconocido sin peticiones para marcos individuales. Guardar una captura de pantalla como adjunto de chat requiere confirmación separada. Elija **Compartir**.
5. Revise el nombre de la ventana y el modo en el botón de la pantalla. Las acciones rutinarias siguen el [modo de conversación](guide:permissions/). Si el agente solicita otra aplicación, revise su nombre, número de ventanas y razón en el diálogo local. Aceptar otorga control de las ventanas listadas para el resto de la sesión.

Si una ventana compartida abre un panel **Abrir** o **Guardar** adjunto, el agente puede ver los nombres de archivo y carpeta allí. Con Control habilitado, puede trabajar dentro de ese panel. Para ayudarle a elegir el archivo correcto, proporcione su ruta Mac absoluta. El agente puede usar Ir a carpeta (⌘⇧G) y verificar el archivo seleccionado antes de abrirlo.

El tiempo de compartir dura hasta 15 minutos. Haga clic en el monitor nuevamente o presione **Comando + Mayús + punto** para detenerlo inmediatamente. Salir de la conversación, bloquear la pantalla o poner el Mac en suspensión también termina el acceso.

Si habilitaste el grabación de pantalla durante una ejecución y reiniciaste la aplicación, vuelve a ese chat en menos de 30 minutos. Selecciona **Continuar** si aparece y concede el acceso a la ventana nuevamente. Runóza no repite el clic anterior automáticamente después de un reinicio.

## Revocar acceso

- **Runóza → Revocar acceso a carpeta de espacio de trabajo** elimina todos los permisos de carpeta de espacio de trabajo en la aplicación. El acceso futuro requiere otra aprobación. Esto deja [los permisos guardados y la confianza del espacio de trabajo](guide:permissions/) en el servidor. Revisarlos antes de permitir la carpeta nuevamente.
- En **Cuenta → Dispositivos de escritorio**, seleccione **Revocar** junto al ordenador. Runóza finaliza las sesiones del dispositivo y cancela las solicitudes en cola y asignadas en el servidor. Compruebe el ordenador para ver si hay comandos que ya se hayan iniciado. La revocación no puede deshacer sus efectos. Los archivos permanecen en el ordenador. Revocar solo una sesión activa deja el dispositivo emparejado. Después de volver a emparejar con un nuevo código, inicie una nueva conversación y seleccione de nuevo la carpeta. Los chats locales anteriores siguen vinculados al dispositivo antiguo.
- Cambie los permisos de macOS por separado en **Privacidad y Seguridad**.

[Referencia técnica en GitHub](https://github.com/liderman/runoza/blob/main/docs/desktop.md)
