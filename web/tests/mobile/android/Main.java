package dev.hanguldroid;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** A bare WebView that only observes the page: it never sets a value or dispatches an event. */
public class Main extends Activity {
    // Installs trusted-input counters once, then returns what the page shows.
    private static final String OBSERVE =
        "(()=>{const q=document.querySelector('#q');if(!q)return null;" +
        "if(!window.__h){const h=window.__h={trusted:0,untrusted:0,composing:0,ended:0,scrolled:false};" +
        "q.addEventListener('input',e=>{e.isTrusted?h.trusted++:h.untrusted++;if(e.isComposing)h.composing++;" +
        "setTimeout(()=>q.scrollIntoView({block:'start'}))},true);" +
        "q.addEventListener('compositionend',e=>{if(e.isTrusted)h.ended++},true)}" +
        "const h=window.__h,hits=[...document.querySelectorAll('#hits .text')].map(n=>({text:n.textContent," +
        "marks:[...n.querySelectorAll('mark')].map(m=>m.textContent)}));" +
        "if(!h.scrolled&&hits.length){q.scrollIntoView({block:'start'});h.scrolled=true}" +
        "const r=q.getBoundingClientRect();" +
        "return JSON.stringify({version:document.querySelector('.release span')?.textContent,value:q.value,focused:document.activeElement===q,hits,trusted:h.trusted," +
        "untrusted:h.untrusted,composing:h.composing,ended:h.ended,inner:innerWidth," +
        "rect:[r.left,r.top,r.width,r.height]})})()";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private String last = "";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient());
        setContentView(web);
        String url = getIntent().getStringExtra("url");
        if (!"https://1uv0cean.github.io/blood-hangul/".equals(url) && !"http://127.0.0.1:8787/".equals(url)) {
            throw new IllegalArgumentException("Unexpected test target");
        }
        web.loadUrl(url);
        handler.post(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript(OBSERVE, new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String json) {
                        int[] at = new int[2];
                        web.getLocationOnScreen(at);
                        String line = at[0] + " " + at[1] + " " + web.getWidth() + " " + json;
                        if (!line.equals(last)) Log.i("HANGUL", last = line);
                    }
                });
                handler.postDelayed(this, 200);
            }
        });
    }
}
