package io.ionic.starter;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SupplierMaps")
public class SupplierMapsPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        Uri uri = Uri.parse(url == null ? "" : url);
        String host = uri.getHost();
        String path = uri.getPath();
        boolean allowed = host != null && (
            host.equals("maps.app.goo.gl") ||
            (host.equals("goo.gl") && path != null && path.startsWith("/maps/")) ||
            (host.matches("(www\\.|maps\\.)?google\\.(com|[a-z]{2}|co\\.[a-z]{2}|com\\.[a-z]{2})") &&
                (host.startsWith("maps.") || (path != null && (path.equals("/maps") || path.startsWith("/maps/")))))
        );
        if (!"https".equals(uri.getScheme()) || !allowed || uri.getUserInfo() != null || uri.getPort() != -1) {
            call.reject("Lien Google Maps invalide.");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                Intent maps = new Intent(Intent.ACTION_VIEW, uri);
                maps.setPackage("com.google.android.apps.maps");
                getActivity().startActivity(maps);
                call.resolve();
            } catch (Exception unavailable) {
                try {
                    getActivity().startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    call.resolve();
                } catch (Exception error) {
                    call.reject("Impossible d’ouvrir Google Maps.");
                }
            }
        });
    }
}
