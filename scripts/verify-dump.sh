#!/usr/bin/env bash
# Prove a dump can be restored: load it into an empty, throwaway database and
# check that the schema and the orders are in it.
#
#   scripts/verify-dump.sh <file.dump> <throwaway-database-url> [min-orders] [min-products]
#
# The target database is replaced by the dump, so it refuses anything that is
# not on this machine.
set -euo pipefail

dump=$1
target=$2
min_orders=${3:-0}
min_products=${4:-1}

case "$target" in
  *@127.0.0.1:* | *@localhost:*) ;;
  *) echo "Refusing: the target must be a local throwaway database." >&2; exit 2 ;;
esac

ask() { psql "$target" -v ON_ERROR_STOP=1 -Atqc "$1" | tr -d '\r'; }

pg_restore --dbname="$target" --no-owner --no-privileges --clean --if-exists --exit-on-error "$dump"

version=$(ask "select version_num from alembic_version")
orders=$(ask "select count(*) from orders")
products=$(ask "select count(*) from products")
echo "Restored: schema $version, $orders orders, $products products."

if [ -z "$version" ] || [ "$orders" -lt "$min_orders" ] || [ "$products" -lt "$min_products" ]; then
  echo "The restored copy is missing data (expected at least $min_orders orders and $min_products products)." >&2
  exit 1
fi
