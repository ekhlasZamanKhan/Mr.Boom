package app.mrboom.assistant;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.*;

// Listens for "Hey Mr. Boom" on the device. No audio leaves the phone here.
public class WakeService extends Service implements RecognitionListener {
    static WakeService instance;
    static boolean woke, paused = true;
    private SpeechService speech;
    private Model model;

    static void pause(boolean value) {
        paused = value;
        if (instance != null) instance.apply();
    }
    private Notification note(String text) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, "wake").setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Mr. Boom").setContentText(text).setContentIntent(open).build();
    }
    @Override public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel("wake", "Wake word", NotificationManager.IMPORTANCE_LOW));
        ServiceCompat.startForeground(this, 7, note("Say “Hey Mr. Boom”"), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        instance = this;
        StorageService.unpack(this, "model-en-us", "model", m -> { model = m; apply(); }, e -> stopSelf());
    }
    private void apply() {
        if (speech != null) { speech.stop(); speech.shutdown(); speech = null; }
        if (paused || model == null || instance == null) return;
        try {
            speech = new SpeechService(new Recognizer(model, 16000f, "[\"hey mister boom\", \"[unk]\"]"), 16000f);
            speech.startListening(this);
        } catch (Exception e) { stopSelf(); }
    }
    @Override public void onResult(String result) {
        if (!result.contains("hey mister boom")) return;
        woke = true;
        if (Settings.canDrawOverlays(this))
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        else getSystemService(NotificationManager.class).notify(7, note("I heard you. Tap to talk."));
    }
    @Override public void onPartialResult(String r) {}
    @Override public void onFinalResult(String r) {}
    @Override public void onError(Exception e) { stopSelf(); }
    @Override public void onTimeout() {}
    @Override public void onDestroy() {
        instance = null;
        apply();
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
