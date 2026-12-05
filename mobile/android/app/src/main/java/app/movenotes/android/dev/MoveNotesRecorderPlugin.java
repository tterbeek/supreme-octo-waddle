package app.movenotes.android.dev;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.annotation.SuppressLint;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Looper;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "MoveNotesRecorder", permissions = {
    @Permission(alias = "location", strings = {Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}),
    @Permission(alias = "notification", strings = {Manifest.permission.POST_NOTIFICATIONS})
})
public final class MoveNotesRecorderPlugin extends Plugin {
    private static final String TIMER_PROCESS = UUID.randomUUID().toString();
    private RecordingStore store() { return RecordingStore.get(getContext()); }

    @PluginMethod public void snapshot(PluginCall call) { execute(call, "snapshot"); }
    @PluginMethod public void start(PluginCall call) {
        if (Boolean.FALSE.equals(call.getBoolean("gps"))) execute(call, "start");
        else authorize(call);
    }

    @PluginMethod public void resume(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                JSONObject session = store().session();
                if (session != null && !session.optBoolean("gps", true)) execute(call, "resume");
                else authorize(call);
            } catch (Exception error) { call.reject("Could not resume the recording."); }
        });
    }
    @PluginMethod public void pause(PluginCall call) { execute(call, "pause"); }
    @PluginMethod public void finish(PluginCall call) { execute(call, "finish"); }
    @PluginMethod public void discard(PluginCall call) { execute(call, "discard"); }

    private String warmingOwner;
    private int warmupGeneration;
    private long warmFix;
    private double warmLatitude;
    private double warmLongitude;
    private LocationManager warmupManager;
    private LocationListener warmupListener;

    @PluginMethod public void warmup(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String owner = call.getString("owner", "");
            try {
                UUID.fromString(owner);
                if (store().session() != null) { call.resolve(); return; }
                if (owner.equals(warmingOwner) && warmupListener != null) { call.resolve(); return; }
                warmingOwner = owner;
                call.getData().put("warmupGeneration", ++warmupGeneration);
                if (granted(Manifest.permission.ACCESS_FINE_LOCATION)) warmupPermission(call);
                else requestPermissionForAlias("location", call, "warmupPermission");
            } catch (Exception error) { call.reject("GPS could not start."); }
        });
    }

    @SuppressLint("MissingPermission")
    @PermissionCallback private void warmupPermission(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (call.getInt("warmupGeneration", -1) != warmupGeneration) {
                call.resolve();
                return;
            }
            if (!granted(Manifest.permission.ACCESS_FINE_LOCATION)) {
                call.reject("Allow precise location to get a GPS fix.");
                return;
            }
            if (!getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.STARTED)) {
                call.resolve();
                return;
            }
            try {
                if (store().session() != null) { call.resolve(); return; }
                beginWarmup();
                call.resolve();
            } catch (Exception error) {
                stopWarmupListener();
                call.reject("GPS could not start.");
            }
        });
    }

    @SuppressLint("MissingPermission")
    private void beginWarmup() {
        if (warmupListener != null) return;
        warmupManager = getContext().getSystemService(LocationManager.class);
        if (!warmupManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            throw new IllegalStateException("Turn on location in Android settings first.");
        }
        warmupListener = new LocationListener() {
            @Override public void onLocationChanged(Location location) {
                if (warmupListener != this) return;
                long age = SystemClock.elapsedRealtime() - location.getElapsedRealtimeNanos() / 1000000;
                if (location.hasAccuracy() && RecordingFilter.usable(location.getLatitude(), location.getLongitude(), location.getAccuracy(), age)) {
                    warmLatitude = location.getLatitude();
                    warmLongitude = location.getLongitude();
                    warmFix = System.currentTimeMillis();
                }
            }

            @Override public void onProviderDisabled(String provider) {}
            @Override public void onProviderEnabled(String provider) {}
            @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
        };
        warmupManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 2000, 0, warmupListener, Looper.getMainLooper());
    }

    @Override protected void handleOnResume() {
        getActivity().runOnUiThread(() -> {
            if (warmingOwner == null || !granted(Manifest.permission.ACCESS_FINE_LOCATION)) return;
            try {
                if (store().session() == null) beginWarmup();
            } catch (Exception error) { stopWarmupListener(); }
        });
    }

    @PluginMethod public void cancelWarmup(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (call.getString("owner", "").equals(warmingOwner)) cancelWarmup();
            call.resolve();
        });
    }

    private void stopWarmupListener() {
        if (warmupListener != null) warmupManager.removeUpdates(warmupListener);
        warmupListener = null;
        warmFix = 0;
        warmLatitude = 0;
        warmLongitude = 0;
    }

    private void cancelWarmup() {
        warmupGeneration++;
        warmingOwner = null;
        stopWarmupListener();
    }

    @Override protected void handleOnPause() {
        getActivity().runOnUiThread(this::stopWarmupListener);
    }

    @Override protected void handleOnDestroy() {
        getActivity().runOnUiThread(this::cancelWarmup);
    }

    private boolean granted(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void authorize(PluginCall call) {
        if (!granted(Manifest.permission.ACCESS_FINE_LOCATION)) requestPermissionForAlias("location", call, "locationResult");
        else locationResult(call);
    }

    @PermissionCallback private void locationResult(PluginCall call) {
        if (!granted(Manifest.permission.ACCESS_FINE_LOCATION)) {
            call.reject("Allow precise location while using MoveNotes to record a route.");
        } else if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) {
            requestPermissionForAlias("notification", call, "notificationResult");
        } else notificationResult(call);
    }

    @PermissionCallback private void notificationResult(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) {
            call.reject("Allow notifications so MoveNotes can show when GPS is recording.");
            return;
        }
        execute(call, call.getMethodName());
    }

    private void execute(PluginCall call, String action) {
        getActivity().runOnUiThread(() -> {
            try { call.resolve(handle(call, action)); }
            catch (IllegalStateException error) { call.reject(error.getMessage()); }
            catch (Exception error) { call.reject("Could not update the recording. Reopen Record movement to recover it."); }
        });
    }

    private JSObject handle(PluginCall call, String action) throws Exception {
        String owner = call.getString("owner", "");
        UUID.fromString(owner);
        JSONObject session = store().session();
        if (session != null && !owner.equals(session.getString("owner"))) {
            if ("snapshot".equals(action)) return new JSObject().put("otherAccount", true);
            throw new IllegalStateException("Switch to the account that started this recording.");
        }
        if (session != null && "recording".equals(session.getString("status"))) {
            if (session.optBoolean("gps", true) && !MovementService.requested) {
                session.put("status", "paused").put("interrupted", true);
                store().save(session);
            } else if (!session.optBoolean("gps", true)) {
                if (timerInterrupted(session)) {
                    session.put("status", "paused").put("interrupted", true);
                    store().save(session);
                } else {
                    long duration = activeDuration(session);
                    if (duration >= 86400000L) {
                        session.put("status", "finished").put("durationMs", duration);
                        store().save(session);
                    } else if (duration - session.getLong("durationMs") >= 15000) {
                        session.put("durationMs", duration);
                        store().save(session);
                    }
                }
            }
        }
        if ("snapshot".equals(action)) {
            JSObject snapshot = result(session, Boolean.TRUE.equals(call.getBoolean("all")));
            if (session == null && owner.equals(warmingOwner) && warmFix > 0) {
                snapshot.put("warmFix", warmFix);
                snapshot.put("warmPosition", new JSONArray().put(warmLatitude).put(warmLongitude));
            }
            return snapshot;
        }
        if ("start".equals(action) || "resume".equals(action)) {
            if (!getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.STARTED)) {
                throw new IllegalStateException("Keep MoveNotes open to start recording.");
            }
            if ("start".equals(action)) {
                if (session != null) throw new IllegalStateException("Finish or discard the current recording first.");
                String type = call.getString("type", "");
                if (!type.matches("[a-z_]{1,32}")) throw new IllegalStateException("Choose an activity type.");
                session = new JSONObject().put("owner", owner).put("id", UUID.randomUUID().toString()).put("type", type)
                    .put("startedAt", System.currentTimeMillis()).put("meters", 0).put("durationMs", 0).put("segment", 0)
                    .put("gps", !Boolean.FALSE.equals(call.getBoolean("gps")));
            } else if (session == null || !session.getString("id").equals(call.getString("id")) || !"paused".equals(session.getString("status"))) {
                throw new IllegalStateException("There is no paused recording.");
            }
            boolean gps = session.optBoolean("gps", true);
            if (gps) {
                var manager = getContext().getSystemService(LocationManager.class);
                if (!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    throw new IllegalStateException("Turn on location in Android settings first.");
                }
            }
            session.put("segment", session.getInt("segment") + 1);
            session.put("interrupted", false);
            session.put("lastFix", 0);
            session.put("baseDuration", session.getLong("durationMs"));
            session.put("status", "recording");
            if (!gps) {
                cancelWarmup();
                session.put("timerBoot", bootCount()).put("timerStart", SystemClock.elapsedRealtime())
                    .put("timerProcess", TIMER_PROCESS);
                store().save(session);
                return result(session, false);
            }
            store().save(session);
            MovementService.segmentStart = SystemClock.elapsedRealtime();
            MovementService.lastFixAt = owner.equals(warmingOwner) && System.currentTimeMillis() - warmFix < 15000 ? warmFix : 0;
            cancelWarmup();
            MovementService.lastSampleAt = 0;
            MovementService.requested = true;
            try {
                ContextCompat.startForegroundService(getContext(), new Intent(getContext(), MovementService.class)
                    .putExtra("id", session.getString("id")));
            } catch (Exception error) {
                MovementService.requested = false;
                session.put("status", "paused").put("interrupted", true);
                store().save(session);
                throw new IllegalStateException("Android could not start GPS. Open MoveNotes and try Resume.");
            }
        } else if (session != null && session.getString("id").equals(call.getString("id"))) {
            String status = session.getString("status");
            if ("discard".equals(action)) {
                if (session.optBoolean("gps", true)) stop();
                store().clear();
                session = null;
            } else if (("pause".equals(action) && "recording".equals(status)) ||
                       ("finish".equals(action) && !"finished".equals(status))) {
                if ("recording".equals(status)) session.put("durationMs",
                    activeDuration(session));
                session.put("status", "pause".equals(action) ? "paused" : "finished");
                store().save(session);
                if (session.optBoolean("gps", true)) stop();
            }
        }
        return result(session, false);
    }

    private int bootCount() {
        return Settings.Global.getInt(getContext().getContentResolver(), Settings.Global.BOOT_COUNT, -1);
    }

    private boolean timerInterrupted(JSONObject session) {
        int boot = bootCount();
        return session.optInt("timerBoot", -1) != boot ||
            (boot == -1 && !TIMER_PROCESS.equals(session.optString("timerProcess"))) ||
            session.optLong("timerStart", Long.MAX_VALUE) > SystemClock.elapsedRealtime();
    }

    private long activeDuration(JSONObject session) throws Exception {
        long segmentStart = session.optBoolean("gps", true) ? MovementService.segmentStart : session.getLong("timerStart");
        return Math.min(86400000L, session.getLong("baseDuration") + Math.max(0, SystemClock.elapsedRealtime() - segmentStart));
    }

    private void stop() {
        MovementService.requested = false;
        getContext().stopService(new Intent(getContext(), MovementService.class));
    }

    private JSObject result(JSONObject session, boolean all) throws Exception {
        JSObject result = new JSObject();
        if (session != null) {
            session.remove("owner");
            session.remove("timerProcess");
            result.put("session", session);
            if ("recording".equals(session.optString("status"))) {
                if (session.optBoolean("gps", true)) {
                    session.put("lastFix", MovementService.lastFixAt);
                    long sample = MovementService.lastSampleAt;
                    session.put("receivingGps", sample > 0 && SystemClock.elapsedRealtime() - sample < 25000);
                }
                session.put("durationMs", activeDuration(session));
            }
            if (session.optBoolean("gps", true)) result.put("points", store().points(all && "finished".equals(session.optString("status"))));
        }
        return result;
    }
}
