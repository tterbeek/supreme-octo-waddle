package app.movenotes.android.dev;

final class RecordingFilter {
    static boolean usable(double lat, double lng, float accuracy, long ageMs) {
        return Double.isFinite(lat) && Double.isFinite(lng) && Math.abs(lat) <= 90
            && Math.abs(lng) <= 180 && accuracy > 0 && accuracy <= 40 && ageMs >= 0 && ageMs <= 15000;
    }

    static boolean movement(float meters, float firstAccuracy, float nextAccuracy, double seconds) {
        return seconds >= 2 && meters >= Math.max(4, (firstAccuracy + nextAccuracy) / 4)
            && meters <= seconds * 25;
    }

    private RecordingFilter() {}
}
