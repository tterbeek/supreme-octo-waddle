export type Preset = {
  route_polyline?: string | null;
  id: string;
  type: string;
  name: string;
  distance_km: number | null;
  duration_min: number | null;
  effort?: number; 
  equipment_ids?: string[];
  equipment?: Equipment[];
  preset_equipment?: { equipment: Equipment }[];
};

export type Equipment = {
  category?: "bike"|"shoes"|"other"|null;
  electric_assist?: "none"|"electric"|"unknown"|null;
  activity_types?: string[];
  id: string;
  user_id: string;
  name: string;
  notes: string | null;
  is_active: boolean;
  created_at?: string;
};


// src/types.ts
export type Goal = {
  id: string;
  user_id: string;
  activity_type:
    | "run"
    | "ride"
    | "walk"
    | "strength"
    | "yoga"
    | "dance"
    | "hike"
    | "swim"
    | "meditation"
    | "restore"
    | "other"
    | "any";
  metric: "distance" | "duration" | "count" | "move_miles";
  period: "week" | "month" | "year";
  target: number;
  name: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MoveNotesActivityType =
  | "run"
  | "ride"
  | "walk"
  | "strength"
  | "yoga"
  | "dance"
  | "hike"
  | "swim"
  | "meditation"
  | "restore"
  | "other";

export type StravaActivity = {
  id: number;
  name?: string | null;
  sport_type?: string | null;
  type?: string | null;
  start_date?: string | null;
  start_date_local?: string | null;
  moving_time?: number | null;
  elapsed_time?: number | null;
  distance?: number | null;
};
