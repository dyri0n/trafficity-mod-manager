import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_APP_ROOT = path.resolve(__dirname, "..");

export const DEFAULT_LATEST_RELEASE_API =
    "https://api.github.com/repos/dyri0n/trafficity-mod-manager/releases/latest";

export const DEFAULT_RELEASES_API =
    "https://api.github.com/repos/dyri0n/trafficity-mod-manager/releases?per_page=30";

export const SEMVER_RELEASE_TAG_RE = /^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

/**
 * Returns true only for modloader semver release tags (e.g. `v1.4.7`, `1.4.7-beta.2`),
 * ignoring mod-only tags (e.g. `mod-eco-scrubber-v1.0.1`, `manipulation-mod-v1.5.6`).
 * @param {string | null | undefined} tag
 * @returns {boolean}
 */
export const isModloaderReleaseTag = (tag) =>
    typeof tag === "string" && SEMVER_RELEASE_TAG_RE.test(tag.trim());

export const ALLOWED_DOWNLOAD_HOSTS = Object.freeze([
    "github.com",
    "api.github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
]);

/**
 * Checks whether `urlStr` is an HTTPS URL on an allowlisted GitHub release host.
 * @param {string | null | undefined} urlStr
 * @returns {boolean}
 */
export const isAllowedDownloadUrl = (urlStr) => {
    if (!urlStr || typeof urlStr !== "string") return false;
    try {
        const parsed = new URL(urlStr);
        if (parsed.protocol !== "https:") return false;
        return ALLOWED_DOWNLOAD_HOSTS.includes(parsed.hostname.toLowerCase());
    } catch {
        return false;
    }
};

/**
 * Compares two semver strings (`"v1.4.4"`, `"1.4.5-beta.1"`, `"1.4.5"`). Returns `-1`, `0`, or `1`.
 * Pre-release versions sort lower than their corresponding stable release (`1.4.5-beta.1 < 1.4.5`).
 * @param {string} a
 * @param {string} b
 * @returns {-1 | 0 | 1}
 */
export const compareSemver = (a, b) => {
    /** @param {string} v */
    const parse = (v) => {
        const cleaned = String(v || "0.0.0").trim().replace(/^v/i, "").split("+")[0];
        const dashIdx = cleaned.indexOf("-");
        const coreStr = dashIdx >= 0 ? cleaned.slice(0, dashIdx) : cleaned;
        const preStr = dashIdx >= 0 ? cleaned.slice(dashIdx + 1) : "";
        const core = coreStr.split(".").map((part) => Number.parseInt(part, 10) || 0);
        const pre = preStr ? preStr.split(".") : [];
        return { core, pre };
    };
    const pa = parse(a);
    const pb = parse(b);
    const len = Math.max(pa.core.length, pb.core.length, 3);
    for (let i = 0; i < len; i++) {
        const va = pa.core[i] || 0;
        const vb = pb.core[i] || 0;
        if (va < vb) return -1;
        if (va > vb) return 1;
    }
    if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
    if (pa.pre.length === 0) return 1;
    if (pb.pre.length === 0) return -1;
    const preLen = Math.min(pa.pre.length, pb.pre.length);
    for (let i = 0; i < preLen; i++) {
        const aId = pa.pre[i];
        const bId = pb.pre[i];
        const aNum = /^\d+$/.test(aId) ? Number.parseInt(aId, 10) : null;
        const bNum = /^\d+$/.test(bId) ? Number.parseInt(bId, 10) : null;
        if (aNum !== null && bNum !== null) {
            if (aNum < bNum) return -1;
            if (aNum > bNum) return 1;
        } else if (aNum !== null || bNum !== null) {
            return aNum !== null ? -1 : 1;
        } else if (aId !== bId) {
            return aId < bId ? -1 : 1;
        }
    }
    if (pa.pre.length === pb.pre.length) return 0;
    return pa.pre.length < pb.pre.length ? -1 : 1;
};

/**
 * Parses a standard `sha256sum` `checksums.txt` file into a `Map<filename, sha256>`.
 * @param {string} text
 * @returns {Map<string, string>}
 */
export const parseChecksums = (text) => {
    /** @type {Map<string, string>} */
    const map = new Map();
    for (const rawLine of String(text || "").split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const match = line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
        if (match) {
            const hash = match[1].toLowerCase();
            const name = path.basename(match[2].trim());
            map.set(name, hash);
        }
    }
    return map;
};

