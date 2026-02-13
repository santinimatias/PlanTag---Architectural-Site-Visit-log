import { createClient } from '@supabase/supabase-js';
import { Project, FloorPlanArea, Observation } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface DbProject {
  id: string;
  name: string;
  user_id: string;
  created_at: string;
  updated_at: string;
}

interface DbFloorPlanArea {
  id: string;
  project_id: string;
  name: string;
  image_data: string;
  sort_order: number;
  created_at: string;
}

interface DbObservation {
  id: string;
  area_id: string;
  seq_number: number;
  x_position: number;
  y_position: number;
  angle: number;
  photo_data: string | null;
  notes: string;
  created_at: string;
}

export const loadAllProjects = async (): Promise<Project[]> => {
  const { data: projectsData, error: projectsError } = await supabase
    .from('projects')
    .select('*')
    .order('updated_at', { ascending: false });

  if (projectsError) throw projectsError;
  if (!projectsData) return [];

  const projects: Project[] = [];

  for (const proj of projectsData) {
    const { data: areasData, error: areasError } = await supabase
      .from('floor_plan_areas')
      .select('*')
      .eq('project_id', proj.id)
      .order('sort_order');

    if (areasError) throw areasError;

    const areas: FloorPlanArea[] = [];

    for (const area of areasData || []) {
      const { data: observationsData, error: obsError } = await supabase
        .from('observations')
        .select('*')
        .eq('area_id', area.id)
        .order('seq_number');

      if (obsError) throw obsError;

      const observations: Observation[] = (observationsData || []).map((obs: DbObservation) => ({
        id: obs.id,
        seqNumber: obs.seq_number,
        x: obs.x_position,
        y: obs.y_position,
        angle: obs.angle,
        photo: obs.photo_data,
        notes: obs.notes,
        timestamp: new Date(obs.created_at).getTime(),
      }));

      areas.push({
        id: area.id,
        name: area.name,
        image: area.image_data,
        observations,
      });
    }

    projects.push({
      id: proj.id,
      name: proj.name,
      areas,
      timestamp: new Date(proj.updated_at).getTime(),
    });
  }

  return projects;
};

export const saveProject = async (project: Project): Promise<void> => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const { error: projectError } = await supabase
    .from('projects')
    .upsert({
      id: project.id,
      name: project.name,
      user_id: user.id,
      updated_at: new Date().toISOString(),
    });

  if (projectError) throw projectError;

  const existingAreaIds = new Set<string>();
  const existingObsIds = new Set<string>();

  for (let i = 0; i < project.areas.length; i++) {
    const area = project.areas[i];
    existingAreaIds.add(area.id);

    const { error: areaError } = await supabase
      .from('floor_plan_areas')
      .upsert({
        id: area.id,
        project_id: project.id,
        name: area.name,
        image_data: area.image,
        sort_order: i,
      });

    if (areaError) throw areaError;

    for (const obs of area.observations) {
      existingObsIds.add(obs.id);

      const { error: obsError } = await supabase
        .from('observations')
        .upsert({
          id: obs.id,
          area_id: area.id,
          seq_number: obs.seqNumber,
          x_position: obs.x,
          y_position: obs.y,
          angle: obs.angle,
          photo_data: obs.photo,
          notes: obs.notes,
        });

      if (obsError) throw obsError;
    }

    const { data: existingObs } = await supabase
      .from('observations')
      .select('id')
      .eq('area_id', area.id);

    const obsToDelete = (existingObs || []).filter(
      (o: { id: string }) => !existingObsIds.has(o.id)
    );

    for (const obs of obsToDelete) {
      await supabase.from('observations').delete().eq('id', obs.id);
    }
  }

  const { data: existingAreas } = await supabase
    .from('floor_plan_areas')
    .select('id')
    .eq('project_id', project.id);

  const areasToDelete = (existingAreas || []).filter(
    (a: { id: string }) => !existingAreaIds.has(a.id)
  );

  for (const area of areasToDelete) {
    await supabase.from('floor_plan_areas').delete().eq('id', area.id);
  }
};

export const deleteProject = async (projectId: string): Promise<void> => {
  const { error } = await supabase
    .from('projects')
    .delete()
    .eq('id', projectId);

  if (error) throw error;
};
