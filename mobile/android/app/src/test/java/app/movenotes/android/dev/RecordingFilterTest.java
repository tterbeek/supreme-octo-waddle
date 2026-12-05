package app.movenotes.android.dev;

import org.junit.Test;
import static org.junit.Assert.*;

public class RecordingFilterTest {
    @Test public void rejectsStaleAndInaccurateFixes() {
        assertTrue(RecordingFilter.usable(50, 4, 6, 1000));
        assertTrue(RecordingFilter.usable(50, 4, 32, 1000));
        assertFalse(RecordingFilter.usable(50, 4, 80, 1000));
        assertFalse(RecordingFilter.usable(50, 4, 6, 16000));
        assertFalse(RecordingFilter.usable(Double.NaN, 4, 6, 1000));
    }

    @Test public void rejectsJitterAndImpossibleJumps() {
        assertFalse(RecordingFilter.movement(3, 5, 5, 3));
        assertFalse(RecordingFilter.movement(300, 5, 5, 3));
        assertTrue(RecordingFilter.movement(12, 6, 6, 6));
        assertTrue(RecordingFilter.movement(18, 30, 32, 12));
        assertFalse(RecordingFilter.movement(7, 30, 32, 12));
    }
}
