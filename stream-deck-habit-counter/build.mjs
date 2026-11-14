import { build } from "esbuild";
await build({
	entryPoints: ["src/plugin.js"],
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node24",
	outfile: "com.grth.habit-counter.sdPlugin/bin/plugin.js",
	banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
});
console.log("built");
