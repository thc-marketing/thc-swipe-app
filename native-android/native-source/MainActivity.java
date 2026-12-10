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

    @Override
    public void onCreate(Bundle savedInstanceState) {
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        super.onCreate(savedInstanceState);
        // Explicitly suppress task-switcher snapshots on supported Android versions.
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
}
