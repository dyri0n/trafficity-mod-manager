---
name: release-verify
description: Download and verify a GitHub release (beta or stable) of trafficity-mod-manager via `npm run download-release`, checking SHA256 checksums, root-level executable layout, embedded Windows PE icon resources, Linux cross-distro launch with stripped PATH, and single-instance behavior.
---

# Release Download & Verification Workflow

Use this skill whenever verifying a newly published GitHub release (e.g. a rolling `vX.Y.Z-beta.N` pre-release or a stable `vX.Y.Z` release) before promoting `beta` to `main` or announcing it to users.

## 1. Download, Checksum-Verify & Extract

Run the built-in helper script (`src/download-release.mjs`), which downloads the release archives + `checksums.txt` into gitignored `bin/releases/<tag>/`, verifies SHA256 hashes, extracts both `.tar.gz` and `.zip`, and opens the folder:

```bash
# Latest release (including beta pre-releases), opens folder when done:
npm run download-release

# Headless / specific tag / specific channel / single platform:
npm run download-release -- --no-open
npm run download-release -- --tag v1.4.6-beta.4 --no-open
npm run download-release -- --channel stable --no-open
npm run download-release -- --platform linux --no-open
```

## 2. Verify Bundle Layout & Stamped Version

Confirm both extracted folders under `bin/releases/<tag>/` match the expected portable layout:
- **Root-level executables:** `trafficity-mod-manager` (Linux) and `trafficity-mod-manager.exe` + Qt6 DLLs (Windows) sit directly in the bundle root (no `bin/` subfolder).
- **No repo-only launchers:** `launch-app.sh` and `launch-app.bat` are absent (they remain in the git repo for source customization).
- **Version stamp:** `package.json` inside both bundles matches `<tag>` without the leading `v`.

```bash
TAG="<tag>" # e.g. v1.4.6-beta.4
DIR="bin/releases/$TAG"
ls -la "$DIR/trafficity-mod-manager-linux-x64"
ls -lh "$DIR/trafficity-mod-manager-windows-x64/trafficity-mod-manager.exe"
node -p "'Linux: ' + require('./$DIR/trafficity-mod-manager-linux-x64/package.json').version"
node -p "'Windows: ' + require('./$DIR/trafficity-mod-manager-windows-x64/package.json').version"
```

## 3. Verify Embedded Windows `.exe` Icon

Confirm `trafficity-mod-manager.exe` has `assets/logo.ico` embedded in its PE `.rsrc` section (`RT_ICON` = 3, `RT_GROUP_ICON` = 14):

```bash
python3 - "bin/releases/$TAG/trafficity-mod-manager-windows-x64/trafficity-mod-manager.exe" <<'PY'
import sys, struct
data = open(sys.argv[1], "rb").read()
pe_off = struct.unpack_from("<I", data, 0x3C)[0]
num_sec = struct.unpack_from("<H", data, pe_off + 6)[0]
opt_size = struct.unpack_from("<H", data, pe_off + 20)[0]
sec_off = pe_off + 24 + opt_size
for i in range(num_sec):
    o = sec_off + i * 40
    name = data[o:o+8].rstrip(b"\x00").decode(errors="ignore")
    vsize, vaddr, raw_size, raw_ptr = struct.unpack_from("<IIII", data, o + 8)
    if name == ".rsrc":
        chunk = data[raw_ptr:raw_ptr+raw_size]
        n_named, n_id = struct.unpack_from("<HH", chunk, 12)
        ids = [struct.unpack_from("<I", chunk, 16 + j*8)[0] for j in range(n_named + n_id)]
        print(f".rsrc={raw_size}B, RT_ICON={3 in ids}, RT_GROUP_ICON={14 in ids}")
PY
```

## 4. Verify Linux Binary (Cross-Distro Qt6 + Stripped `PATH` + Single Instance)

Run the Ubuntu-built Linux binary on the local machine with a stripped GUI `PATH` to verify:
1. No `GNU_PROPERTY_1_NEEDED_INDIRECT_EXTERN_ACCESS` / copy-relocation loader error (`-mno-direct-extern-access` working).
2. `ensureNodeInPath()` discovers `node` even without shell init scripts.
3. `--self-test` passes (`Backend self-test passed.`).

```bash
LIN_BIN="bin/releases/$TAG/trafficity-mod-manager-linux-x64/trafficity-mod-manager"
PATH="/usr/bin:/bin" QT_QPA_PLATFORM=offscreen "$LIN_BIN" --self-test
```

## 5. Report Results

Summarize concisely for the user:
- Release tag & checksum status (`sha256sum` verified).
- Layout & version stamp check (root executables, no `bin/` or `launch-app.*`).
- Windows PE icon check (`RT_ICON` & `RT_GROUP_ICON`).
- Linux stripped-`PATH` self-test result and the clickable path to `bin/releases/<tag>/` (or launch command) for manual visual checks (window icon, **Add Desktop Shortcut**, single-instance raise).
