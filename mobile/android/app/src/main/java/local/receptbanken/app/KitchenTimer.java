package local.receptbanken.app;

/**
 * One timer of laga-läget and what can happen to it. Nothing of Android in here; the
 * notifications and the alarm clock are KitchenTimers'. The app's own copy of the same
 * rules is `actOnTimer` in mobile/cooking.ts.
 */
final class KitchenTimer {

    static final String RUNNING = "running";
    static final String PAUSED = "paused";
    static final String RINGING = "ringing";
    /** It has rung for its five minutes and nobody came: silent, but still there to see. */
    static final String DONE = "done";

    final int id;
    /** The dish and the step, under the time in the notification. */
    final String what;
    final long length;
    final boolean vibrate;
    String state = RUNNING;
    /** When it rings; only meaningful while running. */
    long end;
    /** What was left when it was paused. */
    long left;

    KitchenTimer(int id, String what, long length, boolean vibrate, long end) {
        this.id = id;
        this.what = what;
        this.length = length;
        this.vibrate = vibrate;
        this.end = end;
    }

    /** False when it has already run out: then it is about to ring, and that must not be lost. */
    boolean pause(long now) {
        if (!state.equals(RUNNING) || end <= now) return false;
        left = end - now;
        state = PAUSED;
        return true;
    }

    boolean resume(long now) {
        if (!state.equals(PAUSED)) return false;
        end = now + left;
        state = RUNNING;
        return true;
    }

    boolean restart(long now) {
        end = now + length;
        state = RUNNING;
        return true;
    }

    /** An alarm that was set before a pause or a restart may still arrive; it is not this one's. */
    boolean ring(long now) {
        if (!state.equals(RUNNING) || end > now + 1000) return false;
        state = RINGING;
        return true;
    }

    boolean quiet() {
        if (!state.equals(RINGING)) return false;
        state = DONE;
        return true;
    }

    /** "4:32", "1:02:03"; a second begun counts, so a new five-minute timer says 5:00. */
    static String clock(long millis) {
        long s = Math.max(0, (millis + 999) / 1000);
        String end = String.format(java.util.Locale.ROOT, "%02d", s % 60);
        return s >= 3600
            ? String.format(java.util.Locale.ROOT, "%d:%02d:", s / 3600, (s / 60) % 60) + end
            : s / 60 + ":" + end;
    }
}
