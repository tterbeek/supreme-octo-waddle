import { getCurrentUser } from "../../services/auth.service";

type NativeWindow = Window & { Capacitor?: { getPlatform(): string; isPluginAvailable(name: string): boolean } };
export const platform = () => (window as NativeWindow).Capacitor?.getPlatform() ?? "web";
export const canStartRecording = () => platform() === "android" && !!(window as NativeWindow).Capacitor?.isPluginAvailable("MoveNotesRecorder");
export type StartMode = "log" | "record";
export const completionKey = (userId: string) => `movenotes:welcome:${userId}`;
export async function restartWelcome() {
  const user = await getCurrentUser();
  if (!user) return;
  localStorage.setItem(completionKey(user.id), "restart");
  window.location.href = "/";
}

export const DISCOVERY_ACTIVITY_MINIMUM = 3;
export const ESTABLISHED_ACTIVITY_COUNT = 12;
