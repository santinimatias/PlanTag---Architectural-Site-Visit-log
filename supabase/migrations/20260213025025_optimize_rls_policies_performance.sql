/*
  # Optimize RLS Policies for Performance

  ## Overview
  This migration optimizes all RLS policies to improve query performance at scale by
  wrapping auth.uid() calls in subqueries. This prevents the function from being
  re-evaluated for each row.

  ## Performance Optimization
  - Replace `auth.uid()` with `(select auth.uid())` in all policies
  - The subquery ensures auth.uid() is evaluated once and cached for the entire query
  - This significantly improves performance when dealing with large datasets

  ## Changes Made

  ### Projects Table
  - Optimized all 4 policies (SELECT, INSERT, UPDATE, DELETE)

  ### Floor Plan Areas Table
  - Optimized all 4 policies (SELECT, INSERT, UPDATE, DELETE)

  ### Observations Table
  - Optimized all 4 policies (SELECT, INSERT, UPDATE, DELETE)

  ## Reference
  See: https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select
*/

-- Drop existing policies for projects table
DROP POLICY IF EXISTS "Users can view own projects" ON projects;
DROP POLICY IF EXISTS "Users can create own projects" ON projects;
DROP POLICY IF EXISTS "Users can update own projects" ON projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON projects;

-- Create optimized RLS policies for projects table
CREATE POLICY "Users can view own projects"
  ON projects FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Users can create own projects"
  ON projects FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can update own projects"
  ON projects FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can delete own projects"
  ON projects FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- Drop existing policies for floor_plan_areas table
DROP POLICY IF EXISTS "Users can view areas in own projects" ON floor_plan_areas;
DROP POLICY IF EXISTS "Users can create areas in own projects" ON floor_plan_areas;
DROP POLICY IF EXISTS "Users can update areas in own projects" ON floor_plan_areas;
DROP POLICY IF EXISTS "Users can delete areas in own projects" ON floor_plan_areas;

-- Create optimized RLS policies for floor_plan_areas table
CREATE POLICY "Users can view areas in own projects"
  ON floor_plan_areas FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users can create areas in own projects"
  ON floor_plan_areas FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users can update areas in own projects"
  ON floor_plan_areas FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users can delete areas in own projects"
  ON floor_plan_areas FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = floor_plan_areas.project_id
      AND projects.user_id = (select auth.uid())
    )
  );

-- Drop existing policies for observations table
DROP POLICY IF EXISTS "Users can view observations in own projects" ON observations;
DROP POLICY IF EXISTS "Users can create observations in own projects" ON observations;
DROP POLICY IF EXISTS "Users can update observations in own projects" ON observations;
DROP POLICY IF EXISTS "Users can delete observations in own projects" ON observations;

-- Create optimized RLS policies for observations table
CREATE POLICY "Users can view observations in own projects"
  ON observations FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM floor_plan_areas
      JOIN projects ON projects.id = floor_plan_areas.project_id
      WHERE floor_plan_areas.id = observations.area_id
      AND projects.user_id = (select auth.uid())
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
      AND projects.user_id = (select auth.uid())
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
      AND projects.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM floor_plan_areas
      JOIN projects ON projects.id = floor_plan_areas.project_id
      WHERE floor_plan_areas.id = observations.area_id
      AND projects.user_id = (select auth.uid())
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
      AND projects.user_id = (select auth.uid())
    )
  );