/**
 * Picks the portable release archive matching `platform` (`"win32"` or `"linux"`).
 * @param {Array<{ name?: string, browser_download_url?: string }>} assets
 * @param {string} [platform]
 * @returns {{ name: string, browser_download_url: string } | null}
 */
export const selectPlatformAsset = (assets, platform = process.platform) => {
    if (!Array.isArray(assets)) return null;
    const preferredNames =
        platform === "win32"
            ? ["trafficity-mod-manager-windows-x64.zip"]
            : ["trafficity-mod-manager-linux-x64.tar.gz", "trafficity-mod-manager-linux-x64.zip"];
    for (const target of preferredNames) {
        const found = assets.find((a) => a && a.name === target && typeof a.browser_download_url === "string");
        if (found && found.name && found.browser_download_url) {
            return { name: found.name, browser_download_url: found.browser_download_url };
        }
    }
    return null;
};

/**
 * Checks GitHub Releases for a newer version of Trafficity Mod Manager.
 * @param {{
 *   appRoot?: string,
 *   currentVersion?: string,
 *   channel?: "stable" | "beta",
 *   apiUrl?: string,
 *   platform?: string,
 *   timeoutMs?: number,
 *   allowInsecureHostsForTest?: boolean,
 * }} [options]
 */
export const checkForUpdate = async (options = {}) => {
    const appRoot = options.appRoot || DEFAULT_APP_ROOT;
    const isGitClone = fs.existsSync(path.join(appRoot, ".git"));
    const channel = options.channel === "beta" ? "beta" : "stable";
    let currentVersion = options.currentVersion || "";
    if (!currentVersion) {
        try {
            const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, "package.json"), "utf8"));
            currentVersion = String(pkg.version || "0.0.0");
        } catch {
            currentVersion = "0.0.0";
        }
    }

    const apiUrl = options.apiUrl || (channel === "beta" ? DEFAULT_RELEASES_API : DEFAULT_LATEST_RELEASE_API);
    const timeoutMs = options.timeoutMs ?? 3000;
    const allowUrl = (/** @type {string} */ u) => Boolean(options.allowInsecureHostsForTest) || isAllowedDownloadUrl(u);

    try {
        const res = await fetch(apiUrl, {
            headers: {
                Accept: "application/vnd.github+json",
                "User-Agent": `trafficity-mod-manager/${currentVersion}`,
            },
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) {
            return {
                ok: false,
                updateAvailable: false,
                channel,
                isPrerelease: false,
                currentVersion,
                latestVersion: currentVersion,
                isGitClone,
                releaseUrl: "",
                assetName: null,
                assetUrl: null,
                sha256: null,
                notes: "",
                error: `HTTP ${res.status}`,
            };
        }

        /** @typedef {{ tag_name?: string, html_url?: string, body?: string, draft?: boolean, prerelease?: boolean, assets?: Array<{ name?: string, browser_download_url?: string }> }} GitHubRelease */
        const payload = /** @type {GitHubRelease | GitHubRelease[]} */ (await res.json());
        /** @type {GitHubRelease | null} */
        let release = null;
        if (Array.isArray(payload)) {
            const candidates = payload.filter(
                (r) =>
                    r &&
                    !r.draft &&
                    isModloaderReleaseTag(r.tag_name) &&
                    (channel === "beta" || !r.prerelease),
            );
            candidates.sort((a, b) => compareSemver(String(b.tag_name || ""), String(a.tag_name || "")));
            release = candidates[0] || null;
        } else if (payload && typeof payload === "object" && isModloaderReleaseTag(payload.tag_name)) {
            release = payload;
        }

        if (!release) {
            return {
                ok: true,
                updateAvailable: false,
                channel,
                isPrerelease: false,
                currentVersion,
                latestVersion: currentVersion,
                isGitClone,
                releaseUrl: "",
                assetName: null,
                assetUrl: null,
                sha256: null,
                notes: "",
            };
        }

        const latestVersion = String(release.tag_name || "").replace(/^v/i, "").trim() || currentVersion;
        const updateAvailable = compareSemver(currentVersion, latestVersion) < 0;
        const releaseUrl = typeof release.html_url === "string" && allowUrl(release.html_url) ? release.html_url : "";
        const assets = Array.isArray(release.assets) ? release.assets : [];
        const picked = selectPlatformAsset(assets, options.platform);
        const assetUrl = picked && allowUrl(picked.browser_download_url) ? picked.browser_download_url : null;
        const assetName = picked && assetUrl ? picked.name : null;

        let sha256 = null;
        const checksumAsset = assets.find((a) => a && a.name === "checksums.txt" && typeof a.browser_download_url === "string");
        if (updateAvailable && assetName && checksumAsset?.browser_download_url && allowUrl(checksumAsset.browser_download_url)) {
            try {
                const cRes = await fetch(checksumAsset.browser_download_url, {
                    headers: { "User-Agent": `trafficity-mod-manager/${currentVersion}` },
                    signal: AbortSignal.timeout(timeoutMs),
                });
                if (cRes.ok) {
                    const checksums = parseChecksums(await cRes.text());
                    sha256 = checksums.get(assetName) || null;
                }
            } catch {
                // Non-fatal: checksum lookup failed
            }
        }

        return {
            ok: true,
            updateAvailable,
            channel,
            isPrerelease: Boolean(release.prerelease),
            currentVersion,
            latestVersion,
            isGitClone,
            releaseUrl,
            assetName,
            assetUrl,
            sha256,
            notes: typeof release.body === "string" ? release.body : "",
        };
    } catch (err) {
        return {
            ok: false,
            updateAvailable: false,
            channel,
            isPrerelease: false,
            currentVersion,
            latestVersion: currentVersion,
            isGitClone,
            releaseUrl: "",
            assetName: null,
            assetUrl: null,
            sha256: null,
            notes: "",
            error: err instanceof Error ? err.message : String(err),
        };
    }
};

