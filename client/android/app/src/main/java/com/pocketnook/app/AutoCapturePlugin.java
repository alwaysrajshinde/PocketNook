package com.pocketnook.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.text.TextUtils;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Capacitor bridge for Play-Protect-safe Notification Auto-Capture.
 */
@CapacitorPlugin(name = "AutoCapture")
public class AutoCapturePlugin extends Plugin {

    private static volatile AutoCapturePlugin activeInstance = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    public static void notifyNewCapture() {
        AutoCapturePlugin inst = activeInstance;
        if (inst != null) {
            try {
                inst.notifyListeners("autoCaptureReceived", new JSObject());
            } catch (Exception ignored) {
            }
        }
    }

    private boolean isListenerEnabled() {
        Context ctx = getContext();
        if (ctx == null) return false;
        String pkgName = ctx.getPackageName();
        String flat = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
        if (TextUtils.isEmpty(flat)) return false;
        String[] names = flat.split(":");
        for (String name : names) {
            ComponentName cn = ComponentName.unflattenFromString(name);
            if (cn != null && TextUtils.equals(pkgName, cn.getPackageName())) {
                return true;
            }
        }
        return false;
    }

    @PluginMethod
    public void isNotificationAccessEnabled(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", isListenerEnabled());
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open Notification Access settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getPendingCaptures(PluginCall call) {
        JSArray out = new JSArray();
        synchronized (PaymentNotificationListener.class) {
            SharedPreferences prefs = getContext().getSharedPreferences(
                PaymentNotificationListener.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            try {
                JSONArray arr = new JSONArray(prefs.getString(PaymentNotificationListener.KEY_PENDING_JSON, "[]"));
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.getJSONObject(i);
                    JSObject js = new JSObject();
                    js.put("id", obj.optString("id"));
                    js.put("packageName", obj.optString("packageName"));
                    js.put("title", obj.optString("title"));
                    js.put("body", obj.optString("body"));
                    js.put("dateMs", obj.optLong("dateMs", 0L));
                    out.put(js);
                }
            } catch (Exception ignored) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("captures", out);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearCaptures(PluginCall call) {
        JSArray idsArr = call.getArray("ids");
        Set<String> idsToRemove = new HashSet<>();
        if (idsArr != null) {
            for (int i = 0; i < idsArr.length(); i++) {
                try {
                    idsToRemove.add(idsArr.getString(i));
                } catch (Exception ignored) {
                }
            }
        }

        synchronized (PaymentNotificationListener.class) {
            SharedPreferences prefs = getContext().getSharedPreferences(
                PaymentNotificationListener.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            if (idsToRemove.isEmpty()) {
                prefs.edit().putString(PaymentNotificationListener.KEY_PENDING_JSON, "[]").apply();
            } else {
                try {
                    JSONArray arr = new JSONArray(prefs.getString(PaymentNotificationListener.KEY_PENDING_JSON, "[]"));
                    JSONArray kept = new JSONArray();
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject obj = arr.getJSONObject(i);
                        if (!idsToRemove.contains(obj.optString("id"))) {
                            kept.put(obj);
                        }
                    }
                    prefs.edit().putString(PaymentNotificationListener.KEY_PENDING_JSON, kept.toString()).apply();
                } catch (Exception ignored) {
                }
            }
        }
        call.resolve();
    }
}
