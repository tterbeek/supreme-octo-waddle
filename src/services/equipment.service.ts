import type { EquipmentClassificationValue } from "../components/EquipmentClassification";
import { supabase } from "../supabaseClient";
import type { Equipment } from "../types";

export async function fetchActiveEquipment(userId: string) {
  const { data, error } = await supabase
    .from("equipment")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (error) {
    console.error("[Equipment] Error fetching equipment:", error.message);
    return [];
  }

  return (data || []) as Equipment[];
}

export async function fetchAllEquipment(userId: string) {
  const { data, error } = await supabase
    .from("equipment")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[Equipment] Error fetching equipment:", error.message);
    return [];
  }

  return (data || []) as Equipment[];
}

export async function createEquipment(params: {
  userId: string;
  name: string;
  notes?: string;
  activityTypes?: string[];
  classification?: EquipmentClassificationValue;
}) {
  const { data, error } = await supabase
    .from("equipment")
    .insert([
      {
        user_id: params.userId,
        name: params.name,
        notes: params.notes ?? null,
        activity_types: params.activityTypes ?? [],
        category: params.classification?.category ?? null,
        electric_assist: params.classification?.category==="bike" ? params.classification.electricAssist : null,
      },
    ])
    .select("*")
    .single();

  if (error) {
    console.error("[Equipment] Error creating equipment:", error.message);
    return { equipment: null, error };
  }

  return { equipment: (data as Equipment) || null, error: null };
}

export async function updateEquipment(
  equipmentId: string,
  updates: { name: string; notes?: string | null; activityTypes?: string[]; classification?: EquipmentClassificationValue }
) {
  const { data, error } = await supabase
    .from("equipment")
    .update({
      name: updates.name,
      notes: updates.notes ?? null,
      ...(updates.classification ? { category: updates.classification.category, electric_assist: updates.classification.category==="bike" ? updates.classification.electricAssist : null } : {}),
      ...(updates.activityTypes ? { activity_types: updates.activityTypes } : {}),
    })
    .eq("id", equipmentId)
    .select("*")
    .single();

  if (error) {
    console.error("[Equipment] Error updating equipment:", error.message);
    return { equipment: null, error };
  }

  return { equipment: (data as Equipment) || null, error: null };
}

export async function setEquipmentActive(equipmentId: string, isActive: boolean) {
  const { data, error } = await supabase
    .from("equipment")
    .update({ is_active: isActive })
    .eq("id", equipmentId)
    .select("*")
    .single();

  if (error) {
    console.error("[Equipment] Error updating equipment status:", error.message);
    return { equipment: null, error };
  }

  return { equipment: (data as Equipment) || null, error: null };
}

export async function fetchEquipmentForActivity(activityId: string) {
  const { data, error } = await supabase
    .from("activity_equipment")
    .select(
      "equipment:equipment_id (id, user_id, name, notes, is_active, created_at, category, electric_assist, activity_types)"
    )
    .eq("activity_id", activityId);

  if (error) {
    console.error("[Equipment] Error fetching activity equipment:", error.message);
    return [];
  }

  return (data || [])
    .map((item: any) => item.equipment as Equipment)
    .filter(Boolean);
}

export async function replaceActivityEquipment(
  activityId: string,
  equipmentIds: string[]
) {
  const ids = [...new Set(equipmentIds)];
  const { error } = await supabase.rpc("set_activity_equipment", { p_activity: activityId, p_ids: ids });
  // Older hosted schemas do not yet have the challenge-aware atomic RPC.
  // Never bypass permission, validation or network failures from an existing RPC.
  if (!error || error.code !== "PGRST202") return { error };

  const activity = await supabase.from("activities").select("id, import_status")
    .eq("id", activityId).maybeSingle();
  if (activity.error) return { error: activity.error };
  if (!activity.data || activity.data.import_status !== "ready") {
    return { error: new Error("Activity unavailable") };
  }
  const existing = await supabase.from("activity_equipment").select("equipment_id")
    .eq("activity_id", activityId);
  if (existing.error) return { error: existing.error };
  const previous = new Set((existing.data || []).map(row => row.equipment_id));
  const additions = ids.filter(id => !previous.has(id));
  const removals = [...previous].filter(id => !ids.includes(id));
  // Insert first: failed/unauthorized additions must not erase saved selections.
  // Existing table RLS checks ownership of both activity and equipment.
  if (additions.length) {
    const inserted = await supabase.from("activity_equipment").insert(
      additions.map(equipment_id => ({ activity_id: activityId, equipment_id }))
    );
    if (inserted.error) return { error: inserted.error };
  }
  if (removals.length) {
    const deleted = await supabase.from("activity_equipment").delete()
      .eq("activity_id", activityId).in("equipment_id", removals);
    if (deleted.error) return { error: deleted.error };
  }
  return { error: null };
}

export async function replacePresetEquipment(
  presetId: string,
  equipmentIds: string[]
) {
  const { error: deleteError } = await supabase
    .from("preset_equipment")
    .delete()
    .eq("preset_id", presetId);

  if (deleteError) {
    console.error("[Equipment] Error clearing preset equipment:", deleteError.message);
    return { error: deleteError };
  }

  if (equipmentIds.length === 0) {
    return { error: null };
  }

  const { error } = await supabase.from("preset_equipment").insert(
    equipmentIds.map((equipmentId) => ({
      preset_id: presetId,
      equipment_id: equipmentId,
    }))
  );

  if (error) {
    console.error("[Equipment] Error linking equipment to preset:", error.message);
  }

  return { error };
}

export async function fetchRecentEquipment(activityType:string):Promise<Equipment[]> {
 try {
  const {data,error}=await supabase.rpc('recent_equipment_for_type',{p_type:activityType});
  if(error)return [];
  return (data||[]) as Equipment[];
 } catch {return [];}
}

export async function refreshActivityBikeDefault(activityId:string){
 const {error}=await supabase.rpc("refresh_activity_bike_default",{p_activity:activityId});return {error};
}
