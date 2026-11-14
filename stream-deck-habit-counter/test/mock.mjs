// Simulates the Stream Deck app + the Google Apps Script endpoint, then drives the plugin.
import { WebSocketServer } from "ws";
import http from "node:http";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const rows = [];
const sheet = http.createServer((req, res) => {
	let b = ""; req.on("data", (c) => (b += c));
	req.on("end", () => { rows.push(JSON.parse(b)); res.setHeader("content-type", "application/json"); res.end('{"ok":true}'); });
}).listen(18999);

const wss = new WebSocketServer({ port: 18998 });
const out = [];
let sock;
const ctx = "CTX1";
let settings = {};
let globals = { webAppUrl: "http://127.0.0.1:18999/exec" };
const ev = (event, payload = {}) => sock.send(JSON.stringify({ event, action: "com.grth.habit-counter.streak", context: ctx, device: "DEV", payload: { settings, coordinates: { column: 0, row: 0 }, controller: "Keypad", isInMultiAction: false, ...payload } }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

wss.on("connection", (s) => {
	sock = s;
	s.on("message", (m) => {
		const msg = JSON.parse(m);
		out.push(msg);
		if (msg.event === "setSettings") settings = msg.payload;
		if (msg.event === "setGlobalSettings") globals = msg.payload;
		if (msg.event === "getGlobalSettings") s.send(JSON.stringify({ event: "didReceiveGlobalSettings", payload: { settings: globals } }));
		if (msg.event === "getSettings") s.send(JSON.stringify({ event: "didReceiveSettings", action: "com.grth.habit-counter.streak", context: ctx, device: "DEV", payload: { settings, coordinates: { column: 0, row: 0 }, isInMultiAction: false, controller: "Keypad" } }));
	});
});

const info = { application: { font: "", language: "en", platform: "mac", platformVersion: "14", version: "7.1.0" }, plugin: { uuid: "com.grth.habit-counter", version: "1.0.0" }, devicePixelRatio: 2, colors: {}, devices: [{ id: "DEV", name: "SD", size: { columns: 5, rows: 3 }, type: 0 }] };
const child = spawn("node", ["bin/plugin.js", "-port", "18998", "-pluginUUID", "PLUGIN", "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)], { cwd: "com.grth.habit-counter.sdPlugin", stdio: "inherit" });

await wait(1500);
ev("willAppear"); await wait(500);
console.log("after appear settings:", settings);
// Pretend we quit 12 days ago.
const d = new Date(Date.now() - 12 * 86400000);
settings = { ...settings, startDate: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` };
ev("didReceiveSettings"); await wait(300);
const img = out.filter((m) => m.event === "setImage").pop();
writeFileSync("test/key-day12.svg", decodeURIComponent(img.payload.image.split(",")[1]));
// Tap
ev("keyDown"); await wait(200); ev("keyUp"); await wait(500);
// Hold 2.5s
ev("keyDown"); await wait(2500); ev("keyUp"); await wait(500);
console.log("after reset settings:", settings);
console.log("sheet rows:", rows.map((r) => `${r.event} day=${r.day} prev=${r.previousStreak} best=${r.best}`));
console.log("queue left:", globals.queue?.length);
writeFileSync("test/key-day0.svg", decodeURIComponent(out.filter((m) => m.event === "setImage").pop().payload.image.split(",")[1]));
child.kill(); wss.close(); sheet.close(); process.exit(0);
