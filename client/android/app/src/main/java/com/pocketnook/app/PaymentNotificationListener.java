package com.pocketnook.app;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Play-Protect-safe on-device NotificationListenerService for PocketNook.
 * Captures bank SMS & UPI app payment notifications locally without READ_SMS.
 * Rejects OTPs, failed alerts, promos, and non-payment apps natively in Java.
 */
public class PaymentNotificationListener extends NotificationListenerService {

    public static final String PREFS_NAME = "pn_auto_capture_prefs";
    public static final String KEY_PENDING_JSON = "pending_notifications_json";
    public static final String KEY_RECENT_HASHES = "recent_notification_hashes";
    private static final int MAX_PENDING = 100;
    private static final int MAX_RECENT_HASHES = 200;

    private static final Set<String> ALLOWED_PACKAGES = new HashSet<>(Arrays.asList(
        // UPI & Payment Apps
        "com.google.android.apps.nbu.paisa.user",
        "com.phonepe.app",
        "net.one97.paytm",
        "in.org.npci.upiapp",
        "com.dreamplug.androidapp",
        "in.amazon.mShop.android.shopping",
        "com.mobikwik_new",
        "com.freecharge.android",
        // SMS & Messages Apps (deliver bank SMS notifications)
        "com.google.android.apps.messaging",
        "com.android.mms",
        "com.samsung.android.messaging",
        "com.oneplus.mms",
        "com.miui.mms",
        "com.sonyericsson.conversations",
        "com.asus.message"
    ));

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
        "\\b(debited|credited|paid|spent|withdrawn|deducted|received|sent)\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern TX_SIGNAL_PATTERN = Pattern.compile(
        "\\b(debited|spent|paid|sent|withdrawn|credited|received|deducted|charged|purchased|transferred|upi|vpa|a/c|acct|card ending|xx\\d{2,4})\\b",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern AMOUNT_PATTERN = Pattern.compile(
        "(?:₹|rs\\.?|inr)\\s*[\\d,]+(?:\\.\\d{1,2})?|[\\d,]+(?:\\.\\d{1,2})?\\s*(?:₹|rs\\.?|inr)",
        Pattern.CASE_INSENSITIVE
    );

    public static boolean isFinancialNotificationText(String text) {
        if (text == null) return false;
        String clean = text.trim();
        if (clean.length() < 10) return false;
        if (OTP_PATTERN.matcher(clean).find()) return false;
        if (FAILED_PATTERN.matcher(clean).find()) return false;
        if (PROMO_PATTERN.matcher(clean).find() && !TX_VERBS_PATTERN.matcher(clean).find()) return false;
        return TX_SIGNAL_PATTERN.matcher(clean).find() && AMOUNT_PATTERN.matcher(clean).find();
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] bytes = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 16 && i < bytes.length; i++) {
                sb.append(String.format("%02x", bytes[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return String.valueOf(input.hashCode());
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (pkg == null || !ALLOWED_PACKAGES.contains(pkg)) return;

        Notification notification = sbn.getNotification();
        if (notification == null || notification.extras == null) return;
        if ((notification.flags & Notification.FLAG_ONGOING_EVENT) != 0) return;

        Bundle extras = notification.extras;
        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        CharSequence bigTextCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);

        String title = titleCs != null ? titleCs.toString().trim() : "";
        String body = bigTextCs != null && bigTextCs.length() > (textCs != null ? textCs.length() : 0)
            ? bigTextCs.toString().trim()
            : (textCs != null ? textCs.toString().trim() : "");

        String combined = title.isEmpty() ? body : (title + " - " + body);
        if (!isFinancialNotificationText(combined)) return;

        long postTime = sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis();
        // Bucket timestamp to 2-minute window so notification re-posts don't duplicate
        long timeBucket = postTime / (2L * 60L * 1000L);
        String dedupHash = sha256Hex(pkg + "|" + timeBucket + "|" + combined.toLowerCase());

        synchronized (PaymentNotificationListener.class) {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            try {
                JSONArray recentHashes = new JSONArray(prefs.getString(KEY_RECENT_HASHES, "[]"));
                for (int i = 0; i < recentHashes.length(); i++) {
                    if (dedupHash.equals(recentHashes.optString(i))) {
                        return;
                    }
                }

                JSONArray pending = new JSONArray(prefs.getString(KEY_PENDING_JSON, "[]"));
                JSONObject item = new JSONObject();
                item.put("id", "notif_" + dedupHash);
                item.put("packageName", pkg);
                item.put("title", title);
                item.put("body", combined);
                item.put("dateMs", postTime);
                pending.put(item);

                // Keep bounded queue
                JSONArray trimmedPending = new JSONArray();
                int start = Math.max(0, pending.length() - MAX_PENDING);
                for (int i = start; i < pending.length(); i++) {
                    trimmedPending.put(pending.get(i));
                }

                recentHashes.put(dedupHash);
                JSONArray trimmedHashes = new JSONArray();
                int hashStart = Math.max(0, recentHashes.length() - MAX_RECENT_HASHES);
                for (int i = hashStart; i < recentHashes.length(); i++) {
                    trimmedHashes.put(recentHashes.get(i));
                }

                prefs.edit()
                    .putString(KEY_PENDING_JSON, trimmedPending.toString())
                    .putString(KEY_RECENT_HASHES, trimmedHashes.toString())
                    .apply();

                AutoCapturePlugin.notifyNewCapture();
            } catch (Exception ignored) {
            }
        }
    }
}
