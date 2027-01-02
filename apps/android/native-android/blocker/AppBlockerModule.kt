package com.meudia.app.blocker

import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.text.TextUtils
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AppBlockerModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "AppBlockerModule"

    @ReactMethod
    fun syncStateToNative(stateJson: String, promise: Promise) {
        try {
            RuleStorage.saveSyncedState(reactContext, stateJson)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SYNC_ERR", e.message)
        }
    }

    @ReactMethod
    fun setAntiTamperEnabled(enabled: Boolean, promise: Promise) {
        RuleStorage.setAntiTamperEnabled(reactContext, enabled)
        promise.resolve(true)
    }

    @ReactMethod
    fun getLocalUsageAndEmergency(promise: Promise) {
        try {
            val res = Arguments.createMap().apply {
                putString("usageMapJson", RuleStorage.getUsageMap(reactContext).toString())
                putString("emergencyStateJson", RuleStorage.getEmergencyState(reactContext).toString())
                putBoolean("antiTamper", RuleStorage.isAntiTamperEnabled(reactContext))
            }
            promise.resolve(res)
        } catch (e: Exception) {
            promise.reject("READ_ERR", e.message)
        }
    }

    @ReactMethod
    fun getPermissionStatus(promise: Promise) {
        val status = Arguments.createMap().apply {
            putBoolean("accessibility", isAccessibilityEnabled())
            putBoolean("overlay", Settings.canDrawOverlays(reactContext))
            putBoolean("usageStats", hasUsageStatsPermission())
            putBoolean("deviceAdmin", isDeviceAdminActive())
        }
        promise.resolve(status)
    }

    @ReactMethod
    fun openAccessibilitySettings() {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
    }

    @ReactMethod
    fun openOverlaySettings() {
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:${reactContext.packageName}")
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
    }

    @ReactMethod
    fun openUsageAccessSettings() {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
    }

    @ReactMethod
    fun requestDeviceAdmin() {
        val component = ComponentName(reactContext, BlockerDeviceAdminReceiver::class.java)
        val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, component)
            putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Impede a desinstalação do Meu Dia durante períodos de bloqueio."
            )
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
    }

    @ReactMethod
    fun getInstalledApps(promise: Promise) {
        try {
            val pm = reactContext.packageManager
            val apps = pm.getInstalledApplications(PackageManager.GET_META_DATA)
            val arr = Arguments.createArray()
            val list = apps
                .filter { (it.flags and ApplicationInfo.FLAG_SYSTEM) == 0 && it.packageName != reactContext.packageName }
                .map { app ->
                    val label = pm.getApplicationLabel(app).toString()
                    Pair(label, app.packageName)
                }
                .sortedBy { it.first.lowercase() }

            for ((label, pkg) in list) {
                val item = Arguments.createMap().apply {
                    putString("name", label)
                    putString("packageName", pkg)
                }
                arr.pushMap(item)
            }
            promise.resolve(arr)
        } catch (e: Exception) {
            promise.reject("APPS_ERR", e.message)
        }
    }

    private fun isAccessibilityEnabled(): Boolean {
        val expected = "${reactContext.packageName}/${AppBlockerAccessibilityService::class.java.name}"
        val enabledServices = Settings.Secure.getString(
            reactContext.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        val splitter = TextUtils.SimpleStringSplitter(':')
        splitter.setString(enabledServices)
        while (splitter.hasNext()) {
            if (splitter.next().equals(expected, ignoreCase = true)) return true
        }
        return false
    }

    private fun hasUsageStatsPermission(): Boolean {
        val appOps = reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactContext.packageName)
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactContext.packageName)
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun isDeviceAdminActive(): Boolean {
        val dpm = reactContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val component = ComponentName(reactContext, BlockerDeviceAdminReceiver::class.java)
        return dpm.isAdminActive(component)
    }
}
