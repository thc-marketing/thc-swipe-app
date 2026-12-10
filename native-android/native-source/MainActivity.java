package com.tokyoafterdark.dev;

import android.os.Bundle;
import android.os.Build;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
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
