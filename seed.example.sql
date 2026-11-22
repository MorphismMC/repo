-- Example repositories. Apply with `pnpm db` (`DB` resolves to the UUID):
--   pnpm db query DB --local --sql=@seed.example.sql
--   pnpm db query DB --sql=@seed.example.sql
INSERT INTO repositories (name, visibility) VALUES
  ('releases', 'public'),
  ('snapshots', 'public'),
  ('internal', 'private');

-- Access tokens are created via `pnpm token:add`, e.g.:
--   pnpm token:add admin --perm=token:admin --perm=repo:admin --route=*:read,write,delete
--   pnpm token:add ci --route=releases/:read --route=snapshots/:read,write --route=internal/:read
-- then execute the printed INSERT via `pnpm db query DB --sql=@file`.
