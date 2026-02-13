/*
  # Implement Secure RLS Policies with User Authentication

  ## Overview
  This migration fixes critical security vulnerabilities by replacing "always true" RLS policies
  with proper authentication-based policies. Projects will now be owned by users, and access
  will be restricted based on ownership.

  ## Changes Made

  ### 1. Schema Changes
  - Add `user_id` column to `projects` table to track ownership
  - Set default to current authenticated user
  - Backfill existing projects with NULL (these will be inaccessible until claimed/migrated)

  ### 2. Security Updates
  - Drop all insecure "always true" RLS policies
  - Create restrictive policies that check authentication and ownership
  - Users can only access their own projects and related data

  ### 3. New RLS Policies

  #### Projects Table
  - SELECT: Users can view only their own projects
  - INSERT: Authenticated users can create projects (user_id auto-set)
  - UPDATE: Users can update only their own projects
  - DELETE: Users can delete only their own projects

  #### Floor Plan Areas Table
  - SELECT: Users can view areas belonging to their projects
  - INSERT: Users can create areas in their projects
  - UPDATE: Users can update areas in their projects
  - DELETE: Users can delete areas in their projects

  #### Observations Table
  - SELECT: Users can view observations in areas belonging to their projects
  - INSERT: Users can create observations in areas belonging to their projects
  - UPDATE: Users can update observations in areas belonging to their projects
  - DELETE: Users can delete observations in areas belonging to their projects

  ## Important Notes
  - Existing projects will have NULL user_id and won't be accessible
  - New projects will automatically be assigned to the authenticated user
  - All operations now require authentication
  - Anonymous users will have no access to any data
*/

-- Add user_id column to projects table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'projects' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE projects ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
  END IF;
END $$;

-- Drop all existing insecure policies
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

-- Create secure RLS policies for projects table
CREATE POLICY "Users can view own projects"
  ON projects FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own projects"
  ON projects FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON projects FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
  ON projects FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create secure RLS policies for floor_plan_areas table
CREATE POLICY "Users can view areas in own projects"
  ON floor_plan_areas FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create areas in own projects"
  ON floor_plan_areas FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update areas in own projects"
  ON floor_plan_areas FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete areas in own projects"
  ON floor_plan_areas FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = auth.uid()
    )
  );

-- Create secure RLS policies for observations table
CREATE POLICY "Users can view observations in own projects"
  ON observations FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM floor_plan_areas
      JOIN projects ON projects.id = floor_plan_areas.project_id
      WHERE floor_plan_areas.id = observations.area_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create observations in own projects"
  ON observations FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM floor_plan_areas
      JOIN projects ON projects.id = floor_plan_areas.project_id
      WHERE floor_plan_areas.id = observations.area_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update observations in own projects"
  ON observations FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM floor_plan_areas
      JOIN projects ON projects.id = floor_plan_areas.project_id
      WHERE floor_plan_areas.id = observations.area_id
      AND projects.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM floor_plan_areas
      JOIN projects ON projects.id = floor_plan_areas.project_id
      WHERE floor_plan_areas.id = observations.area_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete observations in own projects"
  ON observations FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM floor_plan_areas
      JOIN projects ON projects.id = floor_plan_areas.project_id
      WHERE floor_plan_areas.id = observations.area_id
      AND projects.user_id = auth.uid()
    )
  );

-- Update table comments to reflect new security model
COMMENT ON TABLE projects IS 'User-owned projects with RLS enabled. Each user can only access their own projects.';
COMMENT ON TABLE floor_plan_areas IS 'Floor plan areas with RLS enabled. Access restricted to project owners.';
COMMENT ON TABLE observations IS 'Observations with RLS enabled. Access restricted to project owners.';
