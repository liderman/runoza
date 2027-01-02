export default {
  name: "Español",
  prefix: "/es/",
  openSource: "Código abierto",
  features: "Funciones",
  docs: "Documentación",
  releases: "Versiones",
  start: "Instalar",
  title: "Espacio de trabajo de IA de código abierto para web y escritorio",
  heading: ["La nube de IA", "de tu equipo"],
  sub: "Hospede Runóza en su propio servidor. Utilice modelos en sus GPUs para documentos internos y conecte APIs en la nube para trabajo público. Acceda a los mismos chats y proyectos en web y escritorio.",
  filters: {
    all: "Todas las características",
    chat: "Chats y tareas",
    research: "Documentos y investigación",
    development: "Herramientas del agente",
    team: "Administración y acceso",
  },
  featureSearch: "Características de búsqueda",
  noFeatures: "Sin coincidencias. Cambie la búsqueda o elija otra categoría.",
  menu: "Menú",
  language: "Idioma",
  skip: "Saltar al contenido",
  intro: "Cómo los equipos utilizan Runóza",
  more: "Explorar todas las características",
  guide: "Leer la guía",
  headline: "Características de Runóza",
  lead: "Explora cómo tu equipo puede trabajar con documentos, ejecutar código y revisar las acciones de los agentes. Cada flujo de trabajo enlaza a su guía de configuración.",
  source: "Código fuente",
  sidebar: {
    start: "Comenzar",
    use: "Chat y archivos",
    agent: "Trabajando con agentes",
    models: "Modelos y APIs",
    admin: "Administración",
  },
  privacy: {
    title: "¿Qué sale de tu servidor?",
    local:
      "Runóza almacena conversaciones y archivos en su infraestructura. Si los documentos deben permanecer en la red de la empresa, use modelos locales para el chat, la dictación, la revisión de acciones y las herramientas de imagen. Para los títulos de chat, elija un modelo local o deshabilite la solicitud adicional.",
    cloud:
      "Un proveedor de nube recibe el contexto de cada solicitud. Esto puede incluir el historial de chat, fragmentos de archivos y la salida de comandos. Revise también las conexiones de búsqueda y MCP, y restrinja el tráfico de salida.",
    link: "Planee una implementación piloto",
  },
  install: {
    downloadFor: "Descargar para",
    desktop: "Descargar escritorio",
    platforms: "Otras plataformas",
    close: "Cerrar",
    connection:
      "Conecta a su servidor Runóza. Alinee la versión del escritorio con la versión del servidor.",
    releases: "Todas las versiones",
    recommended: "Recomendado",
    size: "MiB",
    macHelp:
      "Abre el menú Apple → Acerca de este Mac. Selecciona Apple Silicon para chips de la serie M.:",
    preview:
      "Compilación sin firma sin actualizaciones automáticas. Verifica SHA-256 antes de extraer.:",
    pair: "Cómo conectar tu computadora:",
    docker: "Alojarlo con Docker Compose:",
    instructions:
      "Para una instalación local nueva, usa Docker Compose v2, curl y OpenSSL. Pégalo en una terminal Linux o macOS para crear una carpeta runoza, verificar los archivos de lanzamiento y generar seis secretos en tu máquina.:",
    https: "Para acceso de equipo, configura HTTPS y PUBLIC_ORIGIN.:",
    configure: "Configuración del servidor:",
    upgrade: "Actualizar una instalación existente:",
    open: "Luego abre:",
    create:
      ", usa BOOTSTRAP_TOKEN de runoza/.env para crear el administrador y: ",
    models: "conecta un modelo:",
    copy: "Copiar",
    done: "Copiado",
    select: "Copiar selección",
  },
  agentInstall: {
    copy: "Copiar prompt de instalación",
    copied: "Prompt copiado",
    caption: "Deja que tu agente de IA instale Runóza",
    preview: "Vista previa del prompt",
    title: "Instalar con un agente de IA",
    instructions:
      "Pega este prompt en un chat con un agente que tenga acceso a la terminal. Te preguntará dónde instalar Runóza y verificará la configuración.",
    manual: "Texto seleccionado. Copialo manualmente.",
    label: "Última versión estable",
    pause: "Pausar la animación del rayo",
    play: "Reanudar la animación del rayo",
    prompt: [
      "Instala y configura Runóza. Encuentra la última versión estable en el repositorio oficial {repo} y dime qué versión elegiste.",
      "Lee la documentación actual en {guide} y los requisitos e instrucciones para la versión seleccionada. Si el sitio y la versión discrepan, sigue las instrucciones de esa versión.",
      "Pregúntame dónde quiero instalar la aplicación. Comprueba el entorno, los recursos disponibles y si ya existe una instalación. Si Runóza ya está instalado, propón un plan de actualización seguro que incluya una copia de seguridad y espera mi confirmación.",
      "Sigue las instrucciones oficiales de instalación y comprueba la integridad de los archivos descargados. Guarda los secretos de forma segura y evita que aparezcan en el chat o en los registros.",
      "Ayúdame a configurar el acceso, crear un administrador, conectar los modelos que elijo y establecer las funciones que necesito. Pide mis preferencias cuando haya una opción. Yo ingresaré las credenciales por mí mismo. Pregunta antes de exponer la aplicación públicamente o realizar solicitudes pagas.",
      "Comprueba que el sistema funcione. Indícame la versión instalada, la URL de la aplicación, los resultados de las pruebas y cómo realizar el mantenimiento.",
    ],
  },
  gallery: "Interfaz de Runóza",
  zoom: "Aumentar",
  screens: {
    widgets: {
      title: "Respuestas interactivas",
      caption:
        "Elige una barra para preguntar por esa semana. Actualiza el gráfico en la siguiente respuesta o publica una copia privada.",
    },
    chat: {
      title: "Conversaciones",
      caption:
        "Planeando una beta privada con un modelo local. La misma conversación está disponible en la aplicación de escritorio.",
    },
    models: {
      title: "Modelos",
      caption:
        "Busca el catálogo por nombre, ID o conexión. Este ejemplo incluye un servidor de modelo local y OpenRouter.",
    },
    review: {
      title: "Aprobación automática",
      caption:
        "Se han configurado dos modelos locales para revisar las acciones. Comparten un presupuesto de llamadas por ejecución. Los límites de tiempo de espera y de tokens de salida se aplican a cada intento.",
    },
    browser: {
      title: "Navegador",
      caption:
        "La configuración del navegador muestra un modelo dedicado para CAPTCHA. Si la verificación requiere una persona, esta puede tomar el control en la misma pestaña.",
    },
  },
  items: {
    memory: {
      title: "Memoria personal y de proyecto",
      text: "Guarda tus preferencias o fija una decisión del equipo. Cambia de modelo sin perder los registros de tu servidor.",
      detail:
        "Revisa sugerencias, consulta fuentes y olvida información obsoleta. La búsqueda de texto completo funciona sin un modelo de vectores.",
    },
    widgets: {
      title: "Respuestas interactivas",
      text: "Elige una barra para preguntar por esa semana. Actualiza el gráfico en la siguiente respuesta o publica una copia privada.",
    },
    models: {
      title: "Catálogo de modelos",
      text: "Conecte OpenRouter junto con su propio endpoint compatible con OpenAI. Los administradores pueden buscar por nombre, grupo o ID y habilitar los modelos correspondientes en lote. En el chat, filtre por proveedor y ajuste el esfuerzo de razonamiento en los modelos compatibles.",
      detail:
        "Las actualizaciones conservan las configuraciones manuales. Los nuevos modelos permanecen deshabilitados hasta que un administrador los habilita. Los proveedores sin soporte de descubrimiento se pueden configurar mediante ID de modelo.",
    },
    review: {
      title: "Revisión de acciones",
      text: 'En el modo "Aprobar por mí", las reglas guardadas se aplican primero. Un modelo separado verifica las acciones elegibles contra su solicitud. Un respaldo puede intervenir si la verificación principal falla. Usted decide si la revisión no otorga permiso.',
      detail:
        "Cuando un agente ejecuta una prueba, el revisor ve el comando completo, incluidos los pipelines y scripts en línea. Ambos revisores cuentan hacia el mismo presupuesto. Una vez gastado, Runóza pregunta al usuario.",
    },
    captcha: {
      title: "Verificación del navegador",
      text: "Asigne un modelo dedicado para verificaciones de CAPTCHA. El agente principal se pausa durante la verificación. Cuando un sitio requiere una persona, el usuario puede intervenir a través de la misma pestaña incrustada.:",
      detail:
        "El análisis de capturas de pantalla tiene su propia configuración de modelo. Un modelo de texto puede gestionar la conversación mientras un modelo de visión lee un diagrama en un manual. La captura de pantalla se envía al proveedor de visión.:",
    },
    projects: {
      title: "Búsqueda de documentos:",
      text: "Indexe contratos en un proyecto y seleccione una colección para su pregunta. Pregunte cuándo vence la notificación de renovación. Abra una cita para verificar la respuesta contra el pasaje de origen y los párrafos circundantes.:",
    },
    team: {
      title: "Roles y inicio de sesión único:",
      text: "Conecte un proveedor OIDC o utilice cuentas locales. Los propietarios del proyecto asignan editores y visualizadores. Los administradores de organización gestionan las funciones y revisan los cambios de acceso en el registro de auditoría.",
    },
    desktop: {
      title: "Web y escritorio",
      text: "Abra un chat en el servidor de su empresa en un navegador y continúe en la aplicación macOS, Windows o Linux. Para trabajar en un repositorio local, seleccione una carpeta antes de la primera solicitud en un nuevo chat.",
    },
    schedules: {
      title: "Tareas programadas",
      text: "Elija ejecuciones manuales o un horario, zona horaria y reglas de tareas no ejecutadas. Revise el historial o intente ejecutar de nuevo una tarea. Las tareas del servidor se ejecutan con el navegador cerrado. Las tareas locales requieren una computadora emparejada en línea.",
    },
    browser: {
      title: "Uso del navegador",
      text: "El agente de escritorio lee páginas, sigue enlaces y completa formularios en el navegador incrustado según la configuración de aprobación del chat. Esto requiere Code fuera del modo Plan. Cerrar el panel o cambiar de chats revoca el acceso.",
    },
    "computer-use": {
      title: "Uso de ordenador",
      text: "En macOS 14 y versiones posteriores, habilita Code y selecciona ventanas para la lectura fuera del modo Plan. Activa el acceso de control y visual por separado. El intercambio finaliza después de 15 minutos, al bloquear la pantalla o al cambiar de chats.",
    },
    chat: {
      title: "Ramas de conversación",
      text: "Edita una pregunta anterior manteniendo la rama original. Inicia un chat separado desde un mensaje seleccionado en el mismo proyecto, o comprime un hilo largo.",
    },
    workspace: {
      title: "Ejecución de código",
      text: "Cada usuario tiene un directorio de inicio en un terminal Linux compartido destinado a equipos de confianza. En un espacio de trabajo local, las comandos se ejecutan con las permisos del sistema operativo del usuario.",
    },
    extensions: {
      title: "Herramientas MCP",
      text: "Conecte un servicio HTTP remoto o un proceso stdio local. Configure credenciales, seleccione herramientas y responda a preguntas en el chat. Los administradores controlan el acceso a direcciones internas.",
    },
    transcription: {
      title: "Transcribir archivos de audio",
      text: "Pida al agente que transcriba una grabación en su espacio de trabajo. Utiliza el proveedor de reconocimiento de voz configurado para la dictado.",
    },
    dictation: {
      title: "Dictado de mensajes",
      text: "Utilice el micrófono para convertir el habla en un borrador que pueda editar. Los administradores eligen un servicio de reconocimiento de voz independientemente del modelo de chat.",
    },
    messages: {
      title: "Chats y borradores",
      text: "Encuentra un chat por su título o proyecto. Elige un modelo y esfuerzo de razonamiento, adjunta archivos y envía tu solicitud. Cambia entre chats sin perder el texto de tu borrador.",
    },
    queue: {
      title: "Seguimientos y cola",
      text: "Envía una aclaración mientras el agente trabaja. Las solicitudes con configuraciones diferentes esperan para una ejecución separada. Pausa la cola, edita solicitudes pendientes o elimínalas.",
    },
    context: {
      title: "Contexto y uso de tokens",
      text: "Vea cuánto espacio ocupan el historial, las instrucciones y las herramientas. Inspecciona el uso del proveedor y la información del caché. Usa /compaction para resumir una conversación larga manteniendo su historial completo.",
    },
    activity: {
      title: "Historial de ejecuciones",
      text: "Expandir una ejecución para ver pasos, resultados de herramientas y razonamiento cuando el proveedor los proporcione. Responder una pregunta, detener el trabajo o continuar una tarea interrumpida.",
    },
    plans: {
      title: "Planificar antes de actuar",
      text: "Permitir que el agente investigue sin escribir archivos ni ejecutar comandos. Editar pasos, identificar bloqueadores y aprobar el plan para comenzar el trabajo. Seguir el progreso en la conversación.",
    },
    delegation: {
      title: "Subagentes e investigación",
      text: "Dividir una revisión de proyecto entre ayudantes e inspeccionar sus tareas y resultados en el chat. Los administradores pueden habilitar una herramienta de investigación dedicada de solo lectura.",
    },
    collaboration: {
      title: "Proyectos compartidos",
      text: "Mantener conversaciones del equipo y archivos juntos. Establecer instrucciones para nuevas respuestas, agregar miembros por correo electrónico y decidir quién puede editar materiales.",
    },
    library: {
      title: "Biblioteca de archivos y adjuntos",
      text: "Mantenga los archivos en una biblioteca personal o en un proyecto. Arrastre los archivos subidos, previsualice el texto y seleccione hasta diez adjuntos para un mensaje.",
    },
    results: {
      title: "Resultados y versiones",
      text: "Descargue archivos de las respuestas. Runóza muestra el resultado más reciente para cada ruta y agrupa versiones anteriores distintas. Descargue los archivos del espacio de trabajo directamente sin publicarlos en el chat.",
    },
    vision: {
      title: "Análisis de imágenes",
      text: "Pida al asistente que lea texto pequeño en una captura de pantalla, haga zoom en un diagrama o compare un resultado con referencias. Un modelo de visión configurado por separado maneja las imágenes.",
    },
    generation: {
      title: "Generación de imágenes",
      text: "Describe a scene, formato y fondo. Los administradores seleccionan el generador y limitan los intentos. Descarga los resultados de la respuesta o refínalos en la misma conversación.",
    },
    editing: {
      title: "Referencias y máscaras",
      text: "Combina fotos o reemplaza un objeto. Una máscara limita las ediciones a un área seleccionada. Con la visión habilitada, el agente puede comparar borradores con el original y refinar el resultado.",
    },
    web: {
      title: "Búsqueda web",
      text: "Busca con Exa y pide enlaces de origen. El agente puede leer páginas encontradas durante esta ejecución. Usa el navegador incrustado para una URL arbitraria.",
    },
    scratch: {
      title: "Archivos del agente sin terminal",
      text: "El agente puede tomar notas, guardar resultados grandes de herramientas y leerlos en partes incluso cuando el código está deshabilitado. Pídale que exporte un archivo a un espacio de trabajo para un procesamiento adicional.",
    },
    terminal: {
      title: "Editor de archivos y terminales",
      text: "Cree carpetas, suba archivos, edite texto y ejecute varios terminales junto al chat. Detener el entorno finaliza los comandos y preserva los archivos.",
    },
    changes: {
      title: "Discutir cambios",
      text: "Verifique la ruta, el estado y las sumas de verificación para nuevas ediciones. Para entradas antiguas con texto guardado, compare versiones y adjunte líneas seleccionadas a una respuesta.",
    },
    rollback: {
      title: "API de recuperación de archivos",
      text: "Una API de servidor opcional puede verificar ediciones antiguas con revisiones guardadas y aceptar confirmación separada para restaurarlas. Utilice copias de seguridad o control de versiones para ediciones actuales.",
    },
    skills: {
      title: "Habilidades y conjuntos de habilidades",
      text: "Navegue por habilidades y conjuntos en pestañas separadas. Abra una tarjeta para inspeccionar autores, herramientas y archivos, siga a un miembro de un conjunto o deje un like. Busque habilidades para incluir en un conjunto y descríbalas en Markdown. Los administradores eligen qué elementos instalar y fijar por defecto.",
    },
    builtins: {
      title: "Habilidades integradas",
      text: "Elija entre 24 habilidades en seis conjuntos que cubren documentos, desarrollo, investigación, imágenes, uso del navegador y de la computadora, y análisis de datos. Utilice un comando con barra o deje que el agente elija.",
    },
    versions: {
      title: "Importaciones de habilidades y versiones",
      text: "Elige un ZIP, carpeta o varios archivos. Previsualiza las instrucciones y metadatos de SKILL.md antes de publicar. El agente puede leer archivos de apoyo y ejecutar scripts dentro de los permisos del espacio de trabajo. Las versiones anteriores permanecen disponibles.",
    },
    rules: {
      title: "Permisos y bloqueos",
      text: "Permite una acción única o guarda una regla para una conversación, carpeta o sitio. Establece una caducidad, explica un rechazo, bloquea una repetición o revoca permisos.",
    },
    trust: {
      title: "Confianza del espacio de trabajo",
      text: "Decide qué puede hacer el agente en una carpeta local o proyecto de servidor. Permite lecturas de archivos y decide por separado si puede ejecutar compilaciones y pruebas.",
    },
    diagnostics: {
      title: "Diagnósticos del revisor",
      text: "Prueba casos de muestra o acciones recientes de tus propios chats sin ejecutar comandos. Revisa las decisiones de los últimos siete días antes de cambiar la configuración del revisor.",
    },
    assistant: {
      title: "Comportamiento del asistente",
      text: "Elige un modelo de título de chat, configura herramientas de imágenes y limita el tiempo, pasos, profundidad de subagentes y almacenamiento de archivos. Revisa las pistas junto a cada límite en la configuración.",
    },
    accounts: {
      title: "Cuenta personal",
      text: "Elige tu idioma y un tema claro u oscuro. Gestiona contraseñas, SSO, sesiones y dispositivos emparejados. Exporta conversaciones y metadatos de archivos como NDJSON.",
    },
    administration: {
      title: "Controles de organización",
      text: "Cree, deshabilite o elimine cuentas y restablezca las contraseñas locales. Active o desactive el chat, el código, la búsqueda de proyectos, las tareas, las habilidades, MCP y los formularios interactivos por separado. Revise los cambios en el registro de actividad.",
    },
    providers: {
      title: "Conexiones de API",
      text: "Seleccione una API en la nube o ingrese un punto de finalización manualmente. Pruebe el catálogo y una respuesta del modelo, rote una clave o deshabilite temporalmente el proveedor manteniendo sus configuraciones del modelo.",
    },
    "model-options": {
      title: "Configuraciones por modelo",
      text: "Establezca la ventana de contexto y el límite de salida para un ID de modelo. Configure los parámetros de esfuerzo de razonamiento y los formatos de imagen. Seleccione si incluir el modelo en el chat.",
    },
    modes: {
      title: "Modos de agente",
      text: "Elige que yo tome las decisiones por ti o delegue las revisiones. El acceso completo omite las solicitudes de aprobación rutinarias para tus ejecuciones en este chat. Los bloqueos explícitos y las restricciones de dispositivo siguen aplicándose.",
    },
    pairing: {
      title: "Emparejar una computadora",
      text: "Compara el código en la aplicación y el navegador, confirma la conexión y verifica el estado del dispositivo. Revoca el acceso de una computadora independientemente de las sesiones del navegador.",
    },
    tasks: {
      title: "Historial de tareas y políticas de ejecución",
      text: "Establece un límite de ejecución, un tiempo de espera máximo y una pausa en caso de fallo. Abre la conversación desde el historial, detén el trabajo o intenta de nuevo una ejecución no exitosa con la configuración actual.",
    },
    parallel: {
      title: "Lectura paralela",
      text: "Cuando se habilita el agrupamiento, el agente puede buscar habilidades, inspeccionar esquemas MCP y leer resultados guardados de forma concurrente. Verifique los tiempos y el estado de cada operación en el registro de actividades.",
    },
    verification: {
      title: "Resultados de verificación",
      text: "Las comprobaciones reconocidas muestran un estado y un código de salida cuando están disponibles. Amplíe la salida para verificar qué pruebas se ejecutaron realmente. Para resultados inciertos, revise los archivos antes de volver a intentar.",
    },
    recovery: {
      title: "Ejecuciones interrumpidas",
      text: "Con el diario del modelo habilitado, Runóza puede reanudar desde un paso guardado. Verifique los resultados no confirmados antes de continuar para evitar repetir una escritura o una presentación.",
    },
    "mcp-access": {
      title: "Autenticación y acceso MCP",
      text: "Conéctate con OAuth o un token personal. Permite herramientas específicas, actualiza el catálogo y ancla esquemas de herramientas. Los administradores gestionan excepciones para direcciones internas.",
    },
    "mcp-forms": {
      title: "Preguntas de la herramienta MCP",
      text: "Verifica al destinatario y responde un formulario en el chat, rechaza o cancela. Solo la persona que inició la ejecución puede responder. Los formularios interactivos están deshabilitados para tareas y Acceso completo.",
    },
    "local-sources": {
      title: "Fuentes MCP locales",
      text: "Conecta un programa desde config.toml en la aplicación de escritorio. Inspecciona su comando y argumentos, referencia variables de entorno y actualiza el registro después de las ediciones. Usa la CLI para probarlo.",
    },
    upgrades: {
      title: "Actualizaciones y recuperación",
      text: "Realice una copia de seguridad de la base de datos, objetos, volúmenes de terminal y claves. Actualice Compose y verifique la salud del servicio. Si una restauración requiere datos anteriores, restablezca una copia de seguridad consistente.",
    },
    marketplace: {
      title: "Importaciones del catálogo de complementos",
      text: "Inspeccione marketplace.json con la CLI. Importe habilidades desde directorios locales o repositorios Git HTTPS. Revise y conecte entradas de .mcp.json por separado.",
    },
    audit: {
      title: "Registro de actividad",
      text: "Verifique el tipo y la hora de los últimos 100 eventos de la organización, incluidos cambios de permisos, actualizaciones de modelos y conexiones, decisiones de revisores y asignación de tareas.",
    },
    titles: {
      title: "Títulos de chat",
      text: "Déjale a un modelo rápido que sugiera títulos o selecciona un proveedor y modelo específicos. El proveedor puede recibir texto adjunto. Para evitar una solicitud separada, usa el inicio del mensaje o renombra el chat tú mismo.",
    },
    deployment: {
      title: "Auto-alojamiento",
      text: "Despliega con Docker Compose, establece la dirección pública y configura los recursos del terminal. Usa el PostgreSQL y RustFS incluidos o conecta una base de datos externa y S3.",
    },
  },
};
