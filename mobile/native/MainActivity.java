package __PACKAGE__;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private Updater updater;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        attach();
    }

    @Override
    public void onResume() {
        super.onResume();
        attach();
        // The web view scales text with the phone's font-size setting, which makes every control bigger than designed.
        // The app has its own sizes, so pin the web view's text zoom to 100%.
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setTextZoom(100);
        }
    }

    /** Gives the web app window.PCUpdater, which downloads and installs a newer release. */
    private void attach() {
        if (updater != null || getBridge() == null || getBridge().getWebView() == null) return;
        updater = new Updater(this, getBridge().getWebView());
        getBridge().getWebView().addJavascriptInterface(updater, "PCUpdater");
    }
}
