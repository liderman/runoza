(
  set -eu
  umask 077
  project='label=com.docker.compose.project=runoza'
  containers=$(docker ps -aq --filter "$project")
  volumes=$(docker volume ls -q --filter "$project")
  if [ -n "$containers$volumes" ]; then
    echo 'Existing Runoza project. See the upgrade guide.' >&2
    exit 1
  fi
  mkdir runoza
  cd runoza
  base='RELEASE_URL'
  for file in compose.yaml env.example; do
    curl -fsSL "$base/$file" -o "$file"
  done
  printf '%s\n' \
    'COMPOSE_SHA  compose.yaml' \
    'ENV_SHA  env.example' > checksums
  if command -v sha256sum >/dev/null; then
    sha256sum -c checksums
  else
    shasum -a 256 -c checksums
  fi
  cp env.example .env
  for key in POSTGRES_PASSWORD S3_ACCESS_KEY S3_SECRET_KEY SECRETS_KEY PROVIDER_SECRETS_KEY BOOTSTRAP_TOKEN; do
    value=$(openssl rand -hex 32)
    test "${#value}" = 64
    sed "s/^$key=$/$key=$value/" .env > .env.next
    mv .env.next .env
    grep -q "^$key=$value$" .env
  done
  docker compose config --quiet
  docker compose pull
  docker compose up -d --wait --wait-timeout 180
)
