/*
  # Fix Security and Performance Issues

  ## Changes Made
  
  1. **Remove Unused Indexes**
     - Drop `idx_floor_plan_areas_project_id` (unused)
     - Drop `idx_observations_area_id` (unused)
     - Drop `idx_observations_seq_number` (unused)
  
  2. **Fix Function Security**
     - Set immutable search_path for `update_updated_at_column` function
  
  3. **Fix RLS Security Issues**
     - Drop insecure "always true" RLS policies
     - Disable RLS on all tables since app has no authentication
     - NOTE: When authentication is added, RLS must be re-enabled with proper policies
  
  ## Security Notes
  
  The current application does not have authentication, so RLS policies that use 
  `USING (true)` effectively provide no security while creating a false sense of 
  protection. For now, RLS is disabled. When authentication is implemented, RLS 
  should be re-enabled with proper policies that check user ownership.
*/

-- Remove unused indexes
DROP INDEX IF EXISTS idx_floor_plan_areas_project_id;
DROP INDEX IF EXISTS idx_observations_area_id;
DROP INDEX IF EXISTS idx_observations_seq_number;

-- Fix function search path security issue
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Drop insecure "always true" RLS policies
DROP POLICY IF EXISTS "Allow public read access to projects" ON projects;
DROP POLICY IF EXISTS "Allow public insert access to projects" ON projects;
DROP POLICY IF EXISTS "Allow public update access to projects" ON projects;
DROP POLICY IF EXISTS "Allow public delete access to projects" ON projects;

DROP POLICY IF EXISTS "Allow public read access to floor_plan_areas" ON floor_plan_areas;
DROP POLICY IF EXISTS "Allow public insert access to floor_plan_areas" ON floor_plan_areas;
DROP POLICY IF EXISTS "Allow public update access to floor_plan_areas" ON floor_plan_areas;
DROP POLICY IF EXISTS "Allow public delete access to floor_plan_areas" ON floor_plan_areas;

DROP POLICY IF EXISTS "Allow public read access to observations" ON observations;
DROP POLICY IF EXISTS "Allow public insert access to observations" ON observations;
DROP POLICY IF EXISTS "Allow public update access to observations" ON observations;
DROP POLICY IF EXISTS "Allow public delete access to observations" ON observations;

-- Disable RLS since there's no authentication
-- This is more honest than having "always true" policies
ALTER TABLE projects DISABLE ROW LEVEL SECURITY;
ALTER TABLE floor_plan_areas DISABLE ROW LEVEL SECURITY;
ALTER TABLE observations DISABLE ROW LEVEL SECURITY;

-- Add comment explaining the security model
COMMENT ON TABLE projects IS 'RLS disabled - no authentication in app. Enable RLS with proper policies when auth is added.';
COMMENT ON TABLE floor_plan_areas IS 'RLS disabled - no authentication in app. Enable RLS with proper policies when auth is added.';
COMMENT ON TABLE observations IS 'RLS disabled - no authentication in app. Enable RLS with proper policies when auth is added.';
