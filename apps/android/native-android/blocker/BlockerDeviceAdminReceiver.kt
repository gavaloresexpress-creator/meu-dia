package com.meudia.app.blocker

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

class BlockerDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        return "A proteção anti-burla do Meu Dia está ativa para evitar procrastinação."
    }
}
