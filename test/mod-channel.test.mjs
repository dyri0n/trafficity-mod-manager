import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildChannelDownloadUrl, findModsToPublish, updateRegistryEntries } from "../src/mod-channel.mjs";

test("findModsToPublish selects only official registered mods with strictly newer versions", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "tmod-channel-test-"));
    const examplesDir = path.join(tmp, "examples");
    const registryPath = path.join(tmp, "registry.json");

    try {
        await fs.mkdir(path.join(examplesDir, "redo-mod"), { recursive: true });
        await fs.mkdir(path.join(examplesDir, "eco-scrubber-mod"), { recursive: true });
        await fs.mkdir(path.join(examplesDir, "traffic-lights-mod"), { recursive: true });

        await fs.writeFile(
            path.join(examplesDir, "redo-mod", "mod.json"),
            JSON.stringify({ id: "redo-mod", version: "1.0.1", modloaderVersion: "1.4.6", author: "Trafficity Mod Manager" }),
        );
        // Only modloaderVersion changed — version is equal, must be ignored
        await fs.writeFile(
            path.join(examplesDir, "eco-scrubber-mod", "mod.json"),
            JSON.stringify({ id: "eco-scrubber", version: "1.0.0", modloaderVersion: "1.4.7", author: "Trafficity Mod Manager" }),
        );
        // Not in registry.json — must be ignored
        await fs.writeFile(
            path.join(examplesDir, "traffic-lights-mod", "mod.json"),
            JSON.stringify({ id: "traffic-lights", version: "1.2.0", modloaderVersion: "1.4.7", author: "Trafficity Mod Manager" }),
        );

        await fs.writeFile(
            registryPath,
            JSON.stringify(
                [
                    {
                        id: "redo-mod",
                        name: "Redo Support",
                        version: "1.0.0",
                        modloaderVersion: "1.4.6",
                        author: "Trafficity Mod Manager",
                        downloadUrl: "https://github.com/dyri0n/trafficity-mod-manager/releases/latest/download/redo-mod.zip",
                    },
                    {
                        id: "eco-scrubber",
                        name: "Eco-Scrubber",
                        version: "1.0.0",
                        modloaderVersion: "1.4.6",
                        author: "Trafficity Mod Manager",
                        downloadUrl: "https://github.com/dyri0n/trafficity-mod-manager/releases/latest/download/eco-scrubber-mod.zip",
                    },
                    {
                        id: "community-mod",
                        name: "Community",
                        version: "1.0.0",
                        modloaderVersion: "1.4.3",
                        author: "Someone Else",
                        downloadUrl: "https://github.com/other/repo/releases/download/v1.0.0/community.zip",
                    },
                ],
                null,
                2,
            ) + "\n",
        );

        const normal = findModsToPublish({ examplesDir, registryPath });
        assert.equal(normal.length, 1);
        assert.equal(normal[0].id, "redo-mod");
        assert.equal(normal[0].previousVersion, "1.0.0");
        assert.equal(normal[0].version, "1.0.1");
        assert.equal(normal[0].modloaderVersion, "1.4.6");
        assert.equal(normal[0].assetName, "redo-mod-v1.0.1.zip");

        const single = findModsToPublish({ examplesDir, registryPath, modId: "eco-scrubber" });
        assert.equal(single.length, 1);
        assert.equal(single[0].id, "eco-scrubber");

        const all = findModsToPublish({ examplesDir, registryPath, forceAll: true });
        assert.deepEqual(
            all.map((m) => m.id),
            ["eco-scrubber", "redo-mod"],
        );

        assert.throws(() => findModsToPublish({ examplesDir, registryPath, modId: "traffic-lights" }), /not found/);

        const hash = "a".repeat(64);
        const applied = updateRegistryEntries({
            registryPath,
            repo: "dyri0n/trafficity-mod-manager",
            updates: [{ id: "redo-mod", version: "1.0.1", modloaderVersion: "1.4.6", assetName: "redo-mod-v1.0.1.zip", sha256: hash.toUpperCase() }],
        });
        assert.equal(applied.changed, true);
        assert.deepEqual(applied.updatedIds, ["redo-mod"]);

        const nextRegistry = JSON.parse(await fs.readFile(registryPath, "utf8"));
        assert.equal(nextRegistry[0].version, "1.0.1");
        assert.equal(nextRegistry[0].modloaderVersion, "1.4.6");
        assert.equal(
            nextRegistry[0].downloadUrl,
            buildChannelDownloadUrl({ repo: "dyri0n/trafficity-mod-manager", assetName: "redo-mod-v1.0.1.zip" }),
        );
        assert.equal(nextRegistry[0].sha256, hash);
        // Other entries stay untouched
        assert.equal(nextRegistry[1].version, "1.0.0");
        assert.equal(nextRegistry[1].downloadUrl, "https://github.com/dyri0n/trafficity-mod-manager/releases/latest/download/eco-scrubber-mod.zip");
        assert.equal(nextRegistry[2].author, "Someone Else");

        // Re-running with identical data is a no-op
        const noop = updateRegistryEntries({
            registryPath,
            repo: "dyri0n/trafficity-mod-manager",
            updates: [{ id: "redo-mod", version: "1.0.1", modloaderVersion: "1.4.6", assetName: "redo-mod-v1.0.1.zip", sha256: hash }],
        });
        assert.equal(noop.changed, false);
    } finally {
        await fs.rm(tmp, { recursive: true, force: true });
    }
});
