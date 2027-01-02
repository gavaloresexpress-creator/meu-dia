package com.meudia.app.blocker

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class NativeBlockEvaluation(
    val isBlocked: Boolean,
    val reasonCode: String,
    val reasonLabel: String,
    val remainingDailySeconds: Int?,
    val remainingSessionSeconds: Int?,
    val cooldownRemainingSeconds: Int?
)

object RuleStorage {
    private const val PREFS_NAME = "meu_dia_blocker_prefs"
    private const val KEY_STATE_JSON = "synced_state_json"
    private const val KEY_USAGE_MAP = "local_usage_map"
    private const val KEY_EMERGENCY_STATE = "local_emergency_state"
    private const val KEY_ANTI_TAMPER = "anti_tamper_enabled"

    private fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getTodayKey(nowMs: Long = System.currentTimeMillis()): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return sdf.format(Date(nowMs))
    }

    fun saveSyncedState(context: Context, jsonStr: String) {
        prefs(context).edit().putString(KEY_STATE_JSON, jsonStr).apply()
    }

    fun getSyncedState(context: Context): JSONObject {
        val raw = prefs(context).getString(KEY_STATE_JSON, null) ?: return JSONObject()
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            JSONObject()
        }
    }

    fun setAntiTamperEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_ANTI_TAMPER, enabled).apply()
    }

    fun isAntiTamperEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_ANTI_TAMPER, false)

    fun getUsageMap(context: Context): JSONObject {
        val raw = prefs(context).getString(KEY_USAGE_MAP, null) ?: return JSONObject()
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            JSONObject()
        }
    }

    fun saveUsageMap(context: Context, map: JSONObject) {
        prefs(context).edit().putString(KEY_USAGE_MAP, map.toString()).apply()
    }

    fun getEmergencyState(context: Context): JSONObject {
        val synced = getSyncedState(context).optJSONObject("emergencyState")
        val localRaw = prefs(context).getString(KEY_EMERGENCY_STATE, null)
        val local = if (localRaw != null) try { JSONObject(localRaw) } catch (_: Exception) { null } else null

        val todayKey = getTodayKey()
        val chosen = when {
            local != null && local.optString("date") == todayKey &&
                (synced == null || local.optInt("usesToday", 0) >= synced.optInt("usesToday", 0)) -> local
            synced != null && synced.optString("date") == todayKey -> synced
            else -> JSONObject().apply {
                put("date", todayKey)
                put("usesToday", 0)
            }
        }
        return chosen
    }

    fun saveEmergencyState(context: Context, state: JSONObject) {
        prefs(context).edit().putString(KEY_EMERGENCY_STATE, state.toString()).apply()
    }

    fun findRuleForPackage(context: Context, packageName: String): JSONObject? {
        val state = getSyncedState(context)
        val rules = state.optJSONArray("rules") ?: return null
        for (i in 0 until rules.length()) {
            val rule = rules.optJSONObject(i) ?: continue
            val platform = rule.optString("platform", "ambos")
            if (platform != "android" && platform != "ambos") continue
            val ids = rule.optJSONObject("identifiers") ?: continue
            val pkg = ids.optString("androidPackage", "")
            if (pkg.isNotBlank() && pkg == packageName) {
                return rule
            }
        }
        return null
    }

    fun hasAnyActiveBlockRule(context: Context): Boolean {
        val state = getSyncedState(context)
        val rules = state.optJSONArray("rules") ?: return false
        for (i in 0 until rules.length()) {
            val rule = rules.optJSONObject(i) ?: continue
            if (rule.optBoolean("enabled", true)) return true
        }
        return false
    }
}
