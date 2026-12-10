-- Dev database bootstrap. The app role must NOT be a superuser: Postgres
-- superusers bypass row-level security even with FORCE RLS (T-002 test).
CREATE ROLE spandan LOGIN PASSWORD 'spandan' NOSUPERUSER CREATEDB;
ALTER DATABASE spandan OWNER TO spandan;
GRANT ALL ON SCHEMA public TO spandan;
