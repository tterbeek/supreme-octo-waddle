package app.movenotes.android.dev;
import org.junit.Test;
import java.io.File;
import java.nio.file.Files;
import static org.junit.Assert.*;
public class MediaPolicyTest {
 @Test public void validAndMissingLocations(){assertTrue(MoveNotesMediaPlugin.validGps(50.85,4.35));assertTrue(MoveNotesMediaPlugin.validGps(0,4));assertFalse(MoveNotesMediaPlugin.validGps(0,0));assertFalse(MoveNotesMediaPlugin.validGps(91,4));assertFalse(MoveNotesMediaPlugin.validGps(50,Double.NaN));}
 @Test public void supportedPhotosOnly(){assertEquals("jpg",MoveNotesMediaPlugin.extension("image/jpeg"));assertEquals("heic",MoveNotesMediaPlugin.extension("image/heic"));assertNull(MoveNotesMediaPlugin.extension("image/svg+xml"));assertNull(MoveNotesMediaPlugin.extension(null));}
 @Test public void livePhotoFormatsUseStillImageConversion() throws Exception {
     assertEquals("heic", MoveNotesMediaPlugin.extension("image/heic-sequence"));
     assertEquals("heif", MoveNotesMediaPlugin.extension("image/heif-sequence"));
     File sample = File.createTempFile("movenotes-media-test", ".jpg");
     try {
         byte[] jpeg = {(byte) 0xff, (byte) 0xd8, (byte) 0xff, (byte) 0xd9};
         Files.write(sample.toPath(), jpeg);
         assertFalse(MoveNotesMediaPlugin.needsStillImage(sample, "jpg"));
         assertTrue(MoveNotesMediaPlugin.needsStillImage(sample, "heic"));
         assertTrue(MoveNotesMediaPlugin.needsStillImage(sample, null));
         byte[] withTrailer = java.util.Arrays.copyOf(jpeg, jpeg.length + 8);
         withTrailer[7] = 8; withTrailer[8] = 'f'; withTrailer[9] = 't';
         withTrailer[10] = 'y'; withTrailer[11] = 'p';
         Files.write(sample.toPath(), withTrailer);
         assertTrue(MoveNotesMediaPlugin.needsStillImage(sample, "jpg"));
     } finally {
         Files.delete(sample.toPath());
     }
 }
}
