#!/usr/bin/env bash
# Deploys the last commit: deploy/deploy.sh user@server
# Only committed files are sent, so local secrets never are. The server keeps its own deploy/.env, web.env and admin.env.
# Database migrations are not run here.
set -euo pipefail
server=${1:?usage: deploy/deploy.sh user@server}
dir=/opt/twinme
cd "$(git rev-parse --show-toplevel)"
[ -z "$(git status --porcelain)" ] || echo "Note: uncommitted changes are not deployed."
tag=$(git rev-parse --short HEAD)

ssh "$server" "cd $dir/deploy && test -s .env && test -s web.env && test -s admin.env" \
  || { echo "First create $dir/deploy/.env, web.env and admin.env on the server (see the .example files)."; exit 1; }
# A fresh folder per version, so files deleted from the project don't stay behind.
git archive HEAD | ssh "$server" "set -e; rm -rf $dir/build; mkdir -p $dir/build; tar -x -C $dir/build
  cp $dir/deploy/.env $dir/deploy/web.env $dir/deploy/admin.env $dir/build/deploy/"
ssh "$server" "set -e; cd $dir/build/deploy; export TAG=$tag
  docker compose build web
  docker compose up -d --no-build --wait --wait-timeout 120
  docker compose ps"
echo "Running $tag. To go back: ssh $server 'cd $dir/build/deploy && TAG=<older tag> docker compose up -d --no-build'"
