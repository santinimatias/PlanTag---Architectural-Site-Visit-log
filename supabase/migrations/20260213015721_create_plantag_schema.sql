/*
  # PlanTag Database Schema

  ## Overview
  Creates the complete database schema for the PlanTag architectural photo annotation application.
  This migration sets up tables for projects, floor plan areas, and observations with proper
  relationships and security policies.

  ## New Tables

  ### `projects`
  - `id` (uuid, primary key) - Unique project identifier
  - `name` (text) - Project name (e.g., "Skyline Apartments")
  - `created_at` (timestamptz) - Project creation timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ### `floor_plan_areas`
  - `id` (uuid, primary key) - Unique area identifier
  - `project_id` (uuid, foreign key) - Reference to parent project
  - `name` (text) - Area/plan name (e.g., "1st Floor", "Basement")
  - `image_data` (text) - Base64 encoded floor plan image
  - `sort_order` (integer) - Display order within project
  - `created_at` (timestamptz) - Area creation timestamp

  ### `observations`
  - `id` (uuid, primary key) - Unique observation identifier
  - `area_id` (uuid, foreign key) - Reference to parent floor plan area
  - `seq_number` (integer) - Sequential observation number for display
  - `x_position` (numeric) - X coordinate as percentage (0-100)
  - `y_position` (numeric) - Y coordinate as percentage (0-100)
  - `angle` (numeric) - Direction angle in degrees (0-360)
  - `photo_data` (text) - Base64 encoded photo (nullable)
  - `notes` (text) - Observation notes/description
  - `created_at` (timestamptz) - Observation creation timestamp

  ## Security

  ### Row Level Security (RLS)
  - All tables have RLS enabled
  - Public access policies for demo/prototype purposes
  - In production, should be restricted to authenticated users with proper ownership checks

  ## Notes
  - Uses base64 encoding for images to support offline-first architecture
  - Cascading deletes ensure data integrity when removing projects/areas
  - Timestamps track creation and modification times
  - Sort order allows custom arrangement of floor plans
*/

-- Create projects table
CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create floor_plan_areas table
CREATE TABLE IF NOT EXISTS floor_plan_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  image_data text NOT NULL,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Create observations table
CREATE TABLE IF NOT EXISTS observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area_id uuid NOT NULL REFERENCES floor_plan_areas(id) ON DELETE CASCADE,
  seq_number integer NOT NULL,
  x_position numeric NOT NULL,
  y_position numeric NOT NULL,
  angle numeric NOT NULL,
  photo_data text,
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_floor_plan_areas_project_id ON floor_plan_areas(project_id);
CREATE INDEX IF NOT EXISTS idx_observations_area_id ON observations(area_id);
CREATE INDEX IF NOT EXISTS idx_observations_seq_number ON observations(area_id, seq_number);

-- Enable Row Level Security
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE floor_plan_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE observations ENABLE ROW LEVEL SECURITY;

-- Create policies for public access (for demo/prototype)
-- Note: In production, these should be restricted to authenticated users with ownership checks

CREATE POLICY "Allow public read access to projects"
  ON projects FOR SELECT
  USING (true);

CREATE POLICY "Allow public insert access to projects"
  ON projects FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Allow public update access to projects"
  ON projects FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public delete access to projects"
  ON projects FOR DELETE
  USING (true);

CREATE POLICY "Allow public read access to floor_plan_areas"
  ON floor_plan_areas FOR SELECT
  USING (true);

CREATE POLICY "Allow public insert access to floor_plan_areas"
  ON floor_plan_areas FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Allow public update access to floor_plan_areas"
  ON floor_plan_areas FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public delete access to floor_plan_areas"
  ON floor_plan_areas FOR DELETE
  USING (true);

CREATE POLICY "Allow public read access to observations"
  ON observations FOR SELECT
  USING (true);

CREATE POLICY "Allow public insert access to observations"
  ON observations FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Allow public update access to observations"
  ON observations FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public delete access to observations"
  ON observations FOR DELETE
  USING (true);

-- Create function to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically update updated_at
CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();