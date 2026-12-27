package io.ionic.starter;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;

@CapacitorPlugin(name = "DocumentExport")
public class DocumentExportPlugin extends Plugin {
    private static final int MAX_BYTES = 70 * 1024 * 1024;

    private String name(PluginCall call) {
        String name = call.getString("name", "");
        if (!name.matches("afriki-[A-Za-z0-9._-]{1,150}\\.(json|xlsx|csv|pdf)")) throw new IllegalArgumentException();
        return name;
    }

    private String mime(PluginCall call) {
        String name = name(call);
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".pdf")) return "application/pdf";
        if (name.endsWith(".csv")) return "text/csv";
        return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    }

    private byte[] bytes(PluginCall call) {
        String content = call.getString("base64", "");
        if (content.isEmpty() || content.length() > ((MAX_BYTES + 2L) / 3L) * 4L) throw new IllegalArgumentException();
        byte[] data = Base64.decode(content, Base64.DEFAULT);
        if (data.length == 0 || data.length > MAX_BYTES) throw new IllegalArgumentException();
        return data;
    }

    private void reply(PluginCall call, String status) {
        JSObject result = new JSObject();
        result.put("result", status);
        call.resolve(result);
    }

    @PluginMethod
    public void save(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mime(call));
            intent.putExtra(Intent.EXTRA_TITLE, name(call));
            startActivityForResult(call, intent, "documentSelected");
        } catch (Exception ex) { call.reject("Impossible d’ouvrir le sélecteur de fichiers."); }
    }

    @ActivityCallback
    private void documentSelected(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent intent = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || intent == null || intent.getData() == null) {
            reply(call, "cancelled"); return;
        }
        Uri uri = intent.getData();
        try {
            byte[] data = bytes(call);
            try (OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IllegalStateException();
                output.write(data);
            }
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] expected = sha.digest(data);
            long count = 0;
            try (InputStream input = getContext().getContentResolver().openInputStream(uri)) {
                if (input == null) throw new IllegalStateException();
                byte[] buffer = new byte[8192];
                int size;
                while ((size = input.read(buffer)) != -1) {
                    count += size;
                    if (count > data.length) throw new IllegalStateException();
                    sha.update(buffer, 0, size);
                }
            }
            if (count != data.length || !MessageDigest.isEqual(expected, sha.digest())) throw new IllegalStateException();
            reply(call, "saved");
        } catch (Exception ex) { call.reject("Le fichier n’a pas pu être enregistré et relu intégralement. Vérifiez le dossier choisi."); }
    }

    @PluginMethod
    public void share(PluginCall call) {
        try {
            String filename = name(call);
            // This route shares encrypted backup files only.
            if (!filename.startsWith("afriki-protege-") || !filename.endsWith(".json")) throw new IllegalArgumentException();
            File folder = new File(getContext().getCacheDir(), "protected_exports");
            if (!folder.exists() && !folder.mkdirs()) throw new IllegalStateException();
            File[] old = folder.listFiles();
            if (old != null) for (File file : old) if (System.currentTimeMillis()-file.lastModified()>86400000L) file.delete();
            File file = new File(folder, filename);
            try (FileOutputStream output = new FileOutputStream(file)) { output.write(bytes(call)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName()+".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime(call));
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(ClipData.newRawUri(filename, uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(Intent.createChooser(send, "Envoyer la sauvegarde protégée"));
                    reply(call, "shared");
                } catch (Exception ex) { call.reject("Le partage est indisponible."); }
            });
        } catch (Exception ex) { call.reject("Impossible de préparer le partage."); }
    }
}
