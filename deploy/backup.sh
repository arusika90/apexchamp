#!/bin/sh
# Резервная копия: база и фото. Запускать из папки deploy на сервере, лучше по расписанию раз в сутки:
#   0 3 * * * cd /opt/apexchamp/deploy && ./backup.sh >> /var/log/apexchamp-backup.log 2>&1
# Копии складываются в ./backups и хранятся 14 дней. Раз в неделю копируйте папку на другой сервер или в облако:
# копия на том же диске не спасёт, если пропадёт сам сервер.
set -eu

DIR="$(cd "$(dirname "$0")" && pwd)/backups"
STAMP="$(date +%Y-%m-%d_%H%M)"
mkdir -p "$DIR"

docker compose exec -T db pg_dump -U apexchamp --format=custom apexchamp > "$DIR/db_$STAMP.dump"
docker compose run --rm --no-deps -T --user 0 -v "$DIR":/backup --entrypoint sh app -c "tar -czf /backup/files_$STAMP.tar.gz -C /data files"

find "$DIR" -type f -mtime +14 -delete
echo "$(date) копия готова: db_$STAMP.dump, files_$STAMP.tar.gz"
