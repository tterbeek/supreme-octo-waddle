import { readFileSync } from "node:fs";
import type { CapacitorConfig } from "@capacitor/cli";
const local = JSON.parse(
  readFileSync("verification/build-environment.json", "utf8"),
).backend.startsWith("local");
const config: CapacitorConfig = {
  appId: "app.movenotes.android",
  appName: "MoveNotes",
  webDir: "web-dist",
  server: { androidScheme: "https", cleartext: local },
  android: {
    backgroundColor: "#f3ede4",
    allowMixedContent: local,
    webContentsDebuggingEnabled: process.env.MOVENOTES_WEBVIEW_DEBUG === "1",
  },
  plugins: {
    CapacitorHttp: { enabled: false },
    SystemBars: { style: "DARK", hidden: false, insetsHandling: "disable" },
    CapacitorUpdater: { autoUpdate: false, statsUrl: "", channelUrl: "", updateUrl: "",
      appReadyTimeout: 60000, autoDeleteFailed: true, autoDeletePrevious: true,
      shakeMenu: false, allowShakeChannelSelector: false, httpsOnly: true },
  },
};
export default config;
