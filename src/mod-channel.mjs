import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareSemver } from "./updater.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

export const CHANNEL_TAG = "mods-channel";
export const OFFICIAL_AUTHOR = "Trafficity Mod Manager";
export const DEFAULT_REPO = "dyri0n/trafficity-mod-manager";

/**
 * Finds bundled official example mods eligible to publish to the `mods-channel` release.
 * Only mods that already exist in `registry.json` with `author === "Trafficity Mod Manager"`
 * are considered; normal mode selects only mods whose `mod.json` `version` is strictly newer
 * than `registry.json`.
 *
 * @param {{
 *   examplesDir?: string,
 *   registryPath?: string,
 *   modId?: string | null,
 *   forceAll?: boolean,
 * }} [options]
 */
export const findModsToPublish = ({
    examplesDir = path.join(REPO_ROOT, "examples"),
    registryPath = path.join(REPO_ROOT, "registry.json"),
    modId = null,
    forceAll = false,
} = {}) => {
    const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
    if (!Array.isArray(registry)) {
        throw new Error("registry.json must be an array");
    }

    /** @type {Map<string, Record<string, unknown>>} */
    const byId = new Map();
    for (const item of registry) {
        if (item && typeof item.id === "string" && item.author === OFFICIAL_AUTHOR) {
            byId.set(item.id.trim(), item);
        }
    }

    const filterId = modId && modId.trim() ? modId.trim() : null;
    if (filterId && !byId.has(filterId)) {
        throw new Error(`Official registry mod '${filterId}' not found in registry.json`);
    }

    /** @type {Array<{ id: string, dirName: string, relDir: string, version: string, previousVersion: string, modloaderVersion: string, assetName: string }>} */
    const selected = [];
    const entries = fs.readdirSync(examplesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const manifestPath = path.join(examplesDir, entry.name, "mod.json");
        if (!fs.existsSync(manifestPath)) continue;

        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        const id = typeof manifest.id === "string" ? manifest.id.trim() : "";
        const version = typeof manifest.version === "string" ? manifest.version.trim() : "";
        if (!id || !version) continue;

        const regEntry = byId.get(id);
        if (!regEntry) continue;

        const previousVersion = typeof regEntry.version === "string" ? regEntry.version.trim() : "0.0.0";
        if (filterId) {
            if (id !== filterId) continue;
        } else if (!forceAll && compareSemver(version, previousVersion) <= 0) {
            continue;
        }

        const modloaderVersion =
            typeof manifest.modloaderVersion === "string" && manifest.modloaderVersion.trim()
                ? manifest.modloaderVersion.trim()
                : typeof regEntry.modloaderVersion === "string"
                  ? regEntry.modloaderVersion.trim()
                  : "";

        selected.push({
            id,
            dirName: entry.name,
            relDir: `examples/${entry.name}`,
            version,
            previousVersion,
            modloaderVersion,
            assetName: `${entry.name}-v${version}.zip`,
        });
    }

    return selected;
};

/**
 * Builds the direct GitHub Release asset download URL on `mods-channel`.
 * @param {{ repo?: string, assetName: string, tag?: string }} params
 */
export const buildChannelDownloadUrl = ({ repo = DEFAULT_REPO, assetName, tag = CHANNEL_TAG }) =>
    `https://github.com/${repo}/releases/download/${tag}/${assetName}`;

/**
 * Updates only the published official mod entries in `registry.json`, preserving entry order
 * and formatting for everything else.
 *
 * @param {{
 *   registryPath?: string,
 *   updates: Array<{ id: string, version: string, modloaderVersion?: string, assetName: string, sha256: string }>,
 *   repo?: string,
 *   tag?: string,
 * }} options
 */
export const updateRegistryEntries = ({
    registryPath = path.join(REPO_ROOT, "registry.json"),
    updates,
    repo = process.env.GITHUB_REPOSITORY || DEFAULT_REPO,
    tag = CHANNEL_TAG,
}) => {
    const prevRaw = fs.readFileSync(registryPath, "utf8");
    const list = JSON.parse(prevRaw);
    if (!Array.isArray(list)) {
        throw new Error("registry.json must be an array");
    }

    /** @type {Map<string, { id: string, version: string, modloaderVersion?: string, assetName: string, sha256: string }>} */
    const updateById = new Map();
    for (const u of updates) {
        if (u && typeof u.id === "string" && u.id.trim()) {
            updateById.set(u.id.trim(), u);
        }
    }

    /** @type {string[]} */
    const updatedIds = [];
    for (const item of list) {
        if (!item || typeof item.id !== "string" || item.author !== OFFICIAL_AUTHOR) continue;
        const u = updateById.get(item.id.trim());
        if (!u) continue;
        item.version = u.version;
        if (typeof u.modloaderVersion === "string" && u.modloaderVersion.trim()) {
            item.modloaderVersion = u.modloaderVersion.trim();
        }
        item.downloadUrl = buildChannelDownloadUrl({ repo, assetName: u.assetName, tag });
        item.sha256 = u.sha256.toLowerCase();
        updatedIds.push(item.id.trim());
    }

    const nextRaw = JSON.stringify(list, null, 2) + "\n";
    const changed = nextRaw !== prevRaw;
    if (changed) {
        fs.writeFileSync(registryPath, nextRaw, "utf8");
    }
    return { changed, updatedIds };
};

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
    const args = process.argv.slice(2);
    const getArg = (/** @type {string} */ flag) => {
        const idx = args.indexOf(flag);
        return idx !== -1 && args[idx + 1] ? args[idx + 1] : null;
    };

    if (args.includes("--plan")) {
        const plan = findModsToPublish({
            examplesDir: getArg("--examples-dir") || undefined,
            registryPath: getArg("--registry") || undefined,
            modId: getArg("--mod-id"),
            forceAll: args.includes("--all"),
        });
        process.stdout.write(JSON.stringify(plan, null, 2) + "\n");
    } else if (args.includes("--apply-json")) {
        const filePath = getArg("--apply-json");
        if (!filePath) {
            console.error("Missing path after --apply-json");
            process.exit(1);
        }
        const updates = JSON.parse(fs.readFileSync(filePath, "utf8"));
        const res = updateRegistryEntries({
            registryPath: getArg("--registry") || undefined,
            updates,
            repo: getArg("--repo") || process.env.GITHUB_REPOSITORY || DEFAULT_REPO,
        });
        process.stdout.write(JSON.stringify(res, null, 2) + "\n");
    } else {
        console.error(
            "Usage: node src/mod-channel.mjs --plan [--mod-id <id> | --all] | --apply-json <file> [--repo <owner/repo>]",
        );
        process.exit(1);
    }
}
