package local.receptbanken.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Keeps the AI service's key and what it has cost (mobile/bank/ai.ts), encrypted with a key that is made in Android's
 * Keystore and cannot be taken out of it: a copy of the app's files on another phone is unreadable. Also asks for the
 * phone's own unlock (fingerprint, face or PIN) before the limit for what may be spent is raised.
 */
@CapacitorPlugin(name = "Secret")
public class SecretPlugin extends Plugin {

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "receptbanken-ai";
    private static final String CIPHER = "AES/GCM/NoPadding";

    private SharedPreferences kept() {
        return getContext().getSharedPreferences("hemligt", Context.MODE_PRIVATE);
    }

    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance(KEYSTORE);
        store.load(null);
        SecretKey there = (SecretKey) store.getKey(ALIAS, null);
        if (there != null) return there;
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        maker.init(
            new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return maker.generateKey();
    }

    @PluginMethod
    public void read(PluginCall call) {
        JSObject answer = new JSObject();
        String saved = kept().getString(call.getString("name", ""), null);
        if (saved != null) {
            try {
                String[] parts = saved.split(":");
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
                answer.put("text", new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
            } catch (Exception e) {
                // Put back on another phone, whose Keystore has another key: as if there were none.
            }
        }
        call.resolve(answer);
    }

    @PluginMethod
    public void write(PluginCall call) {
        try {
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] sealed = cipher.doFinal(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            String both = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(sealed, Base64.NO_WRAP);
            if (!kept().edit().putString(call.getString("name", ""), both).commit()) throw new Exception("commit");
            call.resolve();
        } catch (Exception e) {
            call.reject("Telefonen kunde inte spara nyckeln.");
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        kept().edit().remove(call.getString("name", "")).commit();
        call.resolve();
    }

    private void answer(PluginCall call, boolean open) {
        JSObject answer = new JSObject();
        answer.put("open", open);
        call.resolve(answer);
    }

    /** A phone without a lock has nothing to ask with, and is let through. */
    @PluginMethod
    public void unlock(PluginCall call) {
        KeyguardManager guard = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (!guard.isDeviceSecure()) {
            answer(call, true);
            return;
        }
        String why = call.getString("why", "");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            Intent ask = guard.createConfirmDeviceCredentialIntent("Receptbanken", why);
            startActivityForResult(call, ask, "unlocked");
            return;
        }
        getActivity().runOnUiThread(() ->
            new BiometricPrompt.Builder(getActivity())
                .setTitle("Receptbanken")
                .setSubtitle(why)
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                .build()
                .authenticate(new CancellationSignal(), getContext().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        answer(call, true);
                    }

                    @Override
                    public void onAuthenticationError(int code, CharSequence text) {
                        answer(call, false);
                    }
                })
        );
    }

    @ActivityCallback
    private void unlocked(PluginCall call, ActivityResult result) {
        if (call != null) answer(call, result.getResultCode() == Activity.RESULT_OK);
    }
}
