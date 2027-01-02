package com.meudia.app.blocker

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.os.CountDownTimer
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

class BlockOverlayActivity : Activity() {
    private var timer: CountDownTimer? = null
    private lateinit var timerText: TextView
    private lateinit var emergencyBtn: Button
    private lateinit var statusText: TextView
    private var isCountingDown = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val appName = intent.getStringExtra("appName") ?: "Aplicativo"
        val reason = intent.getStringExtra("reason") ?: "Bloqueado pelo Meu Dia"

        val state = RuleStorage.getSyncedState(this)
        val emCfg = state.optJSONObject("emergencyConfig") ?: JSONObject()
        val countdownMin = emCfg.optInt("countdownMinutes", 5).coerceAtLeast(1)
        val dailyLimit = emCfg.optInt("dailyLimit", 1).coerceAtLeast(1)
        val grantMin = emCfg.optInt("grantDurationMinutes", 10).coerceAtLeast(1)

        val emState = RuleStorage.getEmergencyState(this)
        val usesToday = emState.optInt("usesToday", 0)
        val alreadyUsed = usesToday >= dailyLimit

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#0B0F17"))
            setPadding(64, 64, 64, 64)
        }

        val title = TextView(this).apply {
            text = "$appName Bloqueado"
            textSize = 24f
            setTextColor(Color.parseColor("#F1F5F9"))
            gravity = Gravity.CENTER
        }

        val reasonView = TextView(this).apply {
            text = reason
            textSize = 16f
            setTextColor(Color.parseColor("#FCA5A5"))
            gravity = Gravity.CENTER
            setPadding(0, 24, 0, 36)
        }

        statusText = TextView(this).apply {
            text = if (alreadyUsed) {
                "Cota de emergência de hoje ($dailyLimit/dia) já foi utilizada."
            } else {
                "Emergência disponível: $usesToday/$dailyLimit hoje.\nExige espera de $countdownMin min sem sair desta tela."
            }
            textSize = 14f
            setTextColor(Color.parseColor("#94A3B8"))
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 28)
        }

        timerText = TextView(this).apply {
            text = String.format("%02d:00", countdownMin)
            textSize = 44f
            setTextColor(Color.parseColor("#FBBF24"))
            gravity = Gravity.CENTER
            visibility = View.GONE
            setPadding(0, 12, 0, 28)
        }

        val backBtn = Button(this).apply {
            text = "Voltar para o Meu Dia"
            setBackgroundColor(Color.parseColor("#6366F1"))
            setTextColor(Color.WHITE)
            setOnClickListener {
                val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    startActivity(launchIntent)
                }
                finish()
            }
        }

        emergencyBtn = Button(this).apply {
            text = "Emergência ($countdownMin min)"
            setBackgroundColor(Color.parseColor("#33181B"))
            setTextColor(Color.parseColor("#FCA5A5"))
            isEnabled = !alreadyUsed
            setOnClickListener {
                if (!isCountingDown && !alreadyUsed) {
                    startEmergencyCountdown(countdownMin, grantMin)
                }
            }
        }

        val spacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(1, 28)
        }

        root.addView(title)
        root.addView(reasonView)
        root.addView(statusText)
        root.addView(timerText)
        root.addView(backBtn)
        root.addView(spacer)
        root.addView(emergencyBtn)

        setContentView(root)
    }

    private fun startEmergencyCountdown(countdownMin: Int, grantMin: Int) {
        isCountingDown = true
        emergencyBtn.isEnabled = false
        timerText.visibility = View.VISIBLE
        statusText.text = "Aguarde sem sair desta tela para liberar por $grantMin min..."

        timer = object : CountDownTimer(countdownMin * 60_000L, 1000L) {
            override fun onTick(millisUntilFinished: Long) {
                val totalSec = (millisUntilFinished / 1000L).toInt()
                val m = totalSec / 60
                val s = totalSec % 60
                timerText.text = String.format("%02d:%02d", m, s)
            }

            override fun onFinish() {
                val now = System.currentTimeMillis()
                val todayKey = RuleStorage.getTodayKey(now)
                val prev = RuleStorage.getEmergencyState(this@BlockOverlayActivity)
                val prevUses = if (prev.optString("date") == todayKey) prev.optInt("usesToday", 0) else 0

                val next = JSONObject().apply {
                    put("date", todayKey)
                    put("usesToday", prevUses + 1)
                    put("activeUnlockUntil", now + grantMin * 60_000L)
                }
                RuleStorage.saveEmergencyState(this@BlockOverlayActivity, next)
                finish()
            }
        }.start()
    }

    override fun onPause() {
        super.onPause()
        // Se sair da tela durante a contagem regressiva, zera o timer (anti-burla)
        if (isCountingDown) {
            timer?.cancel()
            isCountingDown = false
            finish()
        }
    }

    override fun onDestroy() {
        timer?.cancel()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val homeIntent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        startActivity(homeIntent)
        finish()
    }
}
