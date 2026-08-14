/**
 * Integration test for dsh-atfile's browser half: ModuleLoader wrapper shape,
 * @ source registration against the inputTriggers pipeline, candidate mapping
 * through a mocked /dsh-atfile/list fetch, and the pick-outcome text.
 *
 * Run: node test/register.test.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 1. load the browser half through the same wrapper the kernel uses
let handoff = null;
globalThis.window = { __ModuleLoader__: { load: (h) => { handoff = h; } } };
const src = readFileSync(fileURLToPath(new URL("../lib/client.js", import.meta.url)), "utf8");
new Function("require", src)(() => { throw new Error("unexpected require during load"); });
if (handoff === null) throw new Error("load() was not called");
const mod = handoff.factory(() => { throw new Error("unexpected require at factory time"); });
if (typeof mod.apply !== "function") throw new Error("bad module shape: apply missing");

// 2. mocks: document (style insertion), inputTriggers (source capture), fetch
let registered = null;
const inputTriggers = { registerSource: (source) => { registered = source; return () => {}; } };
globalThis.document = {
	createElement: () => ({ dataset: {}, parentNode: null, set textContent(value) {} }),
	head: { appendChild: () => {} }
};
const ctx = {
	get: (name) => (name === "inputTriggers" ? inputTriggers : undefined),
	effect: (fn) => {
		const result = fn();
		return typeof result === "function" ? result : () => {};
	}
};

// 3. apply -> the @ source is registered with the expected contract
mod.apply(ctx);
if (registered === null) throw new Error("source was not registered");
if (registered.trigger !== "@") throw new Error("trigger mismatch: " + registered.trigger);
if (registered.name !== "工作区文件") throw new Error("source name mismatch: " + registered.name);
if (registered.order !== 2) throw new Error("order mismatch: " + registered.order);
console.log("OK: @ source registered:", registered.trigger, registered.name, "order", registered.order);

// 4. onPick -> plain-text replacement (relative path + trailing space)
const outcome = registered.onPick({ candidate: { name: "src/main.ts", type: "file" } });
if (outcome.text !== "@src/main.ts ") throw new Error("onPick text mismatch: " + outcome.text);
console.log("OK: onPick ->", JSON.stringify(outcome.text));

// 5. candidates -> rows mapped from the host listing (dir first, icon + description)
globalThis.fetch = async () => ({
	ok: true,
	json: async () => ({ root: "/ws", items: [
		{ path: "src", name: "src", type: "dir" },
		{ path: "src/main.ts", name: "main.ts", type: "file" }
	], error: null })
});
const session = { sessionId: "session-1" };
const items = await registered.candidates(session, { query: "mai", signal: undefined });
if (items.length !== 2) throw new Error("candidates count mismatch: " + items.length);
if (items[0].name !== "src" || items[0].icon !== "📁" || items[0].description !== "文件夹") {
	throw new Error("dir row mismatch: " + JSON.stringify(items[0]));
}
if (items[1].name !== "src/main.ts" || items[1].icon !== "📄" || items[1].description !== "src") {
	throw new Error("file row mismatch: " + JSON.stringify(items[1]));
}
console.log("OK: candidates mapped:", items.map((i) => i.name).join(", "));

// 6. candidates -> endpoint failure degrades to an empty list
globalThis.fetch = async () => ({ ok: false });
const empty = await registered.candidates(session, { query: "", signal: undefined });
if (empty.length !== 0) throw new Error("endpoint failure should yield []");
console.log("OK: endpoint failure yields []");

console.log("\nALL TESTS PASSED");
