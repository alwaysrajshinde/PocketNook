package com.pocketnook.app;

import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.UUID;

/**
 * Native Capacitor plugin for PocketNook Share to Expense.
 *
 * Receives queued shares from ShareReceiverActivity, runs 100% on-device
 * ML Kit OCR with line bounding-box geometry (height/position), and maintains
 * a non-overwriting FIFO queue across cold and warm launches.
 */
@CapacitorPlugin(name = "ShareTarget")
public class ShareTargetPlugin extends Plugin {

    private static final int MAX_TEXT_CHARS = 6000;
    private static final int MAX_OCR_DIM = 2400;
    private static final int MAX_PREVIEW_DIM = 360;

    private static final List<JSObject> pendingShares = Collections.synchronizedList(new ArrayList<>());
    private static volatile ShareTargetPlugin activeInstance = null;
    private static volatile boolean processingInFlight = false;

    @Override
    public void load() {
        activeInstance = this;
        if (processingInFlight) {
            JSObject info = new JSObject();
            info.put("type", "image");
            notifyListeners("shareProcessing", info);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public void flushToActiveBridge() {
        activeInstance = this;
        if (processingInFlight) {
            JSObject info = new JSObject();
            info.put("type", "image");
            notifyListeners("shareProcessing", info);
        }
        synchronized (pendingShares) {
            for (JSObject item : pendingShares) {
                notifyListeners("shareReceived", item);
            }
        }
    }

    public static void enqueueSharedText(String subject, String body, String mimeType) {
        String s = subject != null ? subject.trim() : "";
        String b = body != null ? body.trim() : "";
        String combined = (!s.isEmpty() && !b.contains(s)) ? (s + "\n" + b) : b;
        if (combined.length() > MAX_TEXT_CHARS) {
            combined = combined.substring(0, MAX_TEXT_CHARS);
        }
        if (combined.isEmpty()) {
            return;
        }

        JSObject payload = new JSObject();
        payload.put("shareId", "share_" + UUID.randomUUID().toString());
        payload.put("type", "text");
        payload.put("mimeType", mimeType != null ? mimeType : "text/plain");
        payload.put("text", combined);
        payload.put("receivedAt", System.currentTimeMillis());

        enqueueAndNotify(payload);
    }

    public static void enqueueSharedImageBytes(Context appContext, byte[] imageBytes, String mimeType, String subject, String extraText) {
        final String shareId = "share_" + UUID.randomUUID().toString();
        processingInFlight = true;

        String s = subject != null ? subject.trim() : "";
        String b = extraText != null ? extraText.trim() : "";
        final String caption = (!s.isEmpty() && !b.contains(s)) ? (s + "\n" + b).trim() : b;

        ShareTargetPlugin instance = activeInstance;
        if (instance != null) {
            JSObject processing = new JSObject();
            processing.put("shareId", shareId);
            processing.put("type", "image");
            instance.notifyListeners("shareProcessing", processing);
        }

        new Thread(() -> {
            JSObject payload = new JSObject();
            payload.put("shareId", shareId);
            payload.put("type", "image");
            payload.put("mimeType", mimeType != null ? mimeType : "image/*");
            if (!caption.isEmpty()) {
                payload.put("text", caption.length() > MAX_TEXT_CHARS ? caption.substring(0, MAX_TEXT_CHARS) : caption);
            }
            payload.put("receivedAt", System.currentTimeMillis());

            if (imageBytes == null || imageBytes.length == 0) {
                processingInFlight = false;
                payload.put("ocrText", "");
                enqueueAndNotify(payload);
                return;
            }

            Bitmap ocrBitmap = null;
            TextRecognizer recognizer = null;
            try {
                ocrBitmap = decodeSampledBitmapFromBytes(imageBytes, MAX_OCR_DIM);
                if (ocrBitmap == null) {
                    processingInFlight = false;
                    payload.put("ocrText", "");
                    enqueueAndNotify(payload);
                    return;
                }

                InputImage inputImage = InputImage.fromBitmap(ocrBitmap, 0);
                final Bitmap bitmapToRecycle = ocrBitmap;
                ocrBitmap = null;

                recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                final TextRecognizer recognizerRef = recognizer;
                recognizer = null;

                recognizerRef.process(inputImage)
                    .addOnSuccessListener(visionText -> {
                        final String baseRecognized = visionText != null ? visionText.getText() : "";
                        final JSArray linesArr = extractOcrLines(visionText, 1);

                        // Dual-pass OCR: PhonePe (white-on-purple header), Paytm/Kotak (dark headers) often have
                        // readable white body text (UTR/bank) while Pass 1 misses the white-on-color hero ₹ amount.
                        boolean hasExplicitCurrency = baseRecognized.matches("(?s).*(?:₹|Rs\\.?|INR)\\s*\\d+.*");
                        boolean needsInvertedPass = baseRecognized.trim().length() < 35
                            || !baseRecognized.matches("(?s).*\\d+.*")
                            || !hasExplicitCurrency;
                        if (needsInvertedPass) {
                            Bitmap inverted = createInvertedBitmap(bitmapToRecycle);
                            if (inverted != null) {
                                recognizerRef.process(InputImage.fromBitmap(inverted, 0))
                                    .addOnSuccessListener(invText -> {
                                        String invStr = invText != null ? invText.getText() : "";
                                        String mergedText = !invStr.trim().isEmpty()
                                            ? (baseRecognized + "\n" + invStr).trim()
                                            : baseRecognized;
                                        if (mergedText.length() > MAX_TEXT_CHARS) mergedText = mergedText.substring(0, MAX_TEXT_CHARS);
                                        payload.put("ocrText", mergedText);
                                        JSArray mergedLines = new JSArray();
                                        for (int i = 0; i < linesArr.length(); i++) {
                                            try { mergedLines.put(linesArr.get(i)); } catch (Exception ignored) {}
                                        }
                                        JSArray invLines = extractOcrLines(invText, 2);
                                        for (int i = 0; i < invLines.length(); i++) {
                                            try { mergedLines.put(invLines.get(i)); } catch (Exception ignored) {}
                                        }
                                        payload.put("ocrLines", mergedLines);
                                        String preview = createLightweightPreview(bitmapToRecycle);
                                        if (preview != null) payload.put("previewDataUrl", preview);
                                        inverted.recycle();
                                        bitmapToRecycle.recycle();
                                        recognizerRef.close();
                                        processingInFlight = false;
                                        enqueueAndNotify(payload);
                                    })
                                    .addOnFailureListener(err -> {
                                        String fallbackText = baseRecognized.length() > MAX_TEXT_CHARS
                                            ? baseRecognized.substring(0, MAX_TEXT_CHARS)
                                            : baseRecognized;
                                        payload.put("ocrText", fallbackText);
                                        payload.put("ocrLines", linesArr);
                                        String preview = createLightweightPreview(bitmapToRecycle);
                                        if (preview != null) payload.put("previewDataUrl", preview);
                                        inverted.recycle();
                                        bitmapToRecycle.recycle();
                                        recognizerRef.close();
                                        processingInFlight = false;
                                        enqueueAndNotify(payload);
                                    });
                                return;
                            }
                        }

                        String recognized = baseRecognized.length() > MAX_TEXT_CHARS
                            ? baseRecognized.substring(0, MAX_TEXT_CHARS)
                            : baseRecognized;
                        payload.put("ocrText", recognized);
                        payload.put("ocrLines", linesArr);

                        String preview = createLightweightPreview(bitmapToRecycle);
                        if (preview != null) {
                            payload.put("previewDataUrl", preview);
                        }
                        bitmapToRecycle.recycle();
                        recognizerRef.close();
                        processingInFlight = false;
                        enqueueAndNotify(payload);
                    })
                    .addOnFailureListener(e -> {
                        payload.put("ocrText", "");
                        bitmapToRecycle.recycle();
                        recognizerRef.close();
                        processingInFlight = false;
                        enqueueAndNotify(payload);
                    });
            } catch (Exception e) {
                processingInFlight = false;
                payload.put("ocrText", "");
                enqueueAndNotify(payload);
            } finally {
                if (ocrBitmap != null && !ocrBitmap.isRecycled()) {
                    ocrBitmap.recycle();
                }
                if (recognizer != null) {
                    recognizer.close();
                }
            }
        }).start();
    }

    private static Bitmap createInvertedBitmap(Bitmap src) {
        if (src == null || src.isRecycled()) return null;
        try {
            Bitmap out = Bitmap.createBitmap(src.getWidth(), src.getHeight(), Bitmap.Config.ARGB_8888);
            android.graphics.Canvas canvas = new android.graphics.Canvas(out);
            android.graphics.Paint paint = new android.graphics.Paint();
            android.graphics.ColorMatrix invert = new android.graphics.ColorMatrix(new float[]{
                -1f, 0f, 0f, 0f, 255f,
                0f, -1f, 0f, 0f, 255f,
                0f, 0f, -1f, 0f, 255f,
                0f, 0f, 0f, 1f, 0f
            });
            paint.setColorFilter(new android.graphics.ColorMatrixColorFilter(invert));
            canvas.drawBitmap(src, 0, 0, paint);
            return out;
        } catch (Exception e) {
            return null;
        }
    }

    private static JSArray extractOcrLines(Text visionText, int pass) {
        JSArray linesArr = new JSArray();
        if (visionText == null) return linesArr;

        for (Text.TextBlock block : visionText.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                String txt = line.getText();
                if (txt == null || txt.trim().isEmpty()) continue;
                Rect box = line.getBoundingBox();
                JSObject obj = new JSObject();
                obj.put("text", txt.trim());
                obj.put("height", box != null ? box.height() : 0);
                obj.put("top", box != null ? box.top : 0);
                obj.put("left", box != null ? box.left : 0);
                obj.put("pass", pass);
                linesArr.put(obj);
            }
        }
        return linesArr;
    }

    private static void enqueueAndNotify(JSObject payload) {
        pendingShares.add(payload);
        ShareTargetPlugin instance = activeInstance;
        if (instance != null) {
            instance.notifyListeners("shareReceived", payload);
        }
    }

    private static Bitmap decodeSampledBitmapFromBytes(byte[] bytes, int maxDim) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);