const UPDATABLE_ENTRIES = Object.freeze([
    "trafficity-mod-manager",
    "trafficity-mod-manager.exe",
    "bin",
    "src",
    "runtime",
    "examples",
    "types",
    "docs",
    "node_modules",
    "package.json",
    "package-lock.json",
    "registry.json",
    "README.md",
    "DEVELOPMENT.md",
    "MODDING.md",
    "GAME_BINDINGS.md",
    "launch-app.sh",
    "launch-app.bat",
]);

/**
 * Waits for `pid` to exit (up to `timeoutMs`) so locked executables on Windows can be overwritten.
 * @param {number} pid
 * @param {number} [timeoutMs]
 */
const waitForProcessExit = async (pid, timeoutMs = 15000) => {
    if (!Number.isInteger(pid) || pid <= 0) return;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            process.kill(pid, 0);
            await new Promise((r) => setTimeout(r, 100));
        } catch {
            return;
        }
    }
};

/**
 * Extracts `.tar.gz` or `.zip` into `stageDir` and returns the directory containing `package.json`.
 * @param {string} archivePath
 * @param {string} stageDir
 * @param {string} [platform]
 * @returns {string}
 */
const extractArchiveToStage = (archivePath, stageDir, platform = process.platform) => {
    if (archivePath.endsWith(".tar.gz") || archivePath.endsWith(".tgz")) {
        execFileSync("tar", ["-xzf", archivePath, "-C", stageDir], { stdio: "pipe" });
    } else if (archivePath.endsWith(".zip")) {
        if (platform === "win32") {
            execFileSync(
                "powershell",
                ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${stageDir.replace(/'/g, "''")}' -Force`],
                { stdio: "pipe" },
            );
        } else {
            try {
                execFileSync("unzip", ["-oq", archivePath, "-d", stageDir], { stdio: "pipe" });
            } catch {
                execFileSync("tar", ["-xf", archivePath, "-C", stageDir], { stdio: "pipe" });
            }
        }
    } else {
        throw new Error(`Unsupported update archive format: ${path.basename(archivePath)}`);
    }

    if (fs.existsSync(path.join(stageDir, "package.json"))) {
        return stageDir;
    }
    const entries = fs.readdirSync(stageDir, { withFileTypes: true }).filter((e) => e.isDirectory());
    if (entries.length === 1) {
        const nested = path.join(stageDir, entries[0].name);
        if (fs.existsSync(path.join(nested, "package.json"))) {
            return nested;
        }
    }
    throw new Error("Extracted update archive does not contain package.json");
};

/**
 * Downloads, SHA-256 verifies, and applies a portable Trafficity Mod Manager update.
 * @param {{
 *   appRoot?: string,
 *   channel?: "stable" | "beta",
 *   apiUrl?: string,
 *   platform?: string,
 *   pid?: number,
 *   relaunch?: boolean,
 *   timeoutMs?: number,
 *   allowInsecureHostsForTest?: boolean,
 * }} [options]
 */
export const applyUpdate = async (options = {}) => {
    const appRoot = path.resolve(options.appRoot || DEFAULT_APP_ROOT);
    const platform = options.platform || process.platform;
    const check = await checkForUpdate({ ...options, appRoot, platform });

    if (!check.ok) {
        return { ok: false, applied: false, fallback: "release-page", error: check.error || "Update check failed" };
    }
    if (!check.updateAvailable) {
        return { ok: true, applied: false, currentVersion: check.currentVersion, latestVersion: check.latestVersion };
    }
    if (check.isGitClone) {
        return {
            ok: false,
            applied: false,
            fallback: "git-pull",
            error: "Cannot overwrite a git clone automatically; run `git pull && npm install` instead.",
        };
    }
    if (!check.assetUrl || !check.assetName || !check.sha256) {
        return {
            ok: false,
            applied: false,
            fallback: "release-page",
            error: "Release archive or SHA-256 checksum missing; download manually from GitHub Releases.",
        };
    }

    const allowUrl = (/** @type {string} */ u) => Boolean(options.allowInsecureHostsForTest) || isAllowedDownloadUrl(u);
    if (!allowUrl(check.assetUrl)) {
        return { ok: false, applied: false, fallback: "release-page", error: "Untrusted update download host" };
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tmod-update-"));
    try {
        const res = await fetch(check.assetUrl, {
            headers: { "User-Agent": `trafficity-mod-manager/${check.currentVersion}` },
            signal: AbortSignal.timeout(options.timeoutMs ?? 30000),
        });
        if (!res.ok) {
            throw new Error(`Failed to download update archive: HTTP ${res.status}`);
        }
        const buf = Buffer.from(await res.arrayBuffer());
        const actualHash = crypto.createHash("sha256").update(buf).digest("hex").toLowerCase();
        if (actualHash !== check.sha256.toLowerCase()) {
            throw new Error(`SHA-256 mismatch (expected ${check.sha256}, got ${actualHash})`);
        }

        const archivePath = path.join(tmpDir, path.basename(check.assetName));
        const stageDir = path.join(tmpDir, "stage");
        fs.mkdirSync(stageDir, { recursive: true });
        fs.writeFileSync(archivePath, buf);

        const extractedRoot = extractArchiveToStage(archivePath, stageDir, platform);

        if (options.pid) {
            await waitForProcessExit(options.pid);
        }

        for (const entry of UPDATABLE_ENTRIES) {
            const srcPath = path.join(extractedRoot, entry);
            if (!fs.existsSync(srcPath)) continue;
            const dstPath = path.join(appRoot, entry);
            fs.cpSync(srcPath, dstPath, { recursive: true, force: true });
        }

        if (platform !== "win32") {
            for (const execRel of ["trafficity-mod-manager", "launch-app.sh", "bin/trafficity-mod-manager"]) {
                const p = path.join(appRoot, execRel);
                if (fs.existsSync(p)) {
                    try {
                        fs.chmodSync(p, 0o755);
                    } catch {
                        // Ignore chmod errors
                    }
                }
            }
        }

        if (options.relaunch !== false) {
            const exeName = platform === "win32" ? "trafficity-mod-manager.exe" : "trafficity-mod-manager";
            const candidates = [path.join(appRoot, exeName), path.join(appRoot, "bin", exeName)];
            const binPath = candidates.find((p) => fs.existsSync(p));
            if (binPath) {
                const child = spawn(binPath, [], { cwd: appRoot, detached: true, stdio: "ignore" });
                child.unref();
            }
        }

        return {
            ok: true,
            applied: true,
            previousVersion: check.currentVersion,
            latestVersion: check.latestVersion,
        };
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
    const args = process.argv.slice(2);
    const channelIdx = args.indexOf("--channel");
    const rawChannel = channelIdx !== -1 ? args[channelIdx + 1] : "stable";
    /** @type {"stable" | "beta"} */
    const channel = rawChannel === "beta" ? "beta" : "stable";
    if (args.includes("--apply")) {
        const pidIdx = args.indexOf("--pid");
        const pid = pidIdx !== -1 ? Number.parseInt(args[pidIdx + 1] || "0", 10) : 0;
        const result = await applyUpdate({ pid, channel });
        process.stdout.write(JSON.stringify(result, null, 2) + "\n");
        if (!result.ok) process.exitCode = 1;
    } else {
        const result = await checkForUpdate({ channel });
        process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    }
}
