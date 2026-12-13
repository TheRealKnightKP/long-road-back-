package com.franco.longroadback;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Home-screen widget: today's three checkpoints, streak, belt and boss HP. */
public class LongRoadWidget extends AppWidgetProvider {
    static final String PREFS = "lrb_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) update(ctx, mgr, id);
    }

    public static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, LongRoadWidget.class));
        for (int id : ids) update(ctx, mgr, id);
    }

    private static int minutes(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) {
            return 0;
        }
    }

    static void update(Context ctx, AppWidgetManager mgr, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.lrb_widget);
        int[] rows = {R.id.w_cp1, R.id.w_cp2, R.id.w_cp3};
        String raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("data", null);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        Calendar cal = Calendar.getInstance();
        int nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        try {
            JSONObject o = raw == null ? null : new JSONObject(raw);
            if (o == null || !today.equals(o.optString("date"))) {
                v.setTextViewText(R.id.w_title, "Long Road Back");
                v.setTextViewText(R.id.w_sub, o == null ? "Open the app to sync" : "New day. Open the app to sync");
                for (int r : rows) v.setTextViewText(r, "");
                v.setTextViewText(R.id.w_boss, "");
                v.setProgressBar(R.id.w_bar, 100, 0, false);
            } else {
                v.setTextViewText(R.id.w_title, "Day " + o.optInt("day") + "  🔥 " + o.optInt("streak"));
                v.setTextViewText(R.id.w_sub, o.optString("belt") + " belt  ·  " + o.optInt("xp") + " XP  ·  " + o.optInt("shields") + " shield");
                JSONArray cps = o.optJSONArray("cps");
                for (int i = 0; i < 3; i++) {
                    JSONObject c = cps != null ? cps.optJSONObject(i) : null;
                    String t = c != null ? c.optString("t") : "";
                    String s = c != null ? c.optString("s") : "skip";
                    String text;
                    int color;
                    if ("done".equals(s)) { text = "✓  " + t + "  done"; color = Color.parseColor("#3DD68C"); }
                    else if ("skip".equals(s)) { text = "–  " + t + "  skipped"; color = Color.parseColor("#9A99AB"); }
                    else if (nowMin > minutes(t) + 45) { text = "!  " + t + "  overdue"; color = Color.parseColor("#E5484D"); }
                    else if (nowMin >= minutes(t)) { text = "●  " + t + "  open now"; color = Color.parseColor("#D4AF37"); }
                    else { text = "○  " + t + "  upcoming"; color = Color.parseColor("#ECEBF2"); }
                    v.setTextViewText(rows[i], text);
                    v.setTextColor(rows[i], color);
                }
                JSONObject b = o.optJSONObject("boss");
                int pct = b != null ? b.optInt("pct") : 0;
                v.setTextViewText(R.id.w_boss, (b != null ? b.optString("name") : "") + "  " + pct + "% HP");
                v.setProgressBar(R.id.w_bar, 100, pct, false);
            }
        } catch (Exception e) {
            v.setTextViewText(R.id.w_title, "Long Road Back");
            v.setTextViewText(R.id.w_sub, "Open the app to sync");
        }
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        mgr.updateAppWidget(id, v);
    }
}
