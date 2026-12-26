package com.pocketnook.app;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import androidx.core.view.ViewCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShareTargetPlugin.class);
        registerPlugin(AutoCapturePlugin.class);
        super.onCreate(savedInstanceState);

        // Prevent Capacitor 8 SystemBars + WebView parent from double-applying IME keyboard padding,
        // which causes stutter and layout jumps when opening the Android keyboard.
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().post(() -> {
                View parent = (View) getBridge().getWebView().getParent();
                if (parent != null) {
                    ViewCompat.setOnApplyWindowInsetsListener(parent, (v, insets) -> {
                        v.setPadding(0, 0, 0, 0);
                        return insets;
                    });
                }
                getBridge().getWebView().requestApplyInsets();
            });
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);

        if (getBridge() != null) {
            PluginHandle handle = getBridge().getPlugin("ShareTarget");
            if (handle != null && handle.getInstance() instanceof ShareTargetPlugin) {
                ((ShareTargetPlugin) handle.getInstance()).flushToActiveBridge();
            }
        }
    }

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN
                && requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            PluginHandle pluginHandle = getBridge().getPlugin("SocialLogin");
            if (pluginHandle == null) {
                Log.i("PocketNookMainActivity", "SocialLogin plugin handle unavailable during onActivityResult");
                return;
            }
            Plugin plugin = pluginHandle.getInstance();
            if (!(plugin instanceof SocialLoginPlugin)) {
                Log.i("PocketNookMainActivity", "SocialLogin plugin instance mismatch");
                return;
            }
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {
        // Marker method required by @capgo/capacitor-social-login to permit custom Google API scopes
    }
}
