package com.meudia.app.blocker

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

object RuleEvaluator {

    private fun isTaskScheduledForToday(task: JSONObject, cal: Calendar, todayKey: String): Boolean {
        return when (task.optString("recurrence", "diaria")) {
            "diaria" -> true
            "semanal" -> {
                val weekdays = task.optJSONArray("weekdays") ?: return false
                val jsDay = cal.get(Calendar.DAY_OF_WEEK) - 1 // 0=Dom .. 6=Sab
                for (i in 0 until weekdays.length()) {
                    if (weekdays.optInt(i) == jsDay) return true
                }
                false
            }
            else -> task.optString("date") == todayKey
        }
    }

    private fun isTaskCompletedToday(task: JSONObject, todayKey: String): Boolean {
        val completed = task.optJSONArray("completedDates") ?: return false
        for (i in 0 until completed.length()) {
            if (completed.optString(i) == todayKey) return true
        }
        return false
    }

    private fun parseMinutesOfDay(hhmm: String): Int {
        val parts = hhmm.split(":")
        val h = parts.getOrNull(0)?.toIntOrNull() ?: 0
        val m = parts.getOrNull(1)?.toIntOrNull() ?: 0
        return h * 60 + m
    }

    private fun isInsideSchedule(schedule: JSONObject?, cal: Calendar): Boolean {
        if (schedule == null || !schedule.optBoolean("enabled", false)) return false
        val weekdays = schedule.optJSONArray("weekdays")
        val jsDay = cal.get(Calendar.DAY_OF_WEEK) - 1
        if (weekdays != null && weekdays.length() > 0) {
            var match = false
            for (i in 0 until weekdays.length()) {
                if (weekdays.optInt(i) == jsDay) {
                    match = true
                    break
                }
            }
            if (!match) return false
        }

        val currentMinutes = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
        val start = parseMinutesOfDay(schedule.optString("startTime", "00:00"))
        val end = parseMinutesOfDay(schedule.optString("endTime", "00:00"))

        return if (start <= end) {
            currentMinutes in start until end
        } else {
            currentMinutes >= start || currentMinutes < end
        }
    }

    fun evaluate(context: Context, rule: JSONObject, nowMs: Long = System.currentTimeMillis()): NativeBlockEvaluation {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMs }
        val todayKey = RuleStorage.getTodayKey(nowMs)
        val state = RuleStorage.getSyncedState(context)
        val tasks = state.optJSONArray("tasks") ?: JSONArray()
        val usageMap = RuleStorage.getUsageMap(context)
        val ruleId = rule.optString("id")
        val usage = usageMap.optJSONObject(ruleId)
        val sameDayUsage = if (usage != null && usage.optString("date") == todayKey) usage else null
        val emergency = RuleStorage.getEmergencyState(context)

        val quotas = rule.optJSONObject("quotas") ?: JSONObject()
        val dailyLimitMin = if (quotas.isNull("dailyLimitMinutes")) null else quotas.optInt("dailyLimitMinutes")
        val maxSessionMin = if (quotas.isNull("maxSessionMinutes")) null else quotas.optInt("maxSessionMinutes")
        val cooldownMin = if (quotas.isNull("cooldownMinutes")) null else quotas.optInt("cooldownMinutes")

        val dailyLimitSec = dailyLimitMin?.times(60)
        val maxSessionSec = maxSessionMin?.times(60)
        val cooldownSec = cooldownMin?.times(60)

        val activeStartedAt = if (sameDayUsage != null && !sameDayUsage.isNull("activeSessionStartedAt")) {
            sameDayUsage.optLong("activeSessionStartedAt")
        } else null

        val activeSessionSec = if (activeStartedAt != null) {
            ((nowMs - activeStartedAt) / 1000L).toInt().coerceAtLeast(0)
        } else 0

        val totalUsedSec = (sameDayUsage?.optInt("usedTodaySeconds", 0) ?: 0) + activeSessionSec
        val remainingDailySec = dailyLimitSec?.let { (it - totalUsedSec).coerceAtLeast(0) }
        val remainingSessionSec = maxSessionSec?.let { (it - activeSessionSec).coerceAtLeast(0) }

