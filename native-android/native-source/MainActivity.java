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

    private boolean updateChecked;
    private void checkForUpdate() {
        if (updateChecked || (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) return;
        updateChecked = true;
        new Thread(() -> {
            java.net.HttpURLConnection connection = null;
            try {
                android.content.pm.PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                long installed = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
                connection = (java.net.HttpURLConnection) new java.net.URL("https://thc-swipe-app.thc-girls.workers.dev/downloads/android-version.json").openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(5000);
                connection.setReadTimeout(5000);
                connection.setUseCaches(false);
                if (connection.getResponseCode() != 200) return;
                java.io.ByteArrayOutputStream data = new java.io.ByteArrayOutputStream();
                try (java.io.InputStream input = connection.getInputStream()) {
                    byte[] buffer = new byte[1024];
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        if (data.size() + count > 8192) return;
                        data.write(buffer, 0, count);
                    }
                }
                org.json.JSONObject release = new org.json.JSONObject(data.toString("UTF-8"));
                if (!release.optBoolean("enabled", false) || !getPackageName().equals(release.optString("packageName")) || release.getLong("versionCode") <= installed) return;
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed() || !hasWindowFocus()) return;
                    new android.app.AlertDialog.Builder(this)
                        .setTitle("Update available")
                        .setMessage("A new version of Tokyo After Dark is available.")
                        .setNegativeButton("Maybe later", null)
                        .setPositiveButton("Download update", (dialog, which) -> {
                            try {
                                startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                                    android.net.Uri.parse("https://thc-swipe-app.thc-girls.workers.dev/downloads/tokyo-after-dark.apk")));
                            } catch (android.content.ActivityNotFoundException ignored) {
                                android.widget.Toast.makeText(this, "Open the official website to download the update.", android.widget.Toast.LENGTH_LONG).show();
                            }
                        }).show();
                });
            } catch (Exception ignored) {
                // Updates are optional; network errors must not prevent app access.
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start();
    }


    // Development-only attestation primitive. No trust decision is made locally.
    // Call only with a fresh, authenticated server-issued 32-byte challenge.
    private java.security.cert.Certificate[] createAttestedKey(byte[] challenge, String alias) throws Exception {
        if (Build.VERSION.SDK_INT < 24 || challenge == null || challenge.length != 32
                || alias == null || !alias.matches("tad-attest-[a-f0-9]{32}")) {
            throw new IllegalArgumentException("Invalid attestation request");
        }
        java.security.KeyStore store = java.security.KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(alias)) throw new IllegalStateException("Attestation alias already exists");
        try {
            java.security.KeyPairGenerator generator = java.security.KeyPairGenerator.getInstance(
                    android.security.keystore.KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
            generator.initialize(new android.security.keystore.KeyGenParameterSpec.Builder(alias,
                    android.security.keystore.KeyProperties.PURPOSE_SIGN)
                    .setAlgorithmParameterSpec(new java.security.spec.ECGenParameterSpec("secp256r1"))
                    .setDigests(android.security.keystore.KeyProperties.DIGEST_SHA256)
                    .setAttestationChallenge(challenge.clone())
                    .build());
            generator.generateKeyPair();
            java.security.cert.Certificate[] chain = store.getCertificateChain(alias);
            if (chain == null || chain.length < 2) throw new java.security.GeneralSecurityException("Attestation chain unavailable");
            return chain;
        } catch (Exception e) {
            store.deleteEntry(alias);
            throw e;
        }
    }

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
        if (hasFocus) { uncoverContent(); if (hasOfficialSignature()) checkForUpdate(); }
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
