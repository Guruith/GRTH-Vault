// Habit Streak Counter — Stream Deck plugin
//   Tap  = check in (logged to Google Sheets)
//   Hold = reset to Day 0 (logged to Google Sheets)
// The day count is worked out from the start date, so it counts up by itself
// every midnight even if you never touch the button.
import streamDeck, { SingletonAction } from "@elgato/streamdeck";

const ACTION_UUID = "com.grth.habit-counter.streak";
const DAY_MS = 86_400_000;

// ---------- date helpers (all local time) ----------
const pad = (n) => String(n).padStart(2, "0");
export function todayStr(d = new Date()) {
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parseLocal(str) {
	const [y, m, d] = String(str).split("-").map(Number);
	return new Date(y, (m || 1) - 1, d || 1);
}
export function daysSince(startDate, now = new Date()) {
	if (!startDate) return 0;
	const start = parseLocal(startDate);
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	// Math.round absorbs the 23h/25h days caused by daylight-saving changes.
	return Math.max(0, Math.round((today - start) / DAY_MS));
}

// ---------- key image ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function colorFor(day) {
	if (day === 0) return "#8a8f98"; // fresh start
	if (day < 7) return "#4f9dff"; // first week
	if (day < 30) return "#2ec27e"; // first month
	if (day < 90) return "#f5c211"; // 1–3 months
	return "#c061cb"; // 90+ days
}