        var cooldownRemainingSec: Int? = null
        if (cooldownSec != null && activeStartedAt == null && sameDayUsage != null && !sameDayUsage.isNull("lastSessionEndedAt")) {
            val lastEnd = sameDayUsage.optLong("lastSessionEndedAt")
            val elapsed = ((nowMs - lastEnd) / 1000L).toInt()
            val rem = cooldownSec - elapsed
            if (rem > 0) cooldownRemainingSec = rem
        }

        if (!rule.optBoolean("enabled", true)) {
            return NativeBlockEvaluation(false, "ALLOWED", "Regra desativada", remainingDailySec, remainingSessionSec, null)
        }

        // Emergência ativa libera temporariamente
        if (!emergency.isNull("activeUnlockUntil")) {
            val unlockUntil = emergency.optLong("activeUnlockUntil", 0L)
            if (unlockUntil > nowMs) {
                val minsLeft = ((unlockUntil - nowMs + 59999L) / 60000L).toInt()
                return NativeBlockEvaluation(false, "EMERGENCY_UNLOCKED", "Emergência ativa ($minsLeft min restantes)", remainingDailySec, remainingSessionSec, null)
            }
        }

        // 1. Tarefas obrigatórias pendentes
        if (rule.optBoolean("requireTasksCompleted", false)) {
            val reqCats = rule.optJSONArray("requiredCategories")
            var pendingCount = 0
            for (i in 0 until tasks.length()) {
                val t = tasks.optJSONObject(i) ?: continue
                if (!t.optBoolean("requiredForUnlock", false)) continue
                if (!isTaskScheduledForToday(t, cal, todayKey)) continue
                if (reqCats != null && reqCats.length() > 0) {
                    val cat = t.optString("category")
                    var catMatch = false
                    for (j in 0 until reqCats.length()) {
                        if (reqCats.optString(j) == cat) {
                            catMatch = true
                            break
                        }
                    }
                    if (!catMatch) continue
                }
                if (!isTaskCompletedToday(t, todayKey)) pendingCount++
            }
            if (pendingCount > 0) {
                return NativeBlockEvaluation(true, "TASKS_PENDING", "$pendingCount tarefa(s) obrigatória(s) pendente(s)", remainingDailySec, remainingSessionSec, cooldownRemainingSec)
            }
        }

        // 2. Horário bloqueado
        val schedule = rule.optJSONObject("blockedSchedule")
        if (isInsideSchedule(schedule, cal)) {
            val start = schedule?.optString("startTime", "") ?: ""
            val end = schedule?.optString("endTime", "") ?: ""
            return NativeBlockEvaluation(true, "SCHEDULE_BLOCKED", "Horário bloqueado ($start–$end)", remainingDailySec, remainingSessionSec, cooldownRemainingSec)
        }

        // 3. Limite diário
        if (remainingDailySec != null && remainingDailySec <= 0) {
            return NativeBlockEvaluation(true, "DAILY_LIMIT_REACHED", "Limite diário de $dailyLimitMin min atingido", 0, remainingSessionSec, cooldownRemainingSec)
        }

        // 4. Sessão contínua máxima
        if (activeStartedAt != null && remainingSessionSec != null && remainingSessionSec <= 0) {
            return NativeBlockEvaluation(true, "SESSION_LIMIT_REACHED", "Limite de $maxSessionMin min seguidos atingido", remainingDailySec, 0, cooldownRemainingSec)
        }

        // 5. Intervalo obrigatório
        if (cooldownRemainingSec != null && cooldownRemainingSec > 0) {
            val mins = (cooldownRemainingSec + 59) / 60
            return NativeBlockEvaluation(true, "COOLDOWN_ACTIVE", "Em intervalo obrigatório ($mins min restantes)", remainingDailySec, remainingSessionSec, cooldownRemainingSec)
        }

        return NativeBlockEvaluation(false, "ALLOWED", "Uso permitido", remainingDailySec, remainingSessionSec, null)
    }
}
