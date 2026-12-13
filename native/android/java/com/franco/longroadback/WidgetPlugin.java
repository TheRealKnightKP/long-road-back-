package com.franco.longroadback;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Receives a JSON summary from the web app and refreshes the home-screen widget. */
@CapacitorPlugin(name = "LongRoadWidget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void setData(PluginCall call) {
        String json = call.getString("json", "{}");
        Context c = getContext();
        c.getSharedPreferences(LongRoadWidget.PREFS, Context.MODE_PRIVATE).edit().putString("data", json).apply();
        LongRoadWidget.refreshAll(c);
        call.resolve();
    }
}
