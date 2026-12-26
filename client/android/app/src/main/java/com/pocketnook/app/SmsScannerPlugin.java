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
import java.util.regex.Pattern;

/**
 * On-device Android SMS Inbox Scanner for PocketNook.
 * Pre-filters OTPs, failed alerts, promos, and personal chats natively in Java
 * so only financial transaction alerts cross the bridge to the WebView.
 */
@CapacitorPlugin(
    name = "SmsScanner",
    permissions = {
        @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS })
    }
)
public class SmsScannerPlugin extends Plugin {

    private static final Pattern OTP_PATTERN = Pattern.compile(
        "\\b(otp|one[- ]time[- ]password|verification code|auth code|passcode|login code|do not share|never share|2fa)\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern FAILED_PATTERN = Pattern.compile(
        "\\b(failed|declined|unsuccessful|cancelled|canceled|could not be processed|timed out)\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern PROMO_PATTERN = Pattern.compile(
        "\\b(pre-?approved|apply now|claim now|congratulations|win up to|cashback offer|use code|flat \\d+%|unsubscribe|avail loan)\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern TX_VERBS_PATTERN = Pattern.compile(
        "\\b(debited|credited|paid|spent|withdrawn|deducted)\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern TX_SIGNAL_PATTERN = Pattern.compile(
        "\\b(debited|spent|paid|sent|withdrawn|credited|received|deducted|charged|purchased|transferred|upi|vpa|a/c|acct|card ending|xx\\d{2,4})\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static boolean isFinancialSmsBody(String body) {
        if (body == null) return false;
        String text = body.trim();
        if (text.length() < 12) return false;
        if (OTP_PATTERN.matcher(text).find()) return false;
        if (FAILED_PATTERN.matcher(text).find()) return false;
        if (PROMO_PATTERN.matcher(text).find() && !TX_VERBS_PATTERN.matcher(text).find()) return false;
        return TX_SIGNAL_PATTERN.matcher(text).find();
    }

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
                    String body = bodyIdx >= 0 ? cursor.getString(bodyIdx) : "";
                    if (!isFinancialSmsBody(body)) {
                        continue;
                    }

                    String id = idIdx >= 0 ? cursor.getString(idIdx) : String.valueOf(count);
                    String address = addrIdx >= 0 ? cursor.getString(addrIdx) : "";
                    long dateMs = dateIdx >= 0 ? cursor.getLong(dateIdx) : 0L;

                    JSObject item = new JSObject();
                    item.put("id", id);
                    item.put("address", address != null ? address : "");
                    item.put("body", body);
                    item.put("dateMs", dateMs);
                    messages.put(item);
                    count++;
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
