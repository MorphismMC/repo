-- Example repositories. Apply with (cf d1 takes the database ID, not the name):
--   pnpm exec cf d1 query REPLACE_WITH_D1_DATABASE_ID --local --sql "$(cat seed.example.sql)"
--   pnpm exec cf d1 query REPLACE_WITH_D1_DATABASE_ID --sql "$(cat seed.example.sql)"
INSERT INTO repositories (name, visibility) VALUES
  ('releases', 'public'),
  ('snapshots', 'public'),
  ('internal', 'private');

-- Access tokens are created via `pnpm token:add`, e.g.:
--   pnpm token:add admin --perm=token:admin --perm=repo:admin --route=*:read,write,delete
--   pnpm token:add ci --route=releases/:read --route=snapshots/:read,write --route=internal/:read
-- then execute the printed INSERT via `cf d1 query <ID> --sql`.