        int sampleSize = 1;
        int w = bounds.outWidth;
        int h = bounds.outHeight;
        while ((w / sampleSize) > maxDim || (h / sampleSize) > maxDim) {
            sampleSize *= 2;
        }

        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sampleSize;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
    }

    private static String createLightweightPreview(Bitmap src) {
        if (src == null || src.isRecycled()) return null;
        Bitmap scaled = null;
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            int w = src.getWidth();
            int h = src.getHeight();
            Bitmap target = src;
            if (w > MAX_PREVIEW_DIM || h > MAX_PREVIEW_DIM) {
                float ratio = Math.min((float) MAX_PREVIEW_DIM / w, (float) MAX_PREVIEW_DIM / h);
                scaled = Bitmap.createScaledBitmap(src, Math.round(w * ratio), Math.round(h * ratio), true);
                target = scaled;
            }
            target.compress(Bitmap.CompressFormat.JPEG, 55, baos);
            return "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        } finally {
            if (scaled != null && scaled != src && !scaled.isRecycled()) {
                scaled.recycle();
            }
        }
    }

    @PluginMethod
    public void getPendingShares(PluginCall call) {
        JSArray arr = new JSArray();
        synchronized (pendingShares) {
            for (JSObject obj : pendingShares) {
                arr.put(obj);
            }
        }
        JSObject ret = new JSObject();
        ret.put("shares", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void acknowledgeShare(PluginCall call) {
        String shareId = call.getString("shareId");
        if (shareId != null) {
            synchronized (pendingShares) {
                Iterator<JSObject> it = pendingShares.iterator();
                while (it.hasNext()) {
                    JSObject item = it.next();
                    if (shareId.equals(item.getString("shareId"))) {
                        it.remove();
                        break;
                    }
                }
            }
        }
        call.resolve();
    }
}
