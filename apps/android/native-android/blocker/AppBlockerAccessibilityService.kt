package com.meudia.app.blocker

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import org.json.JSONObject

class AppBlockerAccessibilityService : AccessibilityService() {

    private val handler = Handler(Looper.getMainLooper())
    private var currentForegroundPkg: String? = null
    private var activeRuleId: String? = null
    private var lastOverlayShownMs: Long = 0L

    private val ticker = object : Runnable {
        override fun run() {
            val pkg = currentForegroundPkg
            val ruleId = activeRuleId
            if (pkg != null && ruleId != null) {
                val rule = RuleStorage.findRuleForPackage(this@AppBlockerAccessibilityService, pkg)
                if (rule != null) {
                    val eval = RuleEvaluator.evaluate(this@AppBlockerAccessibilityService, rule)
                    if (eval.isBlocked) {
                        endActiveSession(ruleId)
                        showBlockOverlay(rule.optString("name", pkg), eval.reasonLabel)
                    } else {
                        handler.postDelayed(this, 1000L)
                        return
                    }
                }
            }
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return

        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) return
        if (pkg == "com.android.systemui") return

        // Anti-burla: bloqueia acesso às Configurações se proteção estiver ativa
        if (pkg == "com.android.settings" &&
            RuleStorage.isAntiTamperEnabled(this) &&
            RuleStorage.hasAnyActiveBlockRule(this)
        ) {
            showBlockOverlay("Configurações", "Proteção anti-burla ativa enquanto há bloqueios configurados.")
            return
        }

        // Saiu de um app monitorado -> encerra sessão e inicia intervalo (cooldown)
        if (pkg != currentForegroundPkg && activeRuleId != null) {
            endActiveSession(activeRuleId!!)
        }

        currentForegroundPkg = pkg
        val rule = RuleStorage.findRuleForPackage(this, pkg) ?: return

        val eval = RuleEvaluator.evaluate(this, rule)
        if (eval.isBlocked) {
            showBlockOverlay(rule.optString("name", pkg), eval.reasonLabel)
            return
        }

        // Uso permitido -> inicia sessão contínua para contar tempo máximo e limite diário
        val ruleId = rule.optString("id")
        startActiveSession(ruleId)
        handler.removeCallbacks(ticker)
        handler.postDelayed(ticker, 1000L)
    }

    private fun startActiveSession(ruleId: String) {
        val now = System.currentTimeMillis()
        val todayKey = RuleStorage.getTodayKey(now)
        val usageMap = RuleStorage.getUsageMap(this)
        val existing = usageMap.optJSONObject(ruleId)
        val baseSeconds = if (existing != null && existing.optString("date") == todayKey) {
            existing.optInt("usedTodaySeconds", 0)
        } else 0

        if (existing != null && existing.optString("date") == todayKey && !existing.isNull("activeSessionStartedAt")) {
            activeRuleId = ruleId
            return
        }

        val updated = JSONObject().apply {
            put("ruleId", ruleId)
            put("date", todayKey)
            put("usedTodaySeconds", baseSeconds)
            put("activeSessionStartedAt", now)
            if (existing != null && !existing.isNull("lastSessionEndedAt")) {
                put("lastSessionEndedAt", existing.optLong("lastSessionEndedAt"))
            }
        }
        usageMap.put(ruleId, updated)
        RuleStorage.saveUsageMap(this, usageMap)
        activeRuleId = ruleId
    }

    private fun endActiveSession(ruleId: String) {
        handler.removeCallbacks(ticker)
        val now = System.currentTimeMillis()
        val todayKey = RuleStorage.getTodayKey(now)
        val usageMap = RuleStorage.getUsageMap(this)
        val existing = usageMap.optJSONObject(ruleId) ?: return
        if (existing.optString("date") != todayKey || existing.isNull("activeSessionStartedAt")) {
            activeRuleId = null
            return
        }

        val startedAt = existing.optLong("activeSessionStartedAt", now)
        val elapsedSec = ((now - startedAt) / 1000L).toInt().coerceAtLeast(1)
        val updated = JSONObject().apply {
            put("ruleId", ruleId)
            put("date", todayKey)
            put("usedTodaySeconds", existing.optInt("usedTodaySeconds", 0) + elapsedSec)
            put("activeSessionStartedAt", JSONObject.NULL)
            put("lastSessionEndedAt", now)
        }
        usageMap.put(ruleId, updated)
        RuleStorage.saveUsageMap(this, usageMap)
        activeRuleId = null
    }

    private fun showBlockOverlay(appName: String, reason: String) {
        val now = System.currentTimeMillis()
        if (now - lastOverlayShownMs < 700L) return
        lastOverlayShownMs = now

        val intent = Intent(this, BlockOverlayActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("appName", appName)
            putExtra("reason", reason)
        }
        startActivity(intent)
    }

    override fun onInterrupt() {
        handler.removeCallbacks(ticker)
    }

    override fun onDestroy() {
        handler.removeCallbacks(ticker)
        super.onDestroy()
    }
}
