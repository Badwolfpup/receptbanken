package local.receptbanken.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** Laga-läget's timers (mobile/timers.ts) post on this channel. */
    static final String TIMER_CHANNEL = "laga-larm";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppInstallerPlugin.class);
        registerPlugin(ScreenPlugin.class);
        super.onCreate(savedInstanceState);
        createTimerChannel();
    }

    /**
     * A finished timer rings with the phone's alarm sound, as an alarm: it follows the alarm
     * volume rather than the notification volume, so it is heard in a noisy kitchen. The
     * notification plugin cannot set audio attributes, so the channel is made here.
     */
    private void createTimerChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(TIMER_CHANNEL) != null) return;
        NotificationChannel channel =
            new NotificationChannel(TIMER_CHANNEL, "Timer i laga-läget", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Ringer med larmljud när en timer i ett recept är klar");
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        channel.setSound(
            sound,
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        );
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 600, 300, 600, 300, 600 });
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }
}
