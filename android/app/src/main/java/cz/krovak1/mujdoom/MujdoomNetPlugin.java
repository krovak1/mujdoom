package cz.krovak1.mujdoom;

import android.content.Context;
import android.net.wifi.WifiManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.java_websocket.WebSocket;
import org.java_websocket.handshake.ClientHandshake;
import org.java_websocket.server.WebSocketServer;
import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Timer;
import java.util.TimerTask;
import java.util.concurrent.ConcurrentHashMap;

/**
 * MUJDOOM multiplayer na Androidu: WebSocket relay (stejný protokol jako electron/relay.js)
 * a ohlašování / hledání her v LAN přes UDP broadcast.
 */
@CapacitorPlugin(name = "MujdoomNet")
public class MujdoomNetPlugin extends Plugin {
    static final int UDP_PORT = 27778;
    static final int MAX = 8;

    private Relay relay;
    private int relayPort = 27777;
    private Timer bcastTimer, discTimer;
    private DatagramSocket bcastSocket, discSocket;
    private Thread discThread;
    private volatile boolean discRunning = false;
    private volatile String info = "{}";
    private WifiManager.MulticastLock lock;
    private final Map<String, JSONObject> hosts = new ConcurrentHashMap<>();

    /* ---------------- relay ---------------- */
    class Relay extends WebSocketServer {
        volatile WebSocket host;
        final Map<Integer, WebSocket> clients = new ConcurrentHashMap<>();

        Relay(int port) {
            super(new InetSocketAddress(port));
            setReuseAddr(true);
            setConnectionLostTimeout(15);
        }

        private void send(WebSocket w, String s) { try { if (w != null && w.isOpen()) w.send(s); } catch (Exception ignored) { } }

        @Override public void onOpen(WebSocket c, ClientHandshake h) { }

        @Override public void onClose(WebSocket c, int code, String reason, boolean remote) {
            Object a = c.getAttachment();
            if (c == host) {
                host = null;
                for (WebSocket w : clients.values()) { send(w, "{\"t\":\"err\",\"e\":\"hostleft\"}"); try { w.close(); } catch (Exception ignored) { } }
                clients.clear();
            } else if (a instanceof Integer) {
                int id = (Integer) a;
                if (clients.get(id) == c) { clients.remove(id); send(host, "{\"t\":\"leave\",\"id\":" + id + "}"); }
            }
        }

        @Override public synchronized void onMessage(WebSocket c, String msg) {
            try {
                Object a = c.getAttachment();
                if (a == null) {
                    JSONObject m = new JSONObject(msg);
                    if (!"hello".equals(m.optString("t"))) return;
                    if ("host".equals(m.optString("role"))) {
                        if (host != null) { send(c, "{\"t\":\"err\",\"e\":\"host\"}"); c.close(); return; }
                        host = c; c.setAttachment("host"); send(c, "{\"t\":\"relay\",\"id\":0}"); return;
                    }
                    if (host == null) { send(c, "{\"t\":\"err\",\"e\":\"nohost\"}"); c.close(); return; }
                    if (clients.size() >= MAX - 1) { send(c, "{\"t\":\"err\",\"e\":\"full\"}"); c.close(); return; }
                    int id = 1; while (clients.containsKey(id)) id++;
                    c.setAttachment(id); clients.put(id, c);
                    send(c, "{\"t\":\"relay\",\"id\":" + id + "}");
                    JSONObject j = new JSONObject();
                    String nm = m.optString("name", "Hráč");
                    j.put("t", "join"); j.put("id", id); j.put("name", nm.length() > 16 ? nm.substring(0, 16) : nm);
                    j.put("ver", m.opt("ver")); j.put("plat", m.opt("plat"));
                    send(host, j.toString());
                    return;
                }
                if (c == host) {
                    JSONObject m = new JSONObject(msg);
                    String t = m.optString("t");
                    if ("to".equals(t)) send(clients.get(m.optInt("id")), m.get("m").toString());
                    else if ("all".equals(t)) {
                        String s = m.get("m").toString(); int ex = m.optInt("ex", -1);
                        for (Map.Entry<Integer, WebSocket> e : clients.entrySet()) if (e.getKey() != ex) send(e.getValue(), s);
                    } else if ("info".equals(t)) info = m.getJSONObject("info").toString();
                    else if ("kick".equals(t)) { WebSocket w = clients.get(m.optInt("id")); if (w != null) w.close(); }
                } else if (host != null) {
                    send(host, "{\"t\":\"c\",\"from\":" + a + ",\"m\":" + msg + "}");
                }
            } catch (Exception ignored) { }
        }

