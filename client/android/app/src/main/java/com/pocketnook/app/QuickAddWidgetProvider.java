package com.pocketnook.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

/**
 * Android Home Screen Quick-Add Widget for PocketNook.
 *
 * Deep-links into MainActivity with optional Speed Chip prefill parameters so
 * users confirm and save through PocketNook's standard sync/storage pipeline.
 */
public class QuickAddWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_add);

            views.setOnClickPendingIntent(
                R.id.widget_btn_add,
                createDeepLinkIntent(context, 101, "pocketnook://quick-add")
            );
            views.setOnClickPendingIntent(
                R.id.widget_chip_chai,
                createDeepLinkIntent(context, 102, "pocketnook://quick-add?amount=20&description=Chai&category=Food%20%26%20Dining&mode=UPI")
            );
            views.setOnClickPendingIntent(
                R.id.widget_chip_auto,
                createDeepLinkIntent(context, 103, "pocketnook://quick-add?amount=50&description=Auto&category=Transportation&mode=Cash")
            );
            views.setOnClickPendingIntent(
                R.id.widget_chip_lunch,
                createDeepLinkIntent(context, 104, "pocketnook://quick-add?amount=120&description=Lunch&category=Food%20%26%20Dining&mode=UPI")
            );

            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }

    private PendingIntent createDeepLinkIntent(Context context, int requestCode, String deepLink) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(deepLink), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
