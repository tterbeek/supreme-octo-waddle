package app.movenotes.android.dev;

import android.content.ContentValues;
import android.content.Context;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Private, single-session recording journal. Point and distance commits are atomic. */
final class RecordingStore extends SQLiteOpenHelper {
    private static RecordingStore instance;

    static synchronized RecordingStore get(Context context) {
        if (instance == null) instance = new RecordingStore(context.getApplicationContext());
        return instance;
    }

    private RecordingStore(Context context) {
        super(context, "movement-recording.db", null, 1);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE session (id INTEGER PRIMARY KEY, data TEXT NOT NULL)");
        db.execSQL("CREATE TABLE points (id INTEGER PRIMARY KEY, data TEXT NOT NULL)");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        throw new IllegalStateException("Unsupported recording database upgrade");
    }

    JSONObject session() throws JSONException {
        try (var cursor = getReadableDatabase().rawQuery("SELECT data FROM session", null)) {
            return cursor.moveToFirst() ? new JSONObject(cursor.getString(0)) : null;
        }
    }

    void save(JSONObject session) { save(session, null); }

    void save(JSONObject session, JSONArray point) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            ContentValues row = new ContentValues();
            row.put("id", 1);
            row.put("data", session.toString());
            db.replaceOrThrow("session", null, row);
            if (point != null) {
                ContentValues sample = new ContentValues();
                sample.put("data", point.toString());
                db.insertOrThrow("points", null, sample);
            }
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }

    JSONArray points(boolean all) throws JSONException {
        JSONArray points = new JSONArray();
        String filter = all ? "" : " WHERE id = 1 OR id % 4 = 0 OR id = (SELECT max(id) FROM points)";
        try (var cursor = getReadableDatabase().rawQuery("SELECT data FROM points" + filter + " ORDER BY id", null)) {
            while (cursor.moveToNext()) points.put(new JSONArray(cursor.getString(0)));
        }
        return points;
    }

    void clear() {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.delete("points", null, null);
            db.delete("session", null, null);
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }
}
