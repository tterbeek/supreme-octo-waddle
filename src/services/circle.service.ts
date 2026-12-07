import { supabase } from "../supabaseClient";
import { socialHome } from "./social.service";
import { compressImage, createThumbnail, deleteActivityImages, uploadActivityImage } from "./activityMedia.service";

export const CIRCLE_ACCESS_UPDATED_EVENT = "movenotes:circle-access-updated";

export type CircleConnectionStatus = "pending" | "accepted" | "declined" | "removed" | "blocked";
export type CircleConnection = {
  id: string;
  requester_user_id: string;
  addressee_user_id: string;
  status: CircleConnectionStatus;
  created_at: string;
  responded_at: string | null;
};
export type CircleConnectedFriendLabel = {
  friend_user_id: string;
  label: string | null;
  profile_image_path: string | null;
  profile_thumb_path: string | null;
};
export type CircleInvitePreview = {
  invite_status: "active" | "invalid" | "expired" | "revoked" | "used";
  inviter_user_id: string | null;
  friendly_name: string | null;
  account_email: string | null;
  profile_image_path: string | null;
  profile_thumb_path: string | null;
};
export type OwnCircleProfile = {
  user_id: string;
  social_display_name: string | null;
  social_profile_image_path: string | null;
  social_profile_thumb_path: string | null;
  login_email: string | null;
};

export async function hasCircleAccess(_userId: string): Promise<boolean> {
  return (await socialHome()).enabled;
}

export async function fetchCircleConnectionState(userId: string) {
  const { data, error } = await supabase
    .from("user_connections")
    .select("status, requester_user_id, addressee_user_id")
    .or(`requester_user_id.eq.${userId},addressee_user_id.eq.${userId}`)
    .in("status", ["pending", "accepted"]);
  if (error) throw error;
  let acceptedCount = 0;
  let pendingCount = 0;
  for (const row of data || []) {
    if (row.status === "accepted") acceptedCount += 1;
    if (row.status === "pending") pendingCount += 1;
  }
  return { acceptedCount, pendingCount };
}

export async function fetchOwnCircleProfile(userId: string) {
  const { data, error } = await supabase.from("user_preferences")
    .select("user_id, social_display_name, social_profile_image_path, social_profile_thumb_path, login_email")
    .eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return (data || null) as OwnCircleProfile | null;
}

export async function saveOwnCircleProfile(params: {
  userId: string;
  socialDisplayName: string | null;
  socialProfileImagePath: string | null;
  socialProfileThumbPath: string | null;
}) {
  const { userId, socialDisplayName, socialProfileImagePath, socialProfileThumbPath } = params;
  const { error } = await supabase.from("user_preferences").upsert({
    user_id: userId,
    social_display_name: socialDisplayName,
    social_profile_image_path: socialProfileImagePath,
    social_profile_thumb_path: socialProfileThumbPath,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return true;
}

export async function uploadCircleProfileImage(params: {
  userId: string;
  file: File;
  previousImagePath?: string | null;
  previousThumbPath?: string | null;
}) {
  const { userId, file, previousImagePath, previousThumbPath } = params;
  const compressed = await compressImage(file);
  const thumb = await createThumbnail(file);
  const { imagePath, thumbPath } = await uploadActivityImage(userId, "circle-profile", compressed, thumb);
  const oldPaths = [previousImagePath, previousThumbPath].filter(
    (path): path is string => Boolean(path) && path !== imagePath && path !== thumbPath,
  );
  if (oldPaths.length) await deleteActivityImages(oldPaths);
  return { imagePath, thumbPath };
}

export async function fetchCircleConnections(userId: string) {
  const { data, error } = await supabase.from("user_connections")
    .select("id, requester_user_id, addressee_user_id, status, created_at, responded_at")
    .or(`requester_user_id.eq.${userId},addressee_user_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as CircleConnection[];
}

export async function fetchCircleConnectedFriendLabels(userId: string) {
  const { data, error } = await supabase.rpc("get_circle_connected_friends", { p_user_id: userId });
  if (error) throw error;
  return (data || []) as CircleConnectedFriendLabel[];
}

export async function createCircleInviteLink(userId: string) {
  const { data, error } = await supabase.rpc("create_circle_invite_link", { p_user_id: userId });
  if (error) throw error;
  const token = String(data || "");
  if (!token) throw new Error("Could not create invite link.");
  return token;
}

export async function getCircleInvitePreview(token: string) {
  const { data, error } = await supabase.rpc("get_circle_invite_preview", { p_token: token });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return {
    invite_status: "invalid",
    inviter_user_id: null,
    friendly_name: null,
    account_email: null,
    profile_image_path: null,
    profile_thumb_path: null,
  } satisfies CircleInvitePreview;
  return row as CircleInvitePreview;
}

export async function acceptCircleInvite(token: string, userId: string) {
  const { data, error } = await supabase.rpc("accept_circle_invite", { p_token: token, p_user_id: userId });
  if (error) throw error;
  return String(data || "");
}

export async function respondToCircleConnection(params: {
  connectionId: string;
  userId: string;
  nextStatus: "accepted" | "declined" | "removed" | "blocked";
}) {
  const { connectionId, userId, nextStatus } = params;
  const query = supabase.from("user_connections").update({
    status: nextStatus,
    responded_at: new Date().toISOString(),
  }).eq("id", connectionId);
  const { error } = nextStatus === "removed"
    ? await query.or(`requester_user_id.eq.${userId},addressee_user_id.eq.${userId}`)
    : await query.eq("addressee_user_id", userId);
  if (error) throw error;
  return true;
}
