package local.receptbanken.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppInstallerPlugin.class);
        registerPlugin(ScreenPlugin.class);
        registerPlugin(SecretPlugin.class);
        registerPlugin(TimerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
