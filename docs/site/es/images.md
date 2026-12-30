---
title: "Generación y edición de imágenes"
sidebar:
  label: "Trabajar con imágenes"
---

Runóza puede describir una foto, generar una imagen a partir de texto o editar una imagen existente. Un administrador del sistema asigna un modelo a cada operación por separado. La edición funciona sin análisis de imágenes. Las revisiones automáticas de borradores también requieren un modelo de análisis.

[Proporcionar imágenes de origen](#3-prepare-los-inputs) · [Limitar el área de edición](#4-restringe-el-área-de-edición-si-es-necesario) · [Comparar APIs](guide:capabilities/#matriz-de-conexión)

## 1. Verificar capacidades del modelo

En **Configuración → Modelos**, actualiza el [catálogo](guide:models/), habilita el modelo, haz clic en su nombre y expande **Imágenes**. Comienza con **Automático**. Si el catálogo es incompleto, consulta a tu proveedor y solo sobrescribe las capacidades verificadas.:

- **Protocolo de imágenes.** Elige **OpenAI Images · LiteLLM** para `/images/generations` y `/images/edits`. Para una API que utiliza `/images`, elige **OpenRouter Images**. Si tu servidor utiliza `/chat/completions` junto con `modalities`, elige **Chat Completions · modalidades**.:
- **Texto a imagen** hace que el modelo sea elegible como generador. Actívalo cuando el modelo cree imágenes a partir de texto únicamente.:
- La **edición de instrucciones** es necesaria para las imágenes de entrada. Si LiteLLM informa solo generación pero también has probado la edición, selecciona **Sí**. Aparecen opciones adicionales del editor. Seleccionar **No** borra la configuración de máscara.
- **Imágenes de entrada máximas** incluye la primera imagen y todas las referencias. Reemplazar un objeto en una escena con uno de otra foto necesita al menos dos espacios. Runóza permite hasta 16. Los proveedores pueden aceptar menos. Una máscara separada no ocupa un espacio. Revisa el rango de entrada mostrado debajo de la configuración. Algunos editores requieren múltiples entradas.
- **Dimensiones de píxeles** debe activarse si la API acepta dimensiones explícitas. Este campo está oculto para Chat Completions. Las proporciones de aspecto, resoluciones, niveles de calidad y fondos disponibles dependen del modelo.
- Deje **Mostrar como modelo de chat** desactivado para salidas de solo imágenes. El chat y el análisis requieren respuestas de texto. Con **Automático**, un modelo configurado para generación o edición se oculta del chat a menos que el catálogo lo liste como modelo de chat.:

**Reestablecer ajustes de imagen** elimina las sobreescrituras manuales en esta sección, incluido el uso de máscaras. Guarde el diálogo del modelo para aplicar los cambios.:

## 2. Asignar herramientas:

Abra **Configuración → Administración → Asistente**. Seleccione los modelos y elija **Guardar**. Puede usar un modelo para varios roles si soporta las operaciones correspondientes. **Apagado** desactiva únicamente esa herramienta.:

| Configuración | Lo que recibe el proveedor: | Cómo probar en un nuevo chat: |
| --- | --- | --- |
| Análisis de imágenes | Imágenes de adjuntos, archivos del espacio de trabajo, MCP o capturas de pantalla para análisis. El chat recibe texto. | Adjunta un gráfico de ejemplo y pide las etiquetas. |
| Modelo de generación de imágenes | La descripción y las opciones de salida. | Pide una tetera roja sobre una mesa blanca. |
| Modelo de edición de imágenes | Instrucciones, imágenes de entrada seleccionadas y una máscara si la API lo acepta. | Pide convertir la tetera en azul manteniendo el fondo. La respuesta incluye un nuevo archivo y el original permanece en el chat. |

Si una lista está vacía, verifica que [ambos la conexión y el modelo estén habilitados](guide:models/). Para análisis, lista el modelo en el chat y verifica que acepte entrada de imágenes. Para edición, revisa **Edición de instrucciones**. Desactiva el modo **Plan** de solo lectura antes de generar o editar imágenes.

## 3. Prepare los inputs

Añade archivos usando **+**, arrástralos al compositor o pégalos. Revisa el orden y explica cómo usar cada archivo. Por ejemplo, “Mantén la habitación en la primera foto y reemplaza la silla con la silla de la segunda foto.” Para comparar, pregunta “Compara el resultado con la primera foto y lista los cambios en el fondo.”

Use PNG, JPEG o imágenes WebP estáticas. Cada archivo puede tener un máximo de 10 MiB y 20 megapíxeles, con un límite de 16.384 píxeles por lado. Puede adjuntar hasta 10 archivos en un solo mensaje. También puede hacer referencia a imágenes en mensajes anteriores. Para la edición, mantenga todos los inputs, incluida la máscara, dentro de 32 MiB.

Para el análisis, puedes solicitar un primer plano de una región en la primera imagen, con un zoom de hasta 4×. Las imágenes de referencia se mantienen completas. Una comparación soporta una imagen principal y hasta 16 referencias distintas, con un límite total de 32 MiB tanto antes como después de la preparación. Si el texto es difícil de leer, solicita un área más pequeña o compara menos archivos.

Para los detalles legales, el agente puede primero pedir al modelo que localice un objetivo. Si el modelo identifica su centro y orientación, el agente envía tanto la vista completa como un recorte ampliada del original en una segunda solicitud. Para leer etiquetas rotadas o pantallas de instrumentos, el agente puede mostrar la misma imagen o recorte en cuatro orientaciones en una sola solicitud. El proveedor debe soportar múltiples imágenes. Esto puede consumir más tokens. Verifique lecturas inciertas contra una escala o otra foto.

## 4. Restringe el área de edición si es necesario

Las máscaras comienzan en blanco. Prueba primero las instrucciones e imágenes de origen. Si el editor cambia demasiado, habilita **Imágenes → Usar máscaras** en el diálogo del modelo y guarda. Esto permite que el agente y sus hijos seleccionen una región. Para límites precisos, adjunta una máscara PNG que coincida con las dimensiones de la primera imagen y identifícala por nombre. Los píxeles transparentes indican el área de edición. La máscara debe contener al menos un píxel completamente transparente. Mantén la relación de aspecto de la salida igual a la de la primera imagen.

La **API acepta una máscara PNG** está disponible para OpenAI Images. Con las máscaras activadas, elija **Sí** si la API acepta un PNG separado. Runóza envía la selección al editor. Con **No**, OpenRouter Images o Chat Completions, Runóza aplica la máscara localmente después de editar. Cambiar de OpenAI Images borra la configuración de máscara de API manual. Cambiar a Chat Completions también borra la configuración de dimensiones de píxeles.

En ambos casos, Runóza restaura los píxeles originales fuera de la selección. Un objeto que se mueva fuera del límite puede quedar recortado. Amplíe la selección o desactive las máscaras para cambios en toda la composición.

## Bocetos y costos

En [Configuración del asistente](guide:assistant/), establece un límite compartido de intentos de generación y edición para el agente y sus hijos. El predeterminado es seis por ejecución. Un intento enviado cuenta incluso en caso de tiempo de espera. La preparación y análisis de máscaras no utilizan este presupuesto.

Con el análisis habilitado, el modelo de análisis puede recibir la solicitud del usuario, el borrador, las imágenes de origen y la mejor versión anterior para comparar cuando caben en la solicitud. Cada llamada de generación, edición y análisis puede facturarse por separado. Las imágenes seleccionadas para la respuesta final se guardan en el chat. Los otros borradores son temporales.
