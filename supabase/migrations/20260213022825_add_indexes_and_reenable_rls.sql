/*
  # Add Foreign Key Indexes and Re-enable RLS with Public Access

  ## Changes Made
  
  1. **Add Performance Indexes**
     - Add index on `floor_plan_areas.project_id` for FK lookups
     - Add index on `observations.area_id` for FK lookups
  
  2. **Re-enable RLS**
     - Enable RLS on all tables
     - Create policies for anonymous and authenticated users
     - Policies allow public access but are explicit about it
  
  ## Security Model
  
  Since the app currently has no authentication, we allow both anonymous (anon)
  and authenticated users full access. This is better than disabling RLS because:
  - It's explicit about the security model
  - It will be easier to tighten policies when authentication is added
  - RLS is properly enforced by the database
*/

-- Add indexes for foreign key columns to improve query performance
CREATE INDEX IF NOT EXISTS idx_floor_plan_areas_project_id ON floor_plan_areas(project_id);
CREATE INDEX IF NOT EXISTS idx_observations_area_id ON observations(area_id);

-- Re-enable RLS on all tables
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE floor_plan_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE observations ENABLE ROW LEVEL SECURITY;

-- Create policies for projects table
CREATE POLICY "Allow public read access to projects"
  ON projects FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public insert access to projects"
  ON projects FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow public update access to projects"
  ON projects FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public delete access to projects"
  ON projects FOR DELETE
  TO anon, authenticated
  USING (true);

-- Create policies for floor_plan_areas table
CREATE POLICY "Allow public read access to floor_plan_areas"
  ON floor_plan_areas FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public insert access to floor_plan_areas"
  ON floor_plan_areas FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow public update access to floor_plan_areas"
  ON floor_plan_areas FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public delete access to floor_plan_areas"
  ON floor_plan_areas FOR DELETE
  TO anon, authenticated
  USING (true);

-- Create policies for observations table
CREATE POLICY "Allow public read access to observations"
  ON observations FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public insert access to observations"
  ON observations FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow public update access to observations"
  ON observations FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public delete access to observations"
  ON observations FOR DELETE
  TO anon, authenticated
  USING (true);

-- Update table comments to reflect new security model
COMMENT ON TABLE projects IS 'Public access app with RLS enabled. Policies allow access to anon and authenticated users. Restrict policies when adding user-specific features.';
COMMENT ON TABLE floor_plan_areas IS 'Public access app with RLS enabled. Policies allow access to anon and authenticated users. Restrict policies when adding user-specific features.';
COMMENT ON TABLE observations IS 'Public access app with RLS enabled. Policies allow access to anon and authenticated users. Restrict policies when adding user-specific features.';
