import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
    applyUpdate,
    checkForUpdate,
    compareSemver,
    isAllowedDownloadUrl,
    isModloaderReleaseTag,
    parseChecksums,
    selectPlatformAsset,
} from "../src/updater.mjs";

test("compareSemver compares major, minor, patch, prerelease, and leading v prefixes", () => {
    assert.equal(compareSemver("1.4.4", "1.4.5"), -1);
    assert.equal(compareSemver("v1.4.4", "1.4.4"), 0);
    assert.equal(compareSemver("1.5.0", "1.4.9"), 1);
    assert.equal(compareSemver("2.0.0", "v1.9.9"), 1);
    assert.equal(compareSemver("1.4.4-beta.1", "1.4.4"), -1);
    assert.equal(compareSemver("1.4.5-beta.1", "1.4.5-beta.2"), -1);
    assert.equal(compareSemver("1.4.5-beta.2", "1.4.5-beta.10"), -1);
    assert.equal(compareSemver("1.4.5-beta.10", "1.4.5"), -1);
    assert.equal(compareSemver("1.4.4", "1.4.5-beta.1"), -1);
});

test("parseChecksums and isAllowedDownloadUrl validate GitHub release hashes and hosts", () => {
    const hashA = "a".repeat(64);
    const hashB = "b".repeat(64);
    const parsed = parseChecksums(
        `# comment\n${hashA}  trafficity-mod-manager-windows-x64.zip\n${hashB} *linux-bundle/trafficity-mod-manager-linux-x64.tar.gz\n`,
    );
    assert.equal(parsed.get("trafficity-mod-manager-windows-x64.zip"), hashA);
    assert.equal(parsed.get("trafficity-mod-manager-linux-x64.tar.gz"), hashB);

    assert.equal(isAllowedDownloadUrl("https://github.com/dyri0n/trafficity-mod-manager/releases/tag/v1.4.5"), true);
    assert.equal(isAllowedDownloadUrl("https://objects.githubusercontent.com/some/asset.zip"), true);
    assert.equal(isAllowedDownloadUrl("http://github.com/insecure.zip"), false);
    assert.equal(isAllowedDownloadUrl("https://evil.example.com/mod.zip"), false);
});

test("selectPlatformAsset picks the right portable bundle for Windows and Linux", () => {
    const assets = [
        { name: "trafficity-mod-manager-windows-x64.zip", browser_download_url: "https://github.com/win.zip" },
        { name: "trafficity-mod-manager-linux-x64.tar.gz", browser_download_url: "https://github.com/linux.tar.gz" },
    ];
    assert.equal(selectPlatformAsset(assets, "win32")?.name, "trafficity-mod-manager-windows-x64.zip");
    assert.equal(selectPlatformAsset(assets, "linux")?.name, "trafficity-mod-manager-linux-x64.tar.gz");
});

test("checkForUpdate detects updates, matches checksums.txt, handles up-to-date, git clones, and HTTP errors", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "tmod-updater-test-"));
    const expectedHash = "c".repeat(64);
    let mode = "newer";

    const server = http.createServer((req, res) => {
        if (req.url === "/releases/latest") {
            if (mode === "error") {
                res.statusCode = 500;
                res.end("boom");
                return;
            }
            const tag = mode === "newer" ? "v1.4.5" : "v1.4.4";
            res.setHeader("Content-Type", "application/json");
            res.end(
                JSON.stringify({
                    tag_name: tag,
                    html_url: `http://127.0.0.1:${port}/release-page`,
                    body: "Release notes",
                    assets: [
                        {
                            name: "trafficity-mod-manager-linux-x64.tar.gz",
                            browser_download_url: `http://127.0.0.1:${port}/linux.tar.gz`,
                        },
                        {
                            name: "checksums.txt",
                            browser_download_url: `http://127.0.0.1:${port}/checksums.txt`,
                        },
                    ],
                }),
            );
            return;
        }
        if (req.url === "/checksums.txt") {
            res.setHeader("Content-Type", "text/plain");
            res.end(`${expectedHash}  trafficity-mod-manager-linux-x64.tar.gz\n`);
            return;
        }
        res.statusCode = 404;
        res.end("not found");
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
    const apiUrl = `http://127.0.0.1:${port}/releases/latest`;

    try {
        await fs.writeFile(path.join(tmp, "package.json"), JSON.stringify({ version: "1.4.4" }), "utf8");

        const newer = await checkForUpdate({
            appRoot: tmp,
            apiUrl,
            platform: "linux",
            allowInsecureHostsForTest: true,
        });
        assert.equal(newer.ok, true);
        assert.equal(newer.updateAvailable, true);
        assert.equal(newer.currentVersion, "1.4.4");
        assert.equal(newer.latestVersion, "1.4.5");
        assert.equal(newer.isGitClone, false);
        assert.equal(newer.assetName, "trafficity-mod-manager-linux-x64.tar.gz");
        assert.equal(newer.sha256, expectedHash);

        // Git clone detection
        await fs.mkdir(path.join(tmp, ".git"));
        mode = "same";
        const upToDate = await checkForUpdate({
            appRoot: tmp,
            apiUrl,
            platform: "linux",
            allowInsecureHostsForTest: true,
        });
        assert.equal(upToDate.ok, true);
        assert.equal(upToDate.updateAvailable, false);
        assert.equal(upToDate.isGitClone, true);

        // Offline / server error degrades gracefully
        mode = "error";
        const failed = await checkForUpdate({
            appRoot: tmp,
            apiUrl,
            platform: "linux",
            allowInsecureHostsForTest: true,
        });
        assert.equal(failed.ok, false);
        assert.equal(failed.updateAvailable, false);
        assert.equal(failed.error, "HTTP 500");
    } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
        await fs.rm(tmp, { recursive: true, force: true });
    }
});

