
export interface Observation {
  id: string;
  seqNumber: number; // Identification number (1, 2, 3...)
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  angle: number; // 0-360 degrees
  photo: string | null; // base64
  notes: string;
  timestamp: number;
}

export interface FloorPlanArea {
  id: string;
  name: string;
  image: string; // base64
  observations: Observation[];
}

export interface Project {
  id: string;
  name: string;
  areas: FloorPlanArea[];
  timestamp: number;
}

export type ViewState = 'upload' | 'naming_project' | 'add_plan' | 'inspect';
