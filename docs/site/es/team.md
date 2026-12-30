---
title: "Cuenta, acceso al equipo y SSO"
sidebar:
  label: "Cuentas e inicio de sesión"
---

Abre **Configuración** usando el engranaje en la barra lateral. **Cuenta** controla tus datos y inicio de sesión. **Administración** cambia las configuraciones de la organización. Si este último está ausente, contacta a un administrador.

## Primer inicio de sesión y roles

Después de [instalación](guide:install/), abre la dirección en `PUBLIC_ORIGIN`. Introduce tu nombre, nombre de la organización, el valor de `BOOTSTRAP_TOKEN` de `.env`, tu correo electrónico y una nueva contraseña de 12–128 caracteres. Selecciona **Crear espacio de trabajo**. El primer usuario se convierte en administrador tanto del sistema como de la organización. Usa tu correo electrónico y contraseña para los siguientes inicio de sesión.

| Acceso necesario | Qué seleccionar |
| --- | --- |
| Usa el chat y trabaja en proyectos accesibles | **Miembro** |
| Gestiona usuarios y disponibilidad de funciones y visualiza actividad | **Administrador de la organización** |
| Configurar proveedores, modelos, SSO, el asistente, revisor, navegador, búsqueda web, red MCP y habilidades compartidas, y nombrar otros administradores del sistema | También habilitar **Administrador del sistema** |

Los privilegios de administrador por sí solos no abren chats privados de otras personas ni proyectos restringidos. El [dueño del proyecto](guide:projects/) otorga el acceso por separado. Los privilegios del sistema se aplican independientemente del rol de la organización. Un administrador del sistema también puede gestionar usuarios y características y ver la actividad incluso con el rol de Miembro.

## Agregar un colega

1. Abra **Administración → Usuarios → Agregar usuario**. Introduzca el nombre de la persona, una dirección de correo electrónico no utilizada y una contraseña inicial de 12 a 128 caracteres.
2. Elige un rol. Mantén **Miembro** a menos que necesiten acceso administrativo. Selecciona **Agregar usuario**.
3. Comparte la dirección del servidor y las credenciales de forma privada. Runóza no envía invitaciones ni fuerza un cambio de contraseña al primer inicio de sesión. Pídeles que cambien su contraseña bajo **Cuenta → Seguridad**.
4. Verifica el inicio de sesión en un perfil de navegador separado. Agrega al usuario a los proyectos relevantes. Si no aparecen modelos, [verificar disponibilidad de modelos](guide:models/).

### Cambiar o revocar acceso

Seleccione **Gestionar acceso** junto al usuario. Para nombrar un administrador del sistema, cree la cuenta primero, luego habilite **Administrador del sistema** aquí. No puede editar su propio acceso. Solo un administrador del sistema puede gestionar a otro administrador del sistema. Mantenga al menos un administrador del sistema activo.

- El **Rol** y **Administrador del sistema** surten efecto al guardar. Guardar finaliza las sesiones activas del usuario.
- **Deshabilitado** bloquea el inicio de sesión mientras conserva los datos. Los apareamientos permanecen guardados. Desactive el interruptor y guarde para restaurar el acceso, incluso para computadoras previamente apareadas.
- **Restablecer contraseña** reemplaza una contraseña local. Introdúcala dos veces. Confirmar finaliza las sesiones y revoca dispositivos. Para usuarios exclusivos de SSO, gestione las contraseñas con el proveedor de identidad.
- Para **eliminar un usuario** se requiere el correo electrónico exacto mostrado. Esto elimina permanentemente los métodos de inicio de sesión y las afiliaciones, revoca los dispositivos y deshabilita los calendarios. Los datos compartidos y el historial de auditoría conservan un autor anónimo. Antes de eliminar al propietario de un proyecto, pídale a que otorgue acceso a colegas. La eliminación no transfiere la propiedad. Los editores no pueden gestionar miembros ni eliminar el proyecto. Si otra persona necesita esos derechos, pídale a esa persona crear un proyecto y copiar los archivos necesarios antes de la eliminación.

Si la restablecimiento o eliminación no están disponibles, guarde o descarte cualquier cambio de rol o estado primero. La lista de usuarios muestra hasta 500 registros.

## Revisar el registro de actividad

Abra **Administración → Registro de actividades** para ver el tipo de evento y la hora de los últimos 100 eventos de la organización. Después de cambiar un rol, por ejemplo, busque “Acceso de usuario actualizado”. Un evento “Escritura de espacio de trabajo solicitada” significa que se envió la solicitud. Revise el espacio de trabajo para el resultado. Los eventos no reconocidos aparecen con sus códigos técnicos.

## Seleccione las características disponibles

Abra **Administración → Características disponibles**, seleccione las características que necesita y elija **Guardar cambios**. La selección se aplica a toda la organización. Las instalaciones nuevas habilitan las siete. Verifique los valores guardados después de una actualización.

| Característica | Efecto |
| --- | --- |
| Chat | Permite solicitudes a los modelos. Desactivarlo también impide que las tareas inicien chats. Se conserva el historial. |
| Código | Habilita archivos y comandos en un [workspace](guide:workspace/). También es necesario para los servidores MCP local stdio y para el control del agente de [browser](guide:browser/) y [Mac windows](guide:desktop/) fuera del modo Plan. Los usuarios pueden abrir el navegador ellos mismos en un chat de escritorio editable con Code off. |
| Habilidades | Habilita la biblioteca de habilidades e instrucciones de habilidades. Deshabilitar mantiene las versiones almacenadas. |
| Conexiones MCP | Permite [external tools](guide:extensions/). Configure y habilita las conexiones por separado. |
| Preguntas de las herramientas MCP | Con MCP habilitado, permite que las herramientas hagan preguntas a través de formularios de chat. El acceso completo y [task runs](guide:schedules/) no tienen formularios interactivos. |
| Búsqueda de documentos del proyecto | Permite el índice de documentos y la recuperación de pasajes. Desactivar la búsqueda mantiene los archivos. |
| Tareas programadas | Habilita tareas y ejecuciones programadas. Para detener solo un calendario, pausarlo individualmente. |

