package com.pocketnook.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;

/**
 * Dedicated translucent receiver for Android ACTION_SEND and ACTION_SEND_MULTIPLE intents.
 *
 * Supports text/plain, text/*, image/*, and generic wildcard MIME shares used by
 * GPay, PhonePe, Paytm, Kotak Bank, and other Indian banking/UPI apps.
 */
public class ShareReceiverActivity extends Activity {

    private static final long MAX_IMAGE_BYTES = 12L * 1024L * 1024L; // 12 MB

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Intent intent = getIntent();
        String action = intent != null ? intent.getAction() : null;
        if (intent != null && (Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action))) {
            String mimeType = intent.getType();
            String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            String extraText = intent.getStringExtra(Intent.EXTRA_TEXT);
            if ((extraText == null || extraText.trim().isEmpty()) && intent.getCharSequenceExtra(Intent.EXTRA_TEXT) != null) {
                extraText = intent.getCharSequenceExtra(Intent.EXTRA_TEXT).toString();
            }

            ArrayList<Uri> uris = new ArrayList<>();
            if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (list != null) {
                    for (Uri u : list) {
                        if (u != null) uris.add(u);
                    }
                }
            } else {
                Uri single = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (single != null) uris.add(single);
            }

            if (uris.isEmpty() && intent.getClipData() != null) {
                ClipData clip = intent.getClipData();
                for (int i = 0; i < clip.getItemCount(); i++) {
                    ClipData.Item item = clip.getItemAt(i);
                    if (item == null) continue;
                    if (item.getUri() != null) {
                        uris.add(item.getUri());
                    }
                    if ((extraText == null || extraText.trim().isEmpty()) && item.getText() != null) {
                        extraText = item.getText().toString();
                    }
                }
            }

            ContentResolver resolver = getContentResolver();
            boolean enqueuedAnyImage = false;
            for (Uri streamUri : uris) {
                String resolvedMime = (mimeType == null || "*/*".equals(mimeType))
                    ? resolver.getType(streamUri)
                    : mimeType;
                boolean explicitlyText = resolvedMime != null && resolvedMime.startsWith("text/");
                if (!explicitlyText) {
                    byte[] bytes = readBoundedBytes(resolver, streamUri);
                    if (bytes != null && bytes.length > 0) {
                        ShareTargetPlugin.enqueueSharedImageBytes(
                            getApplicationContext(),
                            bytes,
                            resolvedMime != null ? resolvedMime : "image/*",
                            subject,
                            extraText
                        );
                        enqueuedAnyImage = true;
                    }
                }
            }

            if (!enqueuedAnyImage && extraText != null && !extraText.trim().isEmpty()) {
                ShareTargetPlugin.enqueueSharedText(subject, extraText, mimeType != null ? mimeType : "text/plain");
            }
        }

        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setAction(Intent.ACTION_MAIN);
        launchIntent.addCategory(Intent.CATEGORY_LAUNCHER);
        launchIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        startActivity(launchIntent);
        finish();
    }

    private byte[] readBoundedBytes(ContentResolver resolver, Uri uri) {
        try (InputStream is = resolver.openInputStream(uri);
             ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            if (is == null) return null;
            byte[] chunk = new byte[16384];
            long total = 0;
            int read;
            while ((read = is.read(chunk)) != -1) {
                total += read;
                if (total > MAX_IMAGE_BYTES) {
                    return null;
                }
                buffer.write(chunk, 0, read);
            }
            return buffer.toByteArray();
        } catch (Exception e) {
            return null;
        }
    }
}