test("applyUpdate extracts verified portable archive, falls back on git clone, and rejects sha256 mismatch", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "tmod-apply-test-"));
    const payloadRoot = path.join(tmp, "trafficity-mod-manager-linux-x64");
    const archivePath = path.join(tmp, "trafficity-mod-manager-linux-x64.tar.gz");
    const appDir = path.join(tmp, "installed-app");

    await fs.mkdir(path.join(payloadRoot, "src"), { recursive: true });
    await fs.writeFile(path.join(payloadRoot, "package.json"), JSON.stringify({ version: "1.4.5" }), "utf8");
    await fs.writeFile(path.join(payloadRoot, "src", "marker.txt"), "new-version", "utf8");
    await fs.writeFile(path.join(payloadRoot, "trafficity-mod-manager"), "#!/bin/sh\necho ok\n", "utf8");
    execFileSync("tar", ["-czf", archivePath, "-C", tmp, "trafficity-mod-manager-linux-x64"]);

    const archiveBuf = await fs.readFile(archivePath);
    let servedHash = crypto.createHash("sha256").update(archiveBuf).digest("hex");

    const server = http.createServer((req, res) => {
        if (req.url === "/releases/latest") {
            res.setHeader("Content-Type", "application/json");
            res.end(
                JSON.stringify({
                    tag_name: "v1.4.5",
                    html_url: `http://127.0.0.1:${port}/release-page`,
                    assets: [
                        {
                            name: "trafficity-mod-manager-linux-x64.tar.gz",
                            browser_download_url: `http://127.0.0.1:${port}/bundle.tar.gz`,
                        },
                        {
                            name: "checksums.txt",
                            browser_download_url: `http://127.0.0.1:${port}/checksums.txt`,
                        },
                    ],
                }),
            );
            return;
        }
        if (req.url === "/checksums.txt") {
            res.end(`${servedHash}  trafficity-mod-manager-linux-x64.tar.gz\n`);
            return;
        }
        if (req.url === "/bundle.tar.gz") {
            res.end(archiveBuf);
            return;
        }
        res.statusCode = 404;
        res.end();
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
    const apiUrl = `http://127.0.0.1:${port}/releases/latest`;

    try {
        await fs.mkdir(path.join(appDir, "src"), { recursive: true });
        await fs.writeFile(path.join(appDir, "package.json"), JSON.stringify({ version: "1.4.4" }), "utf8");
        await fs.writeFile(path.join(appDir, "src", "marker.txt"), "old-version", "utf8");

        // 1. Portable update applies cleanly
        const okRes = await applyUpdate({
            appRoot: appDir,
            apiUrl,
            platform: "linux",
            relaunch: false,
            allowInsecureHostsForTest: true,
        });
        assert.equal(okRes.ok, true);
        assert.equal(okRes.applied, true);
        assert.equal(JSON.parse(await fs.readFile(path.join(appDir, "package.json"), "utf8")).version, "1.4.5");
        assert.equal(await fs.readFile(path.join(appDir, "src", "marker.txt"), "utf8"), "new-version");
        assert.equal(
            await fs.readFile(path.join(appDir, "trafficity-mod-manager"), "utf8"),
            "#!/bin/sh\necho ok\n",
        );

        // 2. Git clone falls back to git-pull instead of overwriting files
        const gitAppDir = path.join(tmp, "git-app");
        await fs.mkdir(path.join(gitAppDir, ".git"), { recursive: true });
        await fs.writeFile(path.join(gitAppDir, "package.json"), JSON.stringify({ version: "1.4.4" }), "utf8");
        const gitRes = await applyUpdate({
            appRoot: gitAppDir,
            apiUrl,
            platform: "linux",
            relaunch: false,
            allowInsecureHostsForTest: true,
        });
        assert.equal(gitRes.ok, false);
        assert.equal(gitRes.fallback, "git-pull");

        // 3. SHA-256 mismatch rejects before touching files
        await fs.writeFile(path.join(appDir, "package.json"), JSON.stringify({ version: "1.4.4" }), "utf8");
        servedHash = "f".repeat(64);
        await assert.rejects(
            () =>
                applyUpdate({
                    appRoot: appDir,
                    apiUrl,
                    platform: "linux",
                    relaunch: false,
                    allowInsecureHostsForTest: true,
                }),
            /SHA-256 mismatch/,
        );
    } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
        await fs.rm(tmp, { recursive: true, force: true });
    }
});


