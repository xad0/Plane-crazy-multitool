package __PACKAGE__;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Pattern;

/**
 * Downloads a release APK from this app's GitHub releases and hands it to Android's installer.
 * The web app calls it as window.PCUpdater and listens to window.__pcUpdate(event, value).
 * Events: progress (0-100), ready, permission, error (a short message).
 */
public class Updater {
    // Only this repository's Android release files may be downloaded.
    private static final Pattern ALLOWED = Pattern.compile(
        "^https://github\\.com/xad0/Plane-crazy-multitool/releases/download/android-v\\d+\\.\\d+\\.\\d+/[A-Za-z0-9._-]+\\.apk$");

    private final Activity activity;
    private final WebView web;
    private volatile boolean busy = false;

    Updater(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    private File folder() {
        File dir = new File(activity.getCacheDir(), "updates");
        dir.mkdirs();
        return dir;
    }

    private void report(final String event, final String value) {
        final String safe = value == null ? "" : value.replaceAll("[^A-Za-z0-9 .,:/_()-]", " ");
        final String script = "window.__pcUpdate&&window.__pcUpdate('" + event + "','" + safe + "')";
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { web.evaluateJavascript(script, null); }
        });
    }

    /** Starts the download. Returns false when it cannot start (the reason is reported as an event). */
    @JavascriptInterface
    public boolean start(final String url) {
        if (url == null || !ALLOWED.matcher(url).matches()) {
            report("error", "That is not a PC Multitool release");
            return false;
        }
        if (busy) return true;
        if (Build.VERSION.SDK_INT >= 26 && !activity.getPackageManager().canRequestPackageInstalls()) {
            report("permission", "");
            activity.runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + activity.getPackageName())));
                    } catch (ActivityNotFoundException ignored) { /* the message in the app explains what to do */ }
                }
            });
            return false;
        }
        busy = true;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    File file = download(url);
                    report("ready", "");
                    open(file);
                } catch (Exception e) {
                    report("error", "Download failed. Check your connection and try again");
                } finally {
                    busy = false;
                }
            }
        }, "pc-updater").start();
        return true;
    }

    /** Opens the installer again for an APK that has already been downloaded. */
    @JavascriptInterface
    public boolean install() {
        File file = new File(folder(), "update.apk");
        if (!file.isFile()) return false;
        open(file);
        return true;
    }

    private File download(String address) throws Exception {
        File dir = folder();
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        File part = new File(dir, "update.part");
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setInstanceFollowRedirects(true);  // GitHub hands the file over from another https address
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        try {
            if (connection.getResponseCode() != 200) throw new Exception("HTTP " + connection.getResponseCode());
            long total = connection.getContentLength();
            long done = 0;
            int lastPercent = -1;
            byte[] buffer = new byte[32768];
            InputStream in = connection.getInputStream();
            OutputStream out = new FileOutputStream(part);
            try {
                int n;
                while ((n = in.read(buffer)) != -1) {
                    out.write(buffer, 0, n);
                    done += n;
                    if (total > 0) {
                        int percent = (int) (done * 100 / total);
                        if (percent != lastPercent) { lastPercent = percent; report("progress", String.valueOf(percent)); }
                    }
                }
            } finally {
                out.close();
                in.close();
            }
            if (total > 0 && done != total) throw new Exception("Incomplete download");
        } finally {
            connection.disconnect();
        }
        // An APK is a zip file, so it starts with "PK".
        InputStream check = new FileInputStream(part);
        try {
            if (check.read() != 'P' || check.read() != 'K') throw new Exception("Not an APK");
        } finally {
            check.close();
        }
        File apk = new File(dir, "update.apk");
        if (!part.renameTo(apk)) throw new Exception("Could not save the file");
        return apk;
    }

    private void open(final File file) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", file);
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(uri, "application/vnd.android.package-archive");
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(intent);
                } catch (Exception e) {
                    report("error", "Could not open the installer");
                }
            }
        });
    }
}
