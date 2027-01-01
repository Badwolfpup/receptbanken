package local.receptbanken.app;

import android.Manifest;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Laga-läget's way to the timers (mobile/timers.ts); KitchenTimers has them. */
@CapacitorPlugin(name = "Timers", permissions = @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class TimerPlugin extends Plugin {

    private final Runnable changed = () -> notifyListeners("changed", timers());

    @Override
    public void load() {
        KitchenTimers.restore(getContext());
        KitchenTimers.listener = changed;
    }

    /** A button on the lock screen while the page slept. */
    @Override
    protected void handleOnResume() {
        changed.run();
    }

    @Override
    protected void handleOnDestroy() {
        if (KitchenTimers.listener == changed) KitchenTimers.listener = null;
    }

    private JSObject timers() {
        JSObject result = new JSObject();
        result.put("timers", KitchenTimers.toJson(KitchenTimers.all(getContext())));
        return result;
    }

    private boolean allowed() {
        return NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
    }

    private void answerAllowed(PluginCall call) {
        JSObject result = new JSObject();
        result.put("allowed", allowed());
        call.resolve(result);
    }

    /** Android asks the user the first time; after a "no" only its settings can change it. */
    @PluginMethod
    public void allow(PluginCall call) {
        if (allowed() || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) answerAllowed(call);
        else requestPermissionForAlias("notifications", call, "asked");
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        answerAllowed(call);
    }

    @PluginMethod
    public void list(PluginCall call) {
        call.resolve(timers());
    }

    @PluginMethod
    public void start(PluginCall call) {
        // opt…, not call.getLong: that one answers null when a number arrives as another kind.
        int id = call.getData().optInt("id");
        long length = call.getData().optLong("length");
        long end = call.getData().optLong("end");
        if (id == 0 || length <= 0 || end <= 0) {
            call.reject("id, length eller end saknas");
            return;
        }
        boolean vibrate = call.getData().optBoolean("vibrate", true);
        KitchenTimers.setWords(getContext(), call.getData().optJSONObject("words"));
        KitchenTimers.start(getContext(), new KitchenTimer(id, call.getString("what", ""), length, vibrate, end));
        call.resolve();
    }

    @PluginMethod
    public void act(PluginCall call) {
        KitchenTimers.act(getContext(), call.getData().optInt("id"), call.getString("action", ""));
        call.resolve();
    }
}
