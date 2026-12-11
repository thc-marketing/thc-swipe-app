package com.tokyoafterdark.dev;

import android.os.Bundle;
import android.os.Build;
import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private View privacyCover;

    private void coverContent() {
        if (privacyCover != null) return;
        ViewGroup root = findViewById(android.R.id.content);
        if (root == null) return;
        privacyCover = new View(this);
        privacyCover.setBackgroundColor(Color.BLACK);
        privacyCover.setClickable(true);
        root.addView(privacyCover, new FrameLayout.LayoutParams(-1, -1));
        privacyCover.bringToFront();
    }

    @Override
    public void onPause() {
        coverContent();
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) uncoverContent();
        else coverContent();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (hasWindowFocus()) uncoverContent();
    }

    private void uncoverContent() {
        if (privacyCover != null) {
            if (privacyCover.getParent() instanceof ViewGroup) {
                ((ViewGroup) privacyCover.getParent()).removeView(privacyCover);
            }
            privacyCover = null;
        }
    }

    private boolean hasOfficialSignature() {
        try {
            android.content.pm.PackageManager pm = getPackageManager();
            android.content.pm.Signature[] signatures;
            if (Build.VERSION.SDK_INT >= 28) {
                android.content.pm.PackageInfo info = pm.getPackageInfo(getPackageName(), android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES);
                signatures = info.signingInfo.getApkContentsSigners();
            } else {
                signatures = pm.getPackageInfo(getPackageName(), android.content.pm.PackageManager.GET_SIGNATURES).signatures;
            }
            if (signatures == null || signatures.length != 1) return false;
            byte[] digest = java.security.MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray());
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
            return "c1684f2f7e27af705aba1760ef18bf33da9b144ab438f07c3e5fa50cc76c0a2b".equals(hex.toString());
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Keep local debug builds usable; enforce the certificate in release builds.
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0 && !hasOfficialSignature()) {
            super.onCreate(savedInstanceState);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            android.widget.Toast.makeText(this, "App signature verification failed.", android.widget.Toast.LENGTH_LONG).show();
            finishAndRemoveTask();
            return;
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        super.onCreate(savedInstanceState);
        // Explicitly suppress task-switcher snapshots on supported Android versions.
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
}
