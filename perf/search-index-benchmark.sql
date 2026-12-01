-- Isolated search benchmark: does the trigram index actually get used?
--
-- The production index file (deploy/sql/production-indexes-concurrent.sql) adds
-- GIN trigram indexes that Alembic deliberately does not manage. This script
-- proves their effect on a throwaway synthetic table so the numbers are not
-- confused with the small development catalog.
--
-- Run against the local Compose database (creates and drops its own database):
--
--   docker compose exec -T db psql -U crewww -d postgres -v ON_ERROR_STOP=1 \
--     -f - < perf/search-index-benchmark.sql
--
-- Nothing here touches application tables.

\set ON_ERROR_STOP on

DROP DATABASE IF EXISTS crewww_searchbench;
CREATE DATABASE crewww_searchbench;
\connect crewww_searchbench

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE bench_products (
    id serial PRIMARY KEY,
    name text NOT NULL,
    description text NOT NULL
);

-- 50k rows with a realistic shape: short brand/name prefix, longer copy.
INSERT INTO bench_products (name, description)
SELECT
    (ARRAY['Psychedelic', 'Static', 'Void', 'Ember', 'Drift', 'Lunar'])[1 + (g % 6)]
        || ' ' || (ARRAY['Hoodie', 'Tee', 'Cargo', 'Jacket'])[1 + (g % 4)]
        || ' ' || g,
    'Heavyweight cotton piece number ' || g
        || ' with a garment-dyed finish, boxy fit and embroidered glyph.'
FROM generate_series(1, 50000) AS g;

ANALYZE bench_products;

\echo '=== BEFORE INDEX: selective term (2 matches expected) ==='
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT id FROM bench_products WHERE name ILIKE '%hoodie 417%' OR description ILIKE '%hoodie 417%';

\echo '=== BEFORE INDEX: broad term (matches most rows) ==='
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT id FROM bench_products WHERE name ILIKE '%hoodie%' OR description ILIKE '%hoodie%';

\echo '=== BEFORE INDEX: short term (below trigram length) ==='
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT id FROM bench_products WHERE name ILIKE '%a%' OR description ILIKE '%a%';

CREATE INDEX bench_products_name_trgm ON bench_products USING gin (name gin_trgm_ops);
CREATE INDEX bench_products_description_trgm ON bench_products USING gin (description gin_trgm_ops);
ANALYZE bench_products;

\echo '=== AFTER INDEX: selective term ==='
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT id FROM bench_products WHERE name ILIKE '%hoodie 417%' OR description ILIKE '%hoodie 417%';

\echo '=== AFTER INDEX: broad term ==='
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT id FROM bench_products WHERE name ILIKE '%hoodie%' OR description ILIKE '%hoodie%';

\echo '=== AFTER INDEX: short term ==='
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT id FROM bench_products WHERE name ILIKE '%a%' OR description ILIKE '%a%';

\echo '=== Sample outcome count for the selective term ==='
SELECT count(*) FROM bench_products WHERE name ILIKE '%hoodie 417%' OR description ILIKE '%hoodie 417%';

\connect postgres
DROP DATABASE crewww_searchbench;
