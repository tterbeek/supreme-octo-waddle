package app.movenotes.android.dev;

import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/** Owns the GPS listener and clock independently of the Activity and WebView. */
public final class MovementService extends Service implements LocationListener {
    static boolean requested;
    static long segmentStart;
    static long lastFixAt;
    static long lastSampleAt;
    private static final long MAX_ACTIVE_MS = 24 * 60 * 60 * 1000L;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private LocationManager locations;
    private Location anchor;
    private long runStart;
    private long lastAcceptedMs;
    private long lastUsableMs;
    private long baseDuration;
    private String sessionId;
    private int segment;

    private final Runnable checkpoint = new Runnable() {
        @Override public void run() {
            if (!requested) return;
            try {
                JSONObject session = store().session();
                if (session == null || !sessionId.equals(session.optString("id"))
                    || !"recording".equals(session.optString("status"))) return;
                long duration = baseDuration + SystemClock.elapsedRealtime() - runStart;
                session.put("durationMs", Math.min(duration, MAX_ACTIVE_MS));
                if (duration >= MAX_ACTIVE_MS) session.put("status", "finished");
                store().save(session);
                if (duration >= MAX_ACTIVE_MS) end();
                else handler.postDelayed(this, 5000);
            } catch (Exception error) { end(); }
        }
    };

    private RecordingStore store() { return RecordingStore.get(this); }

    @SuppressLint("MissingPermission")
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            JSONObject session = store().session();
            if (!requested || session == null || !"recording".equals(session.optString("status"))
                || intent == null || !session.optString("id").equals(intent.getStringExtra("id"))) {
                end();
                return START_NOT_STICKY;
            }
            sessionId = session.getString("id");
            segment = session.getInt("segment");
            baseDuration = session.getLong("baseDuration");
            runStart = segmentStart;
            anchor = null;
            lastAcceptedMs = 0;
            lastUsableMs = 0;
            var manager = getSystemService(NotificationManager.class);
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                manager.createNotificationChannel(new NotificationChannel("movement", "Movement recording", NotificationManager.IMPORTANCE_LOW));
            }
            var open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            var notification = new NotificationCompat.Builder(this, "movement")
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setContentTitle("Recording movement")
                .setContentText("Open MoveNotes to pause or finish.")
                .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPriority(NotificationCompat.PRIORITY_LOW).build();
            ServiceCompat.startForeground(this, 73, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            locations = getSystemService(LocationManager.class);
            locations.removeUpdates(this);
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 2000, 0, this, Looper.getMainLooper());
            handler.removeCallbacks(checkpoint);
            handler.post(checkpoint);
        } catch (Exception error) { end(); }
        return START_NOT_STICKY;
    }

    @Override public void onLocationChanged(Location location) {
        long sampleMs = location.getElapsedRealtimeNanos() / 1000000;
        long ageMs = SystemClock.elapsedRealtime() - sampleMs;
        if (!requested || segmentStart != runStart || sampleMs < runStart || sampleMs <= lastAcceptedMs) return;
        if (ageMs >= 0 && ageMs <= 15000) lastSampleAt = SystemClock.elapsedRealtime();
        if (!location.hasAccuracy() ||
            !RecordingFilter.usable(location.getLatitude(), location.getLongitude(), location.getAccuracy(), ageMs)) return;
        try {
            JSONObject session = store().session();
            if (session == null || !sessionId.equals(session.optString("id"))
                || !"recording".equals(session.optString("status"))) return;
            float distance = anchor == null ? 0 : anchor.distanceTo(location);
            double seconds = (sampleMs - lastAcceptedMs) / 1000d;
            // A long loss of signal creates a break, rather than a straight-line distance.
            boolean gap = anchor != null && sampleMs - lastUsableMs > 90000;
            lastUsableMs = sampleMs;
            lastFixAt = System.currentTimeMillis();
            if (anchor != null && !gap && !RecordingFilter.movement(distance, anchor.getAccuracy(), location.getAccuracy(), seconds)) return;
            if (anchor != null && !gap) session.put("hasRoute", true);
            if (gap) {
                segment++;
                session.put("segment", segment);
            }
            session.put("meters", session.getDouble("meters") + (gap ? 0 : distance));
            session.put("lastFix", lastFixAt);
            session.put("durationMs", Math.min(MAX_ACTIVE_MS, baseDuration + SystemClock.elapsedRealtime() - runStart));
            int count = session.optInt("count") + 1;
            session.put("count", count);
            if (count >= 30000) session.put("status", "finished");
            store().save(session, new JSONArray().put(location.getLatitude()).put(location.getLongitude())
                .put(location.getTime()).put(segment));
            anchor = location;
            lastAcceptedMs = sampleMs;
            if (count >= 30000) end();
        } catch (Exception error) { end(); }
    }

    @Override public void onProviderDisabled(String provider) {}
    @Override public void onProviderEnabled(String provider) {}
    @Override public void onStatusChanged(String provider, int status, Bundle extras) {}

    private void end() {
        requested = false;
        handler.removeCallbacks(checkpoint);
        if (locations != null) locations.removeUpdates(this);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(checkpoint);
        if (locations != null) locations.removeUpdates(this);
        // Explicit commands already persisted their state and cleared requested.
        if (segmentStart == runStart) requested = false;
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
}