Si una característica está activada pero no está disponible, revise los derechos del proyecto, la selección del modelo, la preparación del espacio de trabajo y la conexión del dispositivo. Un interruptor habilita la característica para toda la organización. Los servicios y el acceso aún requieren configuración.

## Otras configuraciones del administrador del sistema

Abra [Proveedores de modelos y modelos](guide:models/) desde **Configuración** para configurar el acceso a la API y habilitar modelos. Las otras secciones están bajo **Administración**.

- Utilice [Asistente](guide:assistant/) para modelos específicos de tareas, límites y capacidades del agente. Para crear y editar [imágenes](guide:images/), también revise la tarjeta del modelo.
- Utilice [Permisos del agente](guide:review/) para configurar la revisión automática de acciones.
- Utilice [Navegador y búsqueda web](guide:browser/) para configurar la navegación y las fuentes.
- [MCP](guide:extensions/) controla las direcciones de conexión permitidas. [Skills and sets](guide:skills/) controla las instrucciones compartidas y los valores predeterminados para los usuarios.

## Configurar OpenID Connect

Mantener una sesión de administrador local abierta durante las pruebas. Los usuarios exclusivos de SSO no pueden iniciar sesión cuando el proveedor está apagado.

1. Establezca `PUBLIC_ORIGIN` con la dirección HTTPS externa sin ruta ni barra final. Registre un cliente confidencial para el código de autorización, S256 PKCE y los alcances `openid`, `email`, `profile`. Para `https://chat.example.org`, la llamada de retorno exacta es `https://chat.example.org/api/v1/auth/oidc/callback`.
2. En **Administración → Single sign-on**, copia la **URL del Emisor** de la configuración OpenID del proveedor. Incluye la ruta del inquilino si está presente. Introduce el **ID del cliente** y el **Secreto del cliente**. Proporciona el secreto durante la primera configuración y al cambiar el emisor o el Client ID. Para un cliente sin cambios, déjalo vacío para conservar el secreto almacenado o introduce uno nuevo para reemplazarlo.
3. Activa **Activado**. Deja **Permitir nuevas cuentas mediante SSO** desactivado para provisionar usuarios de antemano y restringir el inicio de sesión SSO a cuentas vinculadas. Con el registro habilitado, cualquier persona que el proveedor admita con un correo electrónico verificado y no utilizado puede unirse como Miembro. Restringe el acceso al cliente en el proveedor antes de habilitar el registro. Los grupos del proveedor no otorgan acceso administrativo.
4. Guarda los cambios. Reinicia cualquier inicio de sesión SSO que estuviera en curso. Realiza una copia de seguridad de `SECRETS_KEY` por separado de la base de datos para recuperar la configuración encriptada.
5. Prueba en otra ventana. Inicia sesión localmente y selecciona **Cuenta → Perfil y datos → Vincular identidad SSO** en menos de 10 minutos. Confirma tu cuenta de organización. Cierra sesión y elige **Continuar con SSO**. Verifica que veas las mismas conversaciones.

Las direcciones de correo electrónico coincidentes no fusionan automáticamente las cuentas. Si se solicita vincular SSO, repita el paso 5. Si el inicio de sesión falla, compare la callback, el emisor y el secreto con la configuración del proveedor. Para el registro, la afirmación `email` en el token ID debe coincidir con el correo electrónico devuelto en el perfil del proveedor, ignorando mayúsculas y minúsculas. El token debe contener `email_verified` establecido como el booleano `true`. Un enlace utiliza el emisor y el tema. Cambiar el emisor puede impedir que los usuarios vinculados anteriormente inicien sesión.

## Administra tu cuenta

- **Perfil y datos** ofrece una descarga de `runoza-export.ndjson` con tu perfil, chats y mensajes accesibles, proyectos y metadatos de archivos. Descarga el contenido de los archivos por separado. Las exportaciones pueden contener datos de proyectos compartidos.
- **Seguridad** solicita la contraseña local actual y una nueva. Inicie sesión nuevamente después de cambiarla. Sus ordenadores emparejados aún pueden reconectarse. Para cuentas solo con SSO, cambie su contraseña en el proveedor de identidad.
- En **Sesiones activas**, puede ver sus 100 últimas entradas de inicio de sesión activas. Seleccione **Revocar** junto a una entrada para terminarla inmediatamente. Revocar **Esta sesión** le desconectará. Para desconectar un ordenador por completo, revocar el acceso bajo [Dispositivos de escritorio](guide:desktop/).
- Bajo **Permisos del agente**, revise [espacios de trabajo confiables y reglas guardadas](guide:permissions/) para sus propias ejecuciones.
- Seleccione uno de los siete idiomas y un tema claro u oscuro en la parte inferior de la barra lateral. Después del inicio de sesión, su perfil almacena el idioma y su dispositivo almacena el tema.

[Referencia técnica en GitHub](https://github.com/liderman/runoza/blob/main/docs/identity.md)
