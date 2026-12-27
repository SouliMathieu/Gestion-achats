package io.ionic.starter;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Writes verified copies into a user-selected shared Documents provider. */
@CapacitorPlugin(name = "ExternalBackup")
public class ExternalBackupPlugin extends Plugin {
    private static final int ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final long MAX_BYTES = 50L * 1024 * 1024;

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences("external_backup", 0);
    }

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    private Uri selectedFolder() {
        String saved = preferences().getString("folder", null);
        if (saved == null) return null;
        Uri uri = Uri.parse(saved);
        for (UriPermission permission : resolver().getPersistedUriPermissions()) {
            if (uri.equals(permission.getUri()) && permission.isReadPermission() && permission.isWritePermission()) return uri;
        }
        return null;
    }

    private String displayName(Uri uri, String fallback) {
        try (Cursor cursor = resolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(0);
                if (name != null && !name.isEmpty()) return name;
            }
        } catch (RuntimeException ignored) { }
        return fallback;
    }

    private JSObject status() {
        Uri folder = selectedFolder();
        SharedPreferences prefs = preferences();
        JSObject result = new JSObject();
        result.put("configured", folder != null);
        result.put("folder", folder == null ? "" : prefs.getString("folderLabel", ""));
        result.put("lastSavedAt", folder == null ? "" : prefs.getString("lastSavedAt", ""));
        result.put("lastFile", folder == null ? "" : prefs.getString("lastFile", ""));
        result.put("lastDataHash", folder == null ? "" : prefs.getString("lastDataHash", ""));
        result.put("lastRecords", folder == null ? 0 : prefs.getInt("lastRecords", 0));
        result.put("lastError", prefs.getString("lastError", ""));
        // A deleted or moved file must not continue to be advertised as verified.
        String file = prefs.getString("lastUri", "");
        if (folder != null && !file.isEmpty()) {
            try (Cursor cursor = resolver().query(Uri.parse(file), new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (cursor == null || !cursor.moveToFirst()) throw new IllegalStateException();
            } catch (RuntimeException ex) {
                result.put("lastSavedAt", "");
                result.put("lastFile", "");
                result.put("lastDataHash", "");
                result.put("lastRecords", 0);
                result.put("lastError", "La dernière copie externe n’est plus accessible.");
            }
        }
        return result;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void chooseFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(call, intent, "folderSelected");
    }

    @ActivityCallback
    private void folderSelected(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject reply = status();
            reply.put("cancelled", true);
            call.resolve(reply);
            return;
        }
        Uri folder = data.getData();
        try {
            int granted = data.getFlags() & ACCESS;
            if (granted != ACCESS) throw new IllegalStateException("Accès en lecture et écriture nécessaire.");
            resolver().takePersistableUriPermission(folder, granted);
            Uri root = DocumentsContract.buildDocumentUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder));
            String label = displayName(root, "Dossier choisi");
            preferences().edit().clear().putString("folder", folder.toString())
                .putString("folderLabel", label).apply();
            JSObject reply = status();
            reply.put("cancelled", false);
            call.resolve(reply);
        } catch (Exception ex) {
            call.reject("Impossible d’autoriser ce dossier. Choisissez un dossier dans Documents.");
        }
    }

    @PluginMethod
    public void disable(PluginCall call) {
        Uri folder = selectedFolder();
        preferences().edit().clear().apply();
        if (folder != null) {
            try { resolver().releasePersistableUriPermission(folder, ACCESS); }
            catch (RuntimeException ignored) { }
        }
        // The shared files themselves are deliberately never deleted.
        call.resolve(status());
    }

    @PluginMethod
    public void writeBackup(PluginCall call) {
        String filename = call.getString("filename");
        String content = call.getString("content");
        String dataHash = call.getString("dataHash");
        String createdAt = call.getString("createdAt");
        Integer records = call.getInt("records");
        Uri folder = selectedFolder();
        if (folder == null) {
            call.reject("Dossier de sauvegarde externe non autorisé.");
            return;
        }
        if (filename == null || !filename.matches("afriki-achats-backup-[0-9TZ-]+\\.json") ||
            content == null || content.length() > MAX_BYTES || dataHash == null || createdAt == null || records == null || records < 0) {
            call.reject("Paramètres de sauvegarde invalides.");
            return;
        }
        Uri file = null;
        try {
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_BYTES) throw new IllegalArgumentException("Sauvegarde trop volumineuse.");
            byte[] expected = MessageDigest.getInstance("SHA-256").digest(bytes);
            Uri root = DocumentsContract.buildDocumentUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder));
            file = DocumentsContract.createDocument(resolver(), root, "application/json", filename);
            if (file == null) throw new IllegalStateException("Création du fichier impossible.");
            // createDocument always creates a new document; no existing backup is overwritten.
            try (OutputStream out = resolver().openOutputStream(file, "w")) {
                if (out == null) throw new IllegalStateException("Écriture impossible.");
                out.write(bytes);
                out.flush();
            }
            MessageDigest actual = MessageDigest.getInstance("SHA-256");
            long count = 0;
            byte[] buffer = new byte[8192];
            try (InputStream in = resolver().openInputStream(file)) {
                if (in == null) throw new IllegalStateException("Relecture impossible.");
                int n;
                while ((n = in.read(buffer)) != -1) {
                    count += n;
                    if (count > bytes.length) throw new IllegalStateException("Longueur incorrecte.");
                    actual.update(buffer, 0, n);
                }
            }
            if (count != bytes.length || !MessageDigest.isEqual(expected, actual.digest())) {
                throw new IllegalStateException("La copie relue ne correspond pas aux données.");
            }
            String savedName = displayName(file, filename);
            preferences().edit().putString("lastSavedAt", createdAt).putString("lastFile", savedName)
                .putString("lastUri", file.toString()).putString("lastDataHash", dataHash).putInt("lastRecords", records)
                .remove("lastError").apply();
            call.resolve(status());
        } catch (Exception ex) {
            // Only the just-created, unverified document may be removed.
            if (file != null) {
                try { DocumentsContract.deleteDocument(resolver(), file); } catch (Exception ignored) { }
            }
            String message = "Échec de la sauvegarde externe : aucun nouveau fichier vérifié. Vérifiez le dossier, l’espace disponible et les autorisations.";
            preferences().edit().putString("lastError", message).apply();
            call.reject(message);
        }
    }
}
