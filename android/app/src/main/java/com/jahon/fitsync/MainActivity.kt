package com.jahon.fitsync

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit

class MainActivity : ComponentActivity() {

    companion object {
        const val SITE = "https://shoxjoxonurumbayev-ui.github.io/fitness-tracker/"
        const val DAYS = 30L
        const val HC_PACKAGE = "com.google.android.apps.healthdata"
    }

    private val perms = setOf(
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(WeightRecord::class),
    )
    private val exercisePerm = HealthPermission.getReadPermission(ExerciseSessionRecord::class)

    private lateinit var status: TextView
    private var client: HealthConnectClient? = null

    private val requestPerms =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            if (granted.contains(exercisePerm)) lifecycleScope.launch { sync(granted) }
            else say("Нужно разрешить доступ к тренировкам.\nНажми «Синхронизировать» и включи все пункты.")
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(48, 48, 48, 48)
            setBackgroundColor(Color.parseColor("#0f1115"))
        }
        status = TextView(this).apply {
            textSize = 17f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 40)
        }
        val syncBtn = Button(this).apply { text = "Синхронизировать"; setOnClickListener { start() } }
        val openBtn = Button(this).apply { text = "Открыть трекер"; setOnClickListener { openSite("") } }
        root.addView(status); root.addView(syncBtn); root.addView(openBtn)
        setContentView(root)
        start()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        start()
    }

    private fun say(t: String) = runOnUiThread { status.text = t }

    private fun start() {
        when (HealthConnectClient.getSdkStatus(this, HC_PACKAGE)) {
            HealthConnectClient.SDK_UNAVAILABLE -> {
                say("Health Connect недоступен на этом телефоне."); return
            }
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> {
                say("Нужно установить или обновить Health Connect.")
                try {
                    startActivity(Intent(Intent.ACTION_VIEW,
                        Uri.parse("market://details?id=$HC_PACKAGE&url=healthconnect%3A%2F%2Fonboarding")))
                } catch (_: Exception) {}
                return
            }
        }
        val c = HealthConnectClient.getOrCreate(this)
        client = c
        say("Проверяю доступ…")
        lifecycleScope.launch {
            try {
                val granted = c.permissionController.getGrantedPermissions()
                if (granted.containsAll(perms)) sync(granted) else requestPerms.launch(perms)
            } catch (e: Exception) {
                say("Ошибка: ${e.message}")
            }
        }
    }

    private suspend fun sync(granted: Set<String>) {
        val c = client ?: return
        say("Читаю данные с часов…")
        try {
            val end = Instant.now()
            val from = end.minus(DAYS, ChronoUnit.DAYS)
            val zone = ZoneId.systemDefault()
            val out = JSONObject()
            out.put("v", 1)
            out.put("from", from.atZone(zone).toLocalDate().toString())
            out.put("at", end.toEpochMilli())

            val sessions = JSONArray()
            val recs = c.readRecords(
                ReadRecordsRequest(ExerciseSessionRecord::class, TimeRangeFilter.between(from, end))
            ).records
            for (s in recs) {
                val o = JSONObject()
                o.put("d", s.startTime.atZone(zone).toLocalDate().toString())
                o.put("s", s.startTime.toEpochMilli())
                o.put("e", s.endTime.toEpochMilli())
                val (cat, name) = typeName(s.exerciseType)
                o.put("c", cat)
                o.put("n", s.title?.takeIf { it.isNotBlank() } ?: name)
                val range = TimeRangeFilter.between(s.startTime, s.endTime)
                if (granted.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
                    try {
                        val a = c.aggregate(AggregateRequest(setOf(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MAX), range))
                        a[HeartRateRecord.BPM_AVG]?.let { o.put("hr", it) }
                        a[HeartRateRecord.BPM_MAX]?.let { o.put("hx", it) }
                    } catch (_: Exception) {}
                }
                var kcal = 0.0
                if (granted.contains(HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class))) {
                    try {
                        val a = c.aggregate(AggregateRequest(setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL), range))
                        kcal = a[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories ?: 0.0
                    } catch (_: Exception) {}
                }
                if (kcal <= 0 && granted.contains(HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class))) {
                    try {
                        val a = c.aggregate(AggregateRequest(setOf(TotalCaloriesBurnedRecord.ENERGY_TOTAL), range))
                        kcal = a[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories ?: 0.0
                    } catch (_: Exception) {}
                }
                if (kcal > 0) o.put("k", Math.round(kcal))
                sessions.put(o)
            }
            out.put("s", sessions)

            val weights = JSONArray()
            if (granted.contains(HealthPermission.getReadPermission(WeightRecord::class))) {
                try {
                    val byDay = sortedMapOf<String, Double>()
                    c.readRecords(ReadRecordsRequest(WeightRecord::class, TimeRangeFilter.between(from, end)))
                        .records.sortedBy { it.time }
                        .forEach { byDay[it.time.atZone(zone).toLocalDate().toString()] = it.weight.inKilograms }
                    byDay.forEach { (d, kg) -> weights.put(JSONObject().put("d", d).put("kg", Math.round(kg * 10) / 10.0)) }
                } catch (_: Exception) {}
            }
            out.put("w", weights)

            val b64 = Base64.encodeToString(out.toString().toByteArray(Charsets.UTF_8),
                Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            say("Готово: тренировок ${sessions.length()}, взвешиваний ${weights.length()}.\nОткрываю трекер…")
            openSite("#hc=$b64")
            finish()
        } catch (e: Exception) {
            say("Ошибка чтения: ${e.message}")
        }
    }

    private fun openSite(hash: String) {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(SITE + hash)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun typeName(t: Int): Pair<String, String> = when (t) {
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "str" to "Силовая тренировка"
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "str" to "Тяжёлая атлетика"
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS -> "str" to "Упражнения со своим весом"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "cardio" to "Беговая дорожка"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "cardio" to "Бег"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "cardio" to "Велотренажёр"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "cardio" to "Велосипед"
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "cardio" to "Эллипс"
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE -> "cardio" to "Степпер"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "cardio" to "Гребной тренажёр"
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "cardio" to "ВИИТ"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "cardio" to "Бассейн"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walk" to "Ходьба"
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "other" to "Растяжка"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "other" to "Йога"
        else -> "other" to "Тренировка"
    }
}