        @Override public void onError(WebSocket c, Exception e) { }
        @Override public void onStart() { }
    }

    private static List<InterfaceAddress> ipv4() {
        List<InterfaceAddress> out = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) if (ia.getAddress() instanceof Inet4Address) out.add(ia);
            }
        } catch (Exception ignored) { }
        return out;
    }

    @PluginMethod
    public void startHost(PluginCall call) {
        try {
            stopRelay();
            relayPort = call.getInt("port", 27777);
            relay = new Relay(relayPort);
            relay.start();
            bcastSocket = new DatagramSocket();
            bcastSocket.setBroadcast(true);
            bcastTimer = new Timer(true);
            bcastTimer.scheduleAtFixedRate(new TimerTask() {
                @Override public void run() {
                    try {
                        if (relay == null || relay.host == null) return;
                        JSONObject j = new JSONObject(info);
                        j.put("port", relayPort); j.put("players", relay.clients.size() + 1); j.put("max", MAX);
                        byte[] data = ("MUJDOOM|" + j).getBytes(StandardCharsets.UTF_8);
                        List<InetAddress> targets = new ArrayList<>();
                        targets.add(InetAddress.getByName("255.255.255.255"));
                        for (InterfaceAddress ia : ipv4()) if (ia.getBroadcast() != null) targets.add(ia.getBroadcast());
                        for (InetAddress t : targets) { try { bcastSocket.send(new DatagramPacket(data, data.length, t, UDP_PORT)); } catch (Exception ignored) { } }
                    } catch (Exception ignored) { }
                }
            }, 500, 1000);
            JSObject r = new JSObject();
            JSArray ips = new JSArray();
            for (InterfaceAddress ia : ipv4()) ips.put(ia.getAddress().getHostAddress());
            r.put("ips", ips); r.put("port", relayPort);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Server nelze spustit: " + e.getMessage());
        }
    }

    private void stopRelay() {
        if (bcastTimer != null) { bcastTimer.cancel(); bcastTimer = null; }
        if (bcastSocket != null) { bcastSocket.close(); bcastSocket = null; }
        if (relay != null) { try { relay.stop(300); } catch (Exception ignored) { } relay = null; }
    }

    @PluginMethod
    public void stopHost(PluginCall call) { stopRelay(); call.resolve(); }

    /* ---------------- hledání her ---------------- */
    @PluginMethod
    public void startDiscovery(PluginCall call) {
        if (discRunning) { call.resolve(); return; }
        try {
            WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) { lock = wm.createMulticastLock("mujdoom"); lock.setReferenceCounted(false); lock.acquire(); }
            discSocket = new DatagramSocket(null);
            discSocket.setReuseAddress(true);
            discSocket.setBroadcast(true);
            discSocket.bind(new InetSocketAddress(UDP_PORT));
            discRunning = true;
            discThread = new Thread(() -> {
                byte[] buf = new byte[2048];
                while (discRunning) {
                    try {
                        DatagramPacket p = new DatagramPacket(buf, buf.length);
                        discSocket.receive(p);
                        String s = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                        if (!s.startsWith("MUJDOOM|")) continue;
                        JSONObject j = new JSONObject(s.substring(8));
                        String ip = p.getAddress().getHostAddress();
                        j.put("ip", ip); j.put("seen", System.currentTimeMillis());
                        hosts.put(ip + ":" + j.optInt("port"), j);
                    } catch (Exception ignored) { }
                }
            });
            discThread.setDaemon(true);
            discThread.start();
            discTimer = new Timer(true);
            discTimer.scheduleAtFixedRate(new TimerTask() {
                @Override public void run() {
                    long now = System.currentTimeMillis();
                    JSArray arr = new JSArray();
                    for (Map.Entry<String, JSONObject> e : hosts.entrySet()) {
                        if (now - e.getValue().optLong("seen") > 3500) { hosts.remove(e.getKey()); continue; }
                        arr.put(e.getValue());
                    }
                    JSObject d = new JSObject(); d.put("hosts", arr);
                    notifyListeners("hosts", d);
                }
            }, 1000, 1000);
            call.resolve();
        } catch (Exception e) {
            call.reject("Hledání her selhalo: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        discRunning = false;
        if (discTimer != null) { discTimer.cancel(); discTimer = null; }
        if (discSocket != null) { discSocket.close(); discSocket = null; }
        if (lock != null && lock.isHeld()) lock.release();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() { stopRelay(); discRunning = false; if (discSocket != null) discSocket.close(); }
}
