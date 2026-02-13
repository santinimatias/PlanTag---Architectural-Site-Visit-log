/*
  # Fix Security Issues - Index Optimization

  1. Changes
    - Optimize RLS policies on projects table to ensure idx_projects_user_id is used
    - Remove subquery wrapper around auth.uid() to enable index usage
    - Rewrite policies with direct auth.uid() comparison for better performance

  2. Security
    - Maintains same security level with improved performance
    - Ensures index is utilized by query planner

  3. Performance
    - Direct auth.uid() comparison allows index usage
    - Reduces query planning overhead
*/

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can create own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can update own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON public.projects;

-- Recreate policies with optimized expressions for index usage
CREATE POLICY "Users can view own projects"
  ON public.projects
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own projects"
  ON public.projects
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON public.projects
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
  ON public.projects
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
