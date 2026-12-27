import schemaSql001 from '../../supabase/migrations/001_production_schema.sql?raw';
import schemaSql002 from '../../supabase/migrations/002_complete_rls_and_vault.sql?raw';

export const SUPABASE_SQL_SCHEMA = `${schemaSql001}\n\n${schemaSql002}`;
