package com.pocketnook.app;

import android.Manifest;
import android.database.Cursor;
import android.provider.Telephony;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * On-device Android SMS Inbox Scanner for PocketNook.
 * Reads recent SMS messages locally when explicitly triggered by the user.
 */
@CapacitorPlugin(
    name = "SmsScanner",
    permissions = {
        @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS })
    }
)
public class SmsScannerPlugin extends Plugin {

    @PluginMethod
    public void checkPermission(PluginCall call) {
        boolean granted = getPermissionState("sms") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("sms", call, "smsPermissionCallback");
    }

    @PermissionCallback
    private void smsPermissionCallback(PluginCall call) {
        boolean granted = getPermissionState("sms") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void scanInbox(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            call.reject("READ_SMS permission not granted");
            return;
        }

        int daysBack = Math.max(1, Math.min(365, call.getInt("daysBack", 30)));
        int limit = Math.max(1, Math.min(500, call.getInt("limit", 150)));
        long cutoffMs = System.currentTimeMillis() - (daysBack * 24L * 60L * 60L * 1000L);

        JSArray messages = new JSArray();
        Cursor cursor = null;

        try {
            String[] projection = new String[] {
                Telephony.Sms._ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.DATE
            };
            String selection = Telephony.Sms.DATE + " >= ?";
            String[] selectionArgs = new String[] { String.valueOf(cutoffMs) };
            String sortOrder = Telephony.Sms.DATE + " DESC";

            cursor = getContext().getContentResolver().query(
                Telephony.Sms.Inbox.CONTENT_URI,
                projection,
                selection,
                selectionArgs,
                sortOrder
            );

            if (cursor != null) {
                int idIdx = cursor.getColumnIndex(Telephony.Sms._ID);
                int addrIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS);
                int bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY);
                int dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE);

                int count = 0;
                while (cursor.moveToNext() && count < limit) {
                    String id = idIdx >= 0 ? cursor.getString(idIdx) : String.valueOf(count);
                    String address = addrIdx >= 0 ? cursor.getString(addrIdx) : "";
                    String body = bodyIdx >= 0 ? cursor.getString(bodyIdx) : "";
                    long dateMs = dateIdx >= 0 ? cursor.getLong(dateIdx) : 0L;

                    if (body != null && !body.trim().isEmpty()) {
                        JSObject item = new JSObject();
                        item.put("id", id);
                        item.put("address", address != null ? address : "");
                        item.put("body", body);
                        item.put("dateMs", dateMs);
                        messages.put(item);
                        count++;
                    }
                }
            }

            JSObject ret = new JSObject();
            ret.put("messages", messages);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to scan SMS inbox: " + e.getMessage());
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }
    }
}
