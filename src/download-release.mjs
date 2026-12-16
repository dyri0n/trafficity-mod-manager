#!/usr/bin/env node
/**
 * Download a GitHub release (Linux & Windows portable bundles) into `bin/releases/<tag>/`,
 * verify SHA256 against `checksums.txt`, extract the archives, and open the folder.
 *
 * Usage:
 *   npm run download-release                           # latest release (including beta)
 *   npm run download-release -- --tag v1.4.6-beta.4    # specific tag
 *   npm run download-release -- --channel stable       # latest stable release
 *   npm run download-release -- --platform linux       # only linux (or windows / all)
 *   npm run download-release -- --no-open              # don't open file manager
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const REPO_SLUG = process.env.TRAFFICITY_RELEASE_REPO || "dyri0n/trafficity-mod-manager";
const API_BASE = `https://api.github.com/repos/${REPO_SLUG}/releases`;

/**
 * @typedef {{ tag: string, channel: string, platform: string, open: boolean }} DownloadOptions
 * @typedef {{ name: string, browser_download_url: string }} ReleaseAsset
 * @typedef {{ tag_name: string, draft?: boolean, prerelease?: boolean, assets?: ReleaseAsset[] }} GithubRelease
 */

/** @param {string[]} argv @returns {DownloadOptions} */
function parseArgs(argv) {
    const opts = { tag: "", channel: "all", platform: "all", open: true };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === "--tag" && argv[i + 1]) opts.tag = argv[++i];
        else if (a === "--channel" && argv[i + 1]) opts.channel = argv[++i];
        else if (a === "--platform" && argv[i + 1]) opts.platform = argv[++i];
        else if (a === "--no-open") opts.open = false;
        else if (a === "-h" || a === "--help") {
            console.log(
                "Usage: npm run download-release -- [--tag vX.Y.Z] [--channel all|beta|stable] [--platform all|linux|windows] [--no-open]",
            );
            process.exit(0);
        }
    }
    return opts;
}

/** @param {string} url @returns {Promise<any>} */
async function fetchJson(url) {
    const res = await fetch(url, {
        headers: {
            "User-Agent": "trafficity-mod-manager",
            Accept: "application/vnd.github+json",
        },
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return res.json();
}

/** @param {string} url @param {string} destPath @returns {Promise<Buffer>} */
async function downloadFile(url, destPath) {
    const res = await fetch(url, { headers: { "User-Agent": "trafficity-mod-manager" } });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status} downloading ${url}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(destPath, buf);
    return buf;
}

/** @param {string} text @returns {Map<string, string>} */
function parseChecksums(text) {
    /** @type {Map<string, string>} */
    const map = new Map();
    for (const line of text.split(/\r?\n/)) {
        const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
        if (m) map.set(path.basename(m[2].trim()), m[1].toLowerCase());
    }
    return map;
}

/** @param {Buffer} buf @returns {string} */
function sha256Hex(buf) {
    return crypto.createHash("sha256").update(buf).digest("hex");
}

/** @param {string} archivePath @param {string} destDir */
function extractArchive(archivePath, destDir) {
    if (archivePath.endsWith(".tar.gz")) {
        const r = spawnSync("tar", ["-C", destDir, "-xzf", archivePath], { stdio: "inherit" });
        if (r.status !== 0) throw new Error(`tar failed for ${archivePath}`);
    } else if (archivePath.endsWith(".zip")) {
        if (process.platform === "win32") {
            const r = spawnSync(
                "powershell.exe",
                [
                    "-NoProfile",
                    "-Command",
                    `Expand-Archive -Force -Path '${archivePath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}'`,
                ],
                { stdio: "inherit" },
            );
            if (r.status !== 0) throw new Error(`Expand-Archive failed for ${archivePath}`);
        } else {
            const r = spawnSync("unzip", ["-q", "-o", archivePath, "-d", destDir], { stdio: "inherit" });
            if (r.status !== 0) throw new Error(`unzip failed for ${archivePath}`);
        }
    }
}

/** @param {string} dirPath */
function openFolder(dirPath) {
    const cmd =
        process.platform === "win32" ? "explorer" : process.platform === "darwin" ? "open" : "xdg-open";
    const child = spawn(cmd, [dirPath], { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
}

/** @param {DownloadOptions} opts @returns {Promise<GithubRelease>} */
async function resolveRelease(opts) {
    if (opts.tag) {
        return fetchJson(`${API_BASE}/tags/${encodeURIComponent(opts.tag)}`);
    }
    if (opts.channel === "stable") {
        return fetchJson(`${API_BASE}/latest`);
    }
    /** @type {GithubRelease[]} */
    const list = await fetchJson(`${API_BASE}?per_page=15`);
    const published = list.filter((r) => !r.draft);
    const match =
        opts.channel === "beta" ? published.find((r) => r.prerelease) : published[0];
    if (!match) throw new Error(`No matching release found for channel "${opts.channel}"`);
    return match;
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const release = await resolveRelease(opts);
    const tag = release.tag_name;
    const assets = release.assets || [];

    /** @type {string[]} */
    const wantNames = [];
    if (opts.platform === "all" || opts.platform === "linux") {
        wantNames.push("trafficity-mod-manager-linux-x64.tar.gz");
    }
    if (opts.platform === "all" || opts.platform === "windows") {
        wantNames.push("trafficity-mod-manager-windows-x64.zip");
    }

    const outDir = path.join(REPO_ROOT, "bin", "releases", tag);
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });

    console.log(`Release: ${tag} (${release.prerelease ? "pre-release" : "stable"})`);
    console.log(`Target:  ${outDir}`);

    /** @type {Map<string, string>} */
    let checksums = new Map();
    const checksumAsset = assets.find((a) => a.name === "checksums.txt");
    if (checksumAsset) {
        const buf = await downloadFile(checksumAsset.browser_download_url, path.join(outDir, "checksums.txt"));
        checksums = parseChecksums(buf.toString("utf8"));
    }

    for (const name of wantNames) {
        const asset = assets.find((a) => a.name === name);
        if (!asset) {
            console.warn(`Skipping ${name} (not present in ${tag})`);
            continue;
        }
        const dest = path.join(outDir, name);
        process.stdout.write(`Downloading ${name}... `);
        const buf = await downloadFile(asset.browser_download_url, dest);
        const actual = sha256Hex(buf);
        const expected = checksums.get(name);
        if (expected && actual !== expected) {
            throw new Error(`SHA256 mismatch for ${name}: expected ${expected}, got ${actual}`);
        }
        console.log(`OK (${(buf.length / 1024 / 1024).toFixed(2)} MB${expected ? ", sha256 verified" : ""})`);
        process.stdout.write(`Extracting ${name}... `);
        extractArchive(dest, outDir);
        console.log("done");
    }

    if (opts.open) {
        console.log(`Opening ${outDir}`);
        openFolder(outDir);
    }
}

main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
});