test("checkForUpdate beta channel picks highest prerelease or stable release and ignores drafts", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "tmod-beta-check-"));
    const appDir = path.join(tmp, "app");
    await fs.mkdir(appDir, { recursive: true });
    await fs.writeFile(path.join(appDir, "package.json"), JSON.stringify({ version: "1.4.4" }), "utf8");

    const releases = [
        { tag_name: "v1.4.6-beta.1", draft: true, prerelease: true, html_url: "http://127.0.0.1/draft", assets: [] },
        { tag_name: "v1.4.5-beta.2", draft: false, prerelease: true, html_url: "http://127.0.0.1/beta2", assets: [] },
        { tag_name: "v1.4.5-beta.1", draft: false, prerelease: true, html_url: "http://127.0.0.1/beta1", assets: [] },
        { tag_name: "v1.4.4", draft: false, prerelease: false, html_url: "http://127.0.0.1/stable", assets: [] },
    ];

    const server = http.createServer((req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(releases));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
    const apiUrl = `http://127.0.0.1:${port}/releases`;

    try {
        const betaRes = await checkForUpdate({
            appRoot: appDir,
            channel: "beta",
            apiUrl,
            allowInsecureHostsForTest: true,
        });
        assert.equal(betaRes.ok, true);
        assert.equal(betaRes.channel, "beta");
        assert.equal(betaRes.isPrerelease, true);
        assert.equal(betaRes.latestVersion, "1.4.5-beta.2");
        assert.equal(betaRes.updateAvailable, true);

        const stableRes = await checkForUpdate({
            appRoot: appDir,
            channel: "stable",
            apiUrl,
            allowInsecureHostsForTest: true,
        });
        assert.equal(stableRes.ok, true);
        assert.equal(stableRes.channel, "stable");
        assert.equal(stableRes.latestVersion, "1.4.4");
        assert.equal(stableRes.updateAvailable, false);
    } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
        await fs.rm(tmp, { recursive: true, force: true });
    }
});

test("isModloaderReleaseTag and checkForUpdate ignore mod-only release tags", async () => {
    assert.equal(isModloaderReleaseTag("v1.4.7"), true);
    assert.equal(isModloaderReleaseTag("1.4.7"), true);
    assert.equal(isModloaderReleaseTag("v1.4.7-beta.2"), true);
    assert.equal(isModloaderReleaseTag("v1.4.7+build1"), true);
    assert.equal(isModloaderReleaseTag("mod-eco-scrubber-v1.0.1"), false);
    assert.equal(isModloaderReleaseTag("manipulation-mod-v1.5.6"), false);
    assert.equal(isModloaderReleaseTag("eco-scrubber-1.0.1"), false);
    assert.equal(isModloaderReleaseTag("release-test"), false);
    assert.equal(isModloaderReleaseTag(""), false);

    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "tmod-tag-filter-"));
    const appDir = path.join(tmp, "app");
    await fs.mkdir(appDir, { recursive: true });
    await fs.writeFile(path.join(appDir, "package.json"), JSON.stringify({ version: "1.4.7" }), "utf8");

    /** @type {unknown} */
    let payload = [
        { tag_name: "mod-eco-scrubber-v9.9.9", draft: false, prerelease: false, html_url: "http://127.0.0.1/mod", assets: [] },
        { tag_name: "manipulation-mod-v2.0.0", draft: false, prerelease: true, html_url: "http://127.0.0.1/comm", assets: [] },
        { tag_name: "v1.4.8-beta.1", draft: false, prerelease: true, html_url: "http://127.0.0.1/beta1", assets: [] },
    ];
    const server = http.createServer((req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(payload));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
    const apiUrl = `http://127.0.0.1:${port}/releases`;

    try {
        const listRes = await checkForUpdate({
            appRoot: appDir,
            channel: "beta",
            apiUrl,
            allowInsecureHostsForTest: true,
        });
        assert.equal(listRes.ok, true);
        assert.equal(listRes.latestVersion, "1.4.8-beta.1");
        assert.equal(listRes.updateAvailable, true);

        // Single-object /releases/latest payload with a non-semver tag is ignored
        payload = { tag_name: "mod-eco-scrubber-v9.9.9", draft: false, prerelease: false, html_url: "http://127.0.0.1/mod", assets: [] };
        const latestRes = await checkForUpdate({
            appRoot: appDir,
            channel: "stable",
            apiUrl,
            allowInsecureHostsForTest: true,
        });
        assert.equal(latestRes.ok, true);
        assert.equal(latestRes.updateAvailable, false);
        assert.equal(latestRes.latestVersion, "1.4.7");
    } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
        await fs.rm(tmp, { recursive: true, force: true });
    }
});
