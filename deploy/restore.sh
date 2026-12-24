#!/bin/sh
set -eu
db=/var/lib/ai-terrarium/ai-terrarium.db
for file in "$db" "$db-wal" "$db-shm" "$db-journal"; do
    if [ -e "$file" ] || [ -L "$file" ]; then
        echo "Refusing to overwrite $file" >&2
        exit 1
    fi
done
litestream restore -config /etc/litestream.yml "$db"
exec /usr/local/bin/ai-terrarium api db check --db "$db"