export function renderKey({ habit, day, best, flash }) {
	const color = flash === "reset" ? "#e5534b" : colorFor(day);
	const num = String(day);
	const size = num.length <= 2 ? 64 : num.length === 3 ? 52 : 40;
	const label = flash === "ok" ? "✓ LOGGED" : flash === "reset" ? "RESET" : flash === "hold" ? "KEEP HOLDING" : `DAY${day === 1 ? "" : "S"}`;
	const name = esc((habit || "Habit").slice(0, 14));
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
<rect width="144" height="144" rx="18" fill="#15171c"/>
<rect x="6" y="6" width="132" height="132" rx="14" fill="none" stroke="${color}" stroke-width="4"/>
<text x="72" y="32" font-family="Helvetica, Arial, sans-serif" font-size="17" font-weight="700" fill="#e6e6e6" text-anchor="middle">${name}</text>
<text x="72" y="${86 + (64 - size) / 3}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="800" fill="${color}" text-anchor="middle">${num}</text>
<text x="72" y="108" font-family="Helvetica, Arial, sans-serif" font-size="14" font-weight="700" fill="${color}" text-anchor="middle" letter-spacing="1">${label}</text>
<text x="72" y="128" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#8a8f98" text-anchor="middle">best ${best}</text>
</svg>`;
	return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

// ---------- Google Sheets logging (with offline queue) ----------
let globals = { webAppUrl: "", queue: [] };

async function saveGlobals() {
	await streamDeck.settings.setGlobalSettings(globals);
}

async function post(row) {
	if (!globals.webAppUrl) throw new Error("No Google Sheets web app URL set");
	const res = await fetch(globals.webAppUrl, {
		method: "POST",
		// text/plain avoids a CORS preflight, which Apps Script does not answer.
		headers: { "Content-Type": "text/plain;charset=utf-8" },
		body: JSON.stringify(row),
		redirect: "follow",
	});
	if (!res.ok) throw new Error(`Sheets returned HTTP ${res.status}`);
	const text = await res.text();
	if (!text.includes('"ok":true')) throw new Error(`Unexpected reply: ${text.slice(0, 200)}`);
}

let flushing = false;
async function flushQueue() {
	if (flushing || !globals.webAppUrl || !globals.queue?.length) return;
	flushing = true;
	try {
		while (globals.queue.length) {
			await post(globals.queue[0]);
			globals.queue.shift();
			await saveGlobals();
		}
	} catch (err) {
		streamDeck.logger.warn(`Queue flush paused: ${err.message}`);
	} finally {
		flushing = false;
	}
}

async function logEvent(row) {
	const full = {
		timestamp: new Date().toISOString(),
		localDate: todayStr(),
		localTime: new Date().toLocaleTimeString(),
		...row,
	};
	globals.queue = globals.queue || [];
	globals.queue.push(full); // queued first so nothing is lost if the PC is offline
	await saveGlobals();
	await flushQueue();
}

// ---------- the action ----------
class HabitStreak extends SingletonAction {
	manifestId = ACTION_UUID;
	held = new Map(); // action id -> { timer, didReset }
	lastDay = new Map(); // action id -> last rendered day (to spot midnight roll-over)

	async ensureDefaults(action, settings) {
		const isNew = !settings.startDate;
		const filled = { habit: "Nicotine", best: 0, holdSeconds: 2, startDate: todayStr(), ...settings };
		if (JSON.stringify(filled) !== JSON.stringify(settings)) await action.setSettings(filled);
		if (isNew) await logEvent({ habit: filled.habit, event: "start", day: 0, previousStreak: "", best: filled.best });
		return filled;
	}

	async draw(action, settings, flash) {
		const day = daysSince(settings.startDate);
		const best = Math.max(Number(settings.best) || 0, day);
		this.lastDay.set(action.id, day);
		if (action.isKey()) {
			await action.setImage(renderKey({ habit: settings.habit, day, best, flash }));
		}
	}

	async onWillAppear(ev) {
		const settings = await this.ensureDefaults(ev.action, ev.payload.settings);
		await this.draw(ev.action, settings);
	}

	onWillDisappear(ev) {
		const h = this.held.get(ev.action.id);
		if (h) clearTimeout(h.timer);
		this.held.delete(ev.action.id);
	}

	async onDidReceiveSettings(ev) {
		await this.draw(ev.action, ev.payload.settings);
	}

	onKeyDown(ev) {
		const action = ev.action;
		const holdMs = (Number(ev.payload.settings.holdSeconds) || 2) * 1000;
		const state = { didReset: false, timer: null };
		// Halfway through the hold, warn that a reset is coming.
		const warn = setTimeout(() => this.draw(action, ev.payload.settings, "hold"), holdMs / 2);
		state.timer = setTimeout(async () => {
			clearTimeout(warn);
			state.didReset = true;
			await this.reset(action);
		}, holdMs);
		state.warn = warn;
		this.held.set(action.id, state);
	}

	async onKeyUp(ev) {
		const action = ev.action;
		const state = this.held.get(action.id);
		this.held.delete(action.id);
		if (!state) return;
		clearTimeout(state.timer);
		clearTimeout(state.warn);
		if (state.didReset) return; // the hold already did its job
		await this.checkIn(action, ev.payload.settings);
	}

	async checkIn(action, settings) {
		const day = daysSince(settings.startDate);
		const best = Math.max(Number(settings.best) || 0, day);
		if (best !== settings.best) await action.setSettings({ ...settings, best });
		await logEvent({ habit: settings.habit, event: "check-in", day, previousStreak: "", best });
		await this.draw(action, { ...settings, best }, "ok");
		setTimeout(() => this.draw(action, { ...settings, best }), 1500);
	}

	async reset(action) {
		const settings = await action.getSettings();
		const previous = daysSince(settings.startDate);
		const best = Math.max(Number(settings.best) || 0, previous);
		const next = { ...settings, startDate: todayStr(), best, lastReset: new Date().toISOString() };
		await action.setSettings(next);
		await logEvent({ habit: settings.habit, event: "reset", day: 0, previousStreak: previous, best });
		await this.draw(action, next, "reset");
		setTimeout(() => this.draw(action, next), 1500);
	}

	// Called every minute: redraw keys when the date rolls over, retry queued rows.
	async tick() {
		for (const action of this.actions) {
			const settings = await action.getSettings();
			const day = daysSince(settings.startDate);
			if (this.lastDay.get(action.id) !== day) {
				const best = Math.max(Number(settings.best) || 0, day);
				if (best !== settings.best) await action.setSettings({ ...settings, best });
				await logEvent({ habit: settings.habit, event: "new-day", day, previousStreak: "", best });
				await this.draw(action, { ...settings, best });
			}
		}
		await flushQueue();
	}

	// Messages from the settings panel.
	async onSendToPlugin(ev) {
		if (ev.payload?.cmd === "test") {
			try {
				await post({ timestamp: new Date().toISOString(), localDate: todayStr(), localTime: new Date().toLocaleTimeString(), habit: "(test)", event: "test", day: "", previousStreak: "", best: "" });
				await streamDeck.ui.sendToPropertyInspector({ testResult: "✅ Connected — check the Log tab of your sheet." });
				await flushQueue();
			} catch (err) {
				await streamDeck.ui.sendToPropertyInspector({ testResult: `❌ ${err.message}` });
			}
		}
	}
}

const habit = new HabitStreak();
streamDeck.actions.registerAction(habit);

streamDeck.settings.onDidReceiveGlobalSettings((ev) => {
	globals = { queue: [], ...ev.settings };
	flushQueue();
});

await streamDeck.connect();
globals = { webAppUrl: "", queue: [], ...(await streamDeck.settings.getGlobalSettings()) };
setInterval(() => habit.tick().catch((e) => streamDeck.logger.error(e)), 60_000);
flushQueue();
