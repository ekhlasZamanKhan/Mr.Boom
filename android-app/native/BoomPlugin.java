package app.mrboom.assistant;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.util.ArrayList;

@CapacitorPlugin(name = "Boom", permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) })
public class BoomPlugin extends Plugin {
    private SpeechRecognizer recognizer;
    private PluginCall pending;

    private boolean needsMic(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) return false;
        requestPermissionForAlias("mic", call, "micResult");
        return true;
    }
    @PermissionCallback private void micResult(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) call.reject("Microphone permission denied");
        else if (call.getMethodName().equals("listen")) listen(call);
        else wake(call);
    }
    private void finish(String text) {
        if (pending == null) return;
        pending.resolve(new JSObject().put("text", text));
        pending = null;
    }
    @PluginMethod public void listen(PluginCall call) {
        if (needsMic(call)) return;
        getActivity().runOnUiThread(() -> {
            finish("");
            if (recognizer != null) recognizer.destroy();
            pending = call;
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                public void onResults(Bundle b) {
                    ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    finish(r == null || r.isEmpty() ? "" : r.get(0));
                }
                public void onError(int error) { finish(""); }
                public void onReadyForSpeech(Bundle b) {}
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float v) {}
                public void onBufferReceived(byte[] b) {}
                public void onEndOfSpeech() {}
                public void onPartialResults(Bundle b) {}
                public void onEvent(int t, Bundle b) {}
            });
            recognizer.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("lang", "en-US")));
        });
    }
    @PluginMethod public void stopListen(PluginCall call) {
        getActivity().runOnUiThread(() -> { if (recognizer != null) recognizer.cancel(); finish(""); call.resolve(); });
    }
    @PluginMethod public void wake(PluginCall call) {
        Intent service = new Intent(getContext(), WakeService.class);
        if (!call.getBoolean("on", false)) getContext().stopService(service);
        else {
            if (needsMic(call)) return;
            ContextCompat.startForegroundService(getContext(), service);
            // Needed so the wake word can open the app from the background.
            if (!Settings.canDrawOverlays(getContext()))
                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getContext().getPackageName())));
        }
        call.resolve();
    }
    @PluginMethod public void status(PluginCall call) {
        boolean woke = WakeService.woke;
        WakeService.woke = false;
        call.resolve(new JSObject().put("running", WakeService.instance != null).put("woke", woke));
    }
}
