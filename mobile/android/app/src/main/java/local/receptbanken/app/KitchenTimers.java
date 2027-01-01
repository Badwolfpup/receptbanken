package local.receptbanken.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Laga-läget's timers, kept here rather than in the web page so that their buttons work on the
 * lock screen and with the app closed (2026-12-28, the user: like the clock app's). A timer that
 * runs is a silent notification counting down by itself, with Pausa and Avbryt; one that is done
 * rings on the alarm volume until it is turned off, with Stäng av and Starta om. Swiping the
 * ringing one away turns it off. TimerPlugin is the page's way in, TimerReceiver the buttons'.
 */
final class KitchenTimers {

    static final String PAUSE = "pause";
    static final String RESUME = "resume";
    static final String RESTART = "restart";
    static final String STOP = "stop";
    static final String RING = "ring";
    static final String QUIET = "quiet";

    private static final String RUNNING_CHANNEL = "laga-nedrakning";
    /** A channel's sound and vibration cannot be changed once made, hence one with and one without. */
    private static final String RING_CHANNEL = "laga-ringer";
    private static final String RING_VIBRATE_CHANNEL = "laga-ringer-vibrerar";
    private static final long[] PATTERN = { 0, 600, 400 };
    private static final long RINGS_FOR = 5 * 60_000;
    private static final int GREEN = 0xFF2E5B47;

    /** Told after every change: the page, while there is one. */
    static Runnable listener;

    private KitchenTimers() {}

    // ----- What there is -----

    static synchronized List<KitchenTimer> all(Context context) {
        List<KitchenTimer> timers = new ArrayList<>();
        try {
            JSONArray saved = new JSONArray(context.getSharedPreferences("laga-timers", Context.MODE_PRIVATE).getString("timers", "[]"));
            for (int i = 0; i < saved.length(); i++) {
                JSONObject t = saved.getJSONObject(i);
                KitchenTimer timer = new KitchenTimer(t.getInt("id"), t.getString("what"), t.getLong("length"), t.getBoolean("vibrate"), t.getLong("end"));
                timer.state = t.getString("state");
                timer.left = t.getLong("left");
                timers.add(timer);
            }
        } catch (JSONException e) {
            return new ArrayList<>();
        }
        return timers;
    }

    static JSONArray toJson(List<KitchenTimer> timers) {
        JSONArray list = new JSONArray();
        try {
            for (KitchenTimer t : timers) {
                list.put(
                    new JSONObject()
                        .put("id", t.id)
                        .put("what", t.what)
                        .put("length", t.length)
                        .put("vibrate", t.vibrate)
                        .put("state", t.state)
                        .put("end", t.end)
                        .put("left", t.left)
                );
            }
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        return list;
    }

    private static void save(Context context, List<KitchenTimer> timers) {
        // commit, not apply: the process may be gone the moment a button's receiver returns.
        context.getSharedPreferences("laga-timers", Context.MODE_PRIVATE).edit().putString("timers", toJson(timers).toString()).commit();
        if (listener != null) listener.run();
    }

    // ----- What happens -----

    static synchronized void start(Context context, KitchenTimer timer) {
        createChannels(context);
        List<KitchenTimer> timers = all(context);
        timers.removeIf((t) -> t.id == timer.id);
        timers.add(timer);
        save(context, timers);
        show(context, timer);
    }

    static synchronized void act(Context context, int id, String action) {
        List<KitchenTimer> timers = all(context);
        KitchenTimer timer = null;
        for (KitchenTimer t : timers) if (t.id == id) timer = t;
        if (timer == null || action.equals(STOP)) {
            if (timer != null) {
                timers.remove(timer);
                save(context, timers);
            }
            clear(context, id);
            return;
        }
        long now = System.currentTimeMillis();
        boolean changed =
            switch (action) {
                case PAUSE -> timer.pause(now);
                case RESUME -> timer.resume(now);
                case RESTART -> timer.restart(now);
                case RING -> timer.ring(now);
                case QUIET -> timer.quiet();
                default -> false;
            };
        if (!changed) return;
        save(context, timers);
        show(context, timer);
    }

    /** The app opened: an update or a restart of the phone has taken the alarms and the notifications. */
    static synchronized void restore(Context context) {
        List<KitchenTimer> timers = all(context);
        if (timers.isEmpty()) return;
        createChannels(context);
        long now = System.currentTimeMillis();
        boolean changed = false;
        for (KitchenTimer t : timers) {
            boolean over = t.state.equals(KitchenTimer.RUNNING) && t.end <= now;
            // One that ran out just now rings, by itself or here; one from long ago is only shown.
            if (over && now - t.end < RINGS_FOR) t.ring(now);
            else if (over || (t.state.equals(KitchenTimer.RINGING) && now - t.end > 2 * RINGS_FOR)) t.state = KitchenTimer.DONE;
            else if (t.state.equals(KitchenTimer.RINGING) || t.state.equals(KitchenTimer.DONE)) continue;
            changed = true;
            show(context, t);
        }
        if (changed) save(context, timers);
    }

    // ----- The alarm clock -----

    private static AlarmManager alarms(Context context) {
        return (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    }

    private static void wake(Context context, int id, String action, long at) {
        AlarmManager alarms = alarms(context);
        PendingIntent intent = intent(context, id, action);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarms.canScheduleExactAlarms()) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent);
        } else {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent);
        }
    }

    private static PendingIntent intent(Context context, int id, String action) {
        Intent intent = new Intent(context, TimerReceiver.class).setAction(action).putExtra("id", id).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    // ----- What is seen and heard -----

    /** The Swedish text in the language the app speaks: the page sends the words with every timer (mobile/timers.ts). */
    private static String say(Context context, String text) {
        try {
            return new JSONObject(context.getSharedPreferences("laga-timers", Context.MODE_PRIVATE).getString("words", "{}")).optString(text, text);
        } catch (JSONException e) {
            return text;
        }
    }

    static void setWords(Context context, JSONObject words) {
        if (words == null) return;
        context.getSharedPreferences("laga-timers", Context.MODE_PRIVATE).edit().putString("words", words.toString()).commit();
    }

    private static NotificationManager manager(Context context) {
        return (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private static void clear(Context context, int id) {
        alarms(context).cancel(intent(context, id, RING));
        alarms(context).cancel(intent(context, id, QUIET));
        manager(context).cancel(RUNNING_CHANNEL, id);
        manager(context).cancel(RING_CHANNEL, id);
    }

    private static void show(Context context, KitchenTimer t) {
        switch (t.state) {
            case KitchenTimer.RINGING -> {
                clear(context, t.id);
                wake(context, t.id, QUIET, System.currentTimeMillis() + RINGS_FOR);
                post(context, RING_CHANNEL, t.id, ringing(context, t));
            }
            case KitchenTimer.DONE -> {
                clear(context, t.id);
                post(context, RING_CHANNEL, t.id, finished(context, t, RUNNING_CHANNEL).build());
            }
            default -> {
                // Not cleared first: pausing should change the one that is there, not make it blink.
                alarms(context).cancel(intent(context, t.id, QUIET));
                manager(context).cancel(RING_CHANNEL, t.id);
                if (t.state.equals(KitchenTimer.RUNNING)) wake(context, t.id, RING, t.end);
                else alarms(context).cancel(intent(context, t.id, RING));
                post(context, RUNNING_CHANNEL, t.id, counting(context, t));
            }
        }
    }

    private static void post(Context context, String tag, int id, Notification notification) {
        try {
            manager(context).notify(tag, id, notification);
        } catch (SecurityException e) {
            // Notifications were turned off meanwhile; the app still shows the timer.
        }
    }

    private static NotificationCompat.Builder base(Context context, KitchenTimer t, String channel) {
        Intent open = new Intent(context, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return new NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_timer)
            .setColor(GREEN)
            .setContentText(t.what)
            .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .setShowWhen(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);
    }

    /** "Timer, 4:32" in one size: Android's own layout only has a small clock in the corner. */
    private static Notification counting(Context context, KitchenTimer t) {
        boolean paused = t.state.equals(KitchenTimer.PAUSED);
        String title = paused ? "Timer, " + KitchenTimer.clock(t.left) + ", " + say(context, "pausad") : "Timer,";
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.timer_notification);
        view.setTextViewText(R.id.timer_title, title);
        view.setTextViewText(R.id.timer_what, t.what);
        view.setViewVisibility(R.id.timer_clock, paused ? View.GONE : View.VISIBLE);
        if (!paused) {
            view.setChronometerCountDown(R.id.timer_clock, true);
            view.setChronometer(R.id.timer_clock, SystemClock.elapsedRealtime() + t.end - System.currentTimeMillis(), null, true);
        }
        return base(context, t, RUNNING_CHANNEL)
            .setContentTitle(paused ? title : "Timer")
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(view)
            .setCustomBigContentView(view)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .addAction(0, paused ? say(context, "Fortsätt") : say(context, "Pausa"), intent(context, t.id, paused ? RESUME : PAUSE))
            .addAction(0, say(context, "Avbryt"), intent(context, t.id, STOP))
            .build();
    }

    private static NotificationCompat.Builder finished(Context context, KitchenTimer t, String channel) {
        return base(context, t, channel)
            .setContentTitle(say(context, "Timern är klar"))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setDeleteIntent(intent(context, t.id, STOP))
            .addAction(0, say(context, "Stäng av"), intent(context, t.id, STOP))
            .addAction(0, say(context, "Starta om"), intent(context, t.id, RESTART));
    }

    private static Notification ringing(Context context, KitchenTimer t) {
        // Priority, sound and vibration here are for Android 7; later ones take the channel's.
        Notification notification = finished(context, t, t.vibrate ? RING_VIBRATE_CHANNEL : RING_CHANNEL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setSound(alarmSound(), AudioManager.STREAM_ALARM)
            .setVibrate(t.vibrate ? PATTERN : new long[] { 0 })
            .build();
        // Over and over until it is turned off, or the list is pulled down to do so.
        notification.flags |= Notification.FLAG_INSISTENT;
        return notification;
    }

    private static Uri alarmSound() {
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        return sound != null ? sound : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    private static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = manager(context);
        // The first versions' channels, which rang once and always vibrated.
        manager.deleteNotificationChannel("laga-timer");
        manager.deleteNotificationChannel("laga-larm");

        // Not a "silent" (low) channel: phones may leave those off the lock screen. It just has no sound.
        NotificationChannel running =
            new NotificationChannel(RUNNING_CHANNEL, say(context, "Timer som räknar ner"), NotificationManager.IMPORTANCE_DEFAULT);
        running.setDescription(say(context, "Visar en pågående timer bland aviseringarna och på låsskärmen"));
        running.setSound(null, null);
        running.enableVibration(false);
        running.setShowBadge(false);
        running.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(running);

        for (boolean vibrate : new boolean[] { true, false }) {
            NotificationChannel ring = new NotificationChannel(
                vibrate ? RING_VIBRATE_CHANNEL : RING_CHANNEL,
                vibrate ? say(context, "Timer som ringer och vibrerar") : say(context, "Timer som ringer"),
                NotificationManager.IMPORTANCE_HIGH
            );
            ring.setDescription(say(context, "Larmljud när en timer i ett recept är klar"));
            // As an alarm: it follows the alarm volume, so it is heard in a noisy kitchen.
            ring.setSound(
                alarmSound(),
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            if (vibrate) ring.setVibrationPattern(PATTERN);
            ring.enableVibration(vibrate);
            ring.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(ring);
        }
    }
}
