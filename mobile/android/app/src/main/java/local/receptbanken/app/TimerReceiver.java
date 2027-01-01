package local.receptbanken.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The buttons on a timer's notification, and the alarm clock when its time is up. */
public class TimerReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        int id = intent.getIntExtra("id", 0);
        if (id != 0 && intent.getAction() != null) KitchenTimers.act(context, id, intent.getAction());
    }
}
