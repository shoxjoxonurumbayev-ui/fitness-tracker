package com.jahon.fitsync

import android.graphics.Color
import android.os.Bundle
import android.widget.TextView
import androidx.activity.ComponentActivity

class PrivacyActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply {
            setPadding(48, 64, 48, 48)
            textSize = 16f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#0f1115"))
            text = "Зачем нужен доступ\n\n" +
                "Приложение только читает тренировки, пульс, калории и вес за последние 30 дней " +
                "и передаёт их в ваш фитнес-трекер, чтобы показать их в истории тренировок и в графике веса.\n\n" +
                "Данные никуда больше не отправляются и ничего не записывается в Samsung Health."
        })
    }
}
