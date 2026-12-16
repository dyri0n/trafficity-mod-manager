import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

/**
 * Syncs the single source of truth (`package.json` `version` and `trafficity.testedGameRelease`)
 * to static JSON manifests and fallback literals across the repository.
 */
export const syncVersionFiles = () => {
    const pkgPath = path.join(ROOT, "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    const version = String(pkg.version || "").trim();
    const baseVersion = version.replace(/-.*$/, "");
    const testedGameRelease = String(pkg.trafficity?.testedGameRelease || "").trim();

    if (!version) throw new Error("package.json is missing a valid version");
    if (!testedGameRelease) throw new Error("package.json is missing trafficity.testedGameRelease");

    /** @type {string[]} */
    const updated = [];

    /** @param {string} relPath @param {string} next */
    const writeIfChanged = (relPath, next) => {
        const full = path.join(ROOT, relPath);
        const prev = fs.readFileSync(full, "utf-8");
        if (prev !== next) {
            fs.writeFileSync(full, next, "utf-8");
            updated.push(relPath);
        }
    };

    // 1. package-lock.json
    const lockRel = "package-lock.json";
    const lockFull = path.join(ROOT, lockRel);
    if (fs.existsSync(lockFull)) {
        const lock = JSON.parse(fs.readFileSync(lockFull, "utf-8"));
        lock.version = version;
        if (lock.packages && lock.packages[""]) {
            lock.packages[""].version = version;
        }
        writeIfChanged(lockRel, JSON.stringify(lock, null, 2) + "\n");
    }

    // 2. runtime/loader.js fallback literals (runtime still overrides from /api/mods)
    const loaderRel = "runtime/loader.js";
    let loaderSrc = fs.readFileSync(path.join(ROOT, loaderRel), "utf-8");
    loaderSrc = loaderSrc.replace(
        /const TESTED_GAME_RELEASE = "[^"]+";/,
        `const TESTED_GAME_RELEASE = "${testedGameRelease}";`,
    );
    loaderSrc = loaderSrc.replace(
        /let modloaderVersion = "[^"]+";/,
        `let modloaderVersion = "${version}";`,
    );
    writeIfChanged(loaderRel, loaderSrc);

    // 3. examples/*/mod.json (bundled example mods use baseVersion so beta/stable manifests stay clean)
    const examplesDir = path.join(ROOT, "examples");
    for (const entry of fs.readdirSync(examplesDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const rel = path.join("examples", entry.name, "mod.json");
        const full = path.join(ROOT, rel);
        if (!fs.existsSync(full)) continue;
        const manifest = JSON.parse(fs.readFileSync(full, "utf-8"));
        if (typeof manifest.modloaderVersion === "string") {
            manifest.modloaderVersion = baseVersion;
            writeIfChanged(rel, JSON.stringify(manifest, null, 2) + "\n");
        }
    }

    // 4. registry.json (only official bundled Trafficity Mod Manager entries)
    const registryRel = "registry.json";
    const registryFull = path.join(ROOT, registryRel);
    if (fs.existsSync(registryFull)) {
        const list = JSON.parse(fs.readFileSync(registryFull, "utf-8"));
        if (Array.isArray(list)) {
            for (const item of list) {
                if (item && item.author === "Trafficity Mod Manager" && typeof item.modloaderVersion === "string") {
                    item.modloaderVersion = baseVersion;
                }
            }
            writeIfChanged(registryRel, JSON.stringify(list, null, 2) + "\n");
        }
    }

    return { version, baseVersion, testedGameRelease, updated };
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const res = syncVersionFiles();
    console.log(
        `Synced version=${res.version} (base=${res.baseVersion}), testedGameRelease=${res.testedGameRelease} — updated ${res.updated.length} file(s)${res.updated.length ? `: ${res.updated.join(", ")}` : ""}.`,
    );
}
