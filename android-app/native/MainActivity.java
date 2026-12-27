package app.mrboom.assistant;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(BoomPlugin.class);
        super.onCreate(state);
    }
    // The wake word pauses while the app is on screen, so the app can use the mic.
    @Override public void onResume() { super.onResume(); WakeService.pause(true); }
    @Override public void onStop() { super.onStop(); WakeService.pause(false); }
}
