---
title: "Instalar Runóza"
---

Runóza se ejecuta en tu servidor. Una vez que esté en funcionamiento, todos los miembros de tu equipo pueden usar un navegador. La [app de escritorio](guide:desktop/) agrega carpetas locales y un navegador incrustado.

Para usar un agente de IA con acceso a la terminal, elija **Copiar prompt de instalación** en la [página de inicio](/#agent-install) y pegue el texto en el chat de su agente. El icono de ojo abre una vista previa. El sitio web en sí no instala nada. Verifique dónde planea desplegar el servidor el agente. Introduzca contraseñas, claves y el primer token de inicio de sesión en Runóza usted mismo.

Para probarlo en su computadora, [copie los comandos Docker Compose](/#docker). Generan las claves e inician el servidor. Siga los pasos manuales a continuación para configurar un servidor para su equipo.

Para un despliegue de equipo, primero [planee su piloto](guide:pilot/).

## Descargar una versión

Use **Docker Engine y Docker Compose v2** en un host Linux amd64 o arm64. La imagen del servidor incluye la aplicación. Compose inicia PostgreSQL, RustFS y una terminal compartida junto a ella.

:::caution[¿Instalación existente?]
Siga la [guía de actualización](guide:upgrades/) para conservar sus datos y claves.
:::

Para una nueva instalación, elija una etiqueta desde [GitHub Releases](https://github.com/liderman/runoza/releases). Incluya el prefijo `v`, por ejemplo `{{release}}`. Ejecute los dos bloques en la misma shell Linux o macOS. El segundo descarga y verifica los archivos.

<!-- install -->

## Configurar el servidor

Después de que ambas verificaciones digan `OK`, ejecute `cd runoza` y abra `.env`. Genere seis secretos independientes usando `openssl rand -hex 32` una vez para **cada uno de los seis campos a continuación**. Deje campos opcionales vacíos, como las listas de autorización MCP, sin cambios.

- `POSTGRES_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` protegen la base de datos y el almacenamiento.
- `SECRETS_KEY` y `PROVIDER_SECRETS_KEY` deben ser cada uno 64 caracteres hexadecimales. Realice su copia de seguridad con los datos.
- `BOOTSTRAP_TOKEN` debe tener al menos 32 caracteres. Úsalo para crear el primer administrador y mantenerlo configurado para los siguientes arranques del servidor.

Mantenga la dirección local `http://127.0.0.1:3000` para una prueba en el mismo host. Para uso remoto, coloque un proxy inverso HTTPS delante del servicio y establezca `PUBLIC_ORIGIN` en el origen exacto del navegador, sin barra final. Si el proxy está en otra máquina, establezca `BIND_ADDRESS` en la dirección LAN del servidor y restrinja el acceso a ese proxy.

## Iniciar y verificar

```sh
docker compose config --quiet &&
  docker compose pull &&
  docker compose up -d --wait --wait-timeout 180
docker compose ps -a
```

En una instalación estándar, busque cinco servicios sanos. Las tareas de una sola ejecución `migrate` y `terminal-init` deben salir con el código 0. Abra la dirección configurada, ingrese `BOOTSTRAP_TOKEN` y cree un administrador. [Conecte un modelo](guide:models/) para iniciar su primera conversación.

Para apagar y conservar los volúmenes nombrados, ejecute `docker compose down`. El terminal compartido está destinado a una organización de confianza. [Verifique cómo funciona la ejecución](guide:workspace/) antes de dar acceso al equipo.

[Referencia técnica en GitHub](https://github.com/liderman/runoza/blob/main/README.md#quick-start)
