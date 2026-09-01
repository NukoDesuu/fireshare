# nuko-build — local dev setup

Windows dev notes for the fork. Upstream's `run_local.sh` is bash + assumes Linux;
this is the Windows-native path.

## Toolchain

- Python 3.13 (`python` on PATH)
- Node 22 + **pnpm** 10 (dev tooling standardised on pnpm for this fork)

## Quick start

One-time setup (frontend + backend):

```powershell
# --- frontend deps (workspace root) ---
pnpm install          # esbuild postinstall allowed via pnpm-workspace.yaml

# --- backend venv ---
# python-ldap (optional LDAP auth, unused) needs MSVC build tools on Windows and
# will fail — install everything else:
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
(Get-Content app\server\requirements.txt) -notmatch 'python-ldap' | Set-Content .venv-requirements.txt
pip install -r .venv-requirements.txt
pip install --no-deps -e app\server      # --no-deps so it doesn't re-pull python-ldap
deactivate
```

Then, from the repo root:

```powershell
pnpm dev:all          # SPA on :3000  +  Flask backend on :3001  (concurrently)
```

or run the two halves separately:

```powershell
pnpm dev              # SPA only  -> http://localhost:3000  (alias: pnpm start)
pnpm dev:server       # Flask only -> http://127.0.0.1:3001  (scripts/dev-server.ps1)
```

Vite proxies `/api`, `/w/`, `/i/` to `:3001` (`vite.config.js`). `port: 3000` is
`strictPort` — if it's taken (usually an orphaned dev server) `pnpm dev` fails loudly
instead of silently moving to another port and breaking the proxy. Kill stragglers:

```powershell
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'fireshare|--filter fireshare' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

`scripts/dev-server.ps1` reads `.env.dev` (bash `export` syntax), translates it to
PowerShell env vars, forces `ENABLE_TRANSCODING=false` (NVENC ffmpeg only exists in
the Docker image), runs `flask db upgrade`, then `flask run`.

### Windows `config.json` WinError 5 — FIXED in nuko-build

`update_config()` in `fireshare/__init__.py` called `atomic_write(path, ...)` while
still inside `with open(path) as configfile:` — an open read handle. POSIX allows
`rename` over an open file; **Windows `os.replace` does not** → `PermissionError:
[WinError 5]` on every startup, no retry helps. nuko-build reads+closes the file
first, then writes. `atomic_write` also keeps a short retry to absorb a transient
AV/indexer race on the *temp* file.

Frontend dev doesn't need the backend for pure UI/styling work — Vite serves the
SPA; API calls just 502 until the backend is up.

## Seeing real content

Fresh `dev_root/` = empty library. Either:
- drop 2-3 throwaway `.mp4` into `dev_root\dev_videos\` and let the scan pick them up, or
- copy the prod `db.sqlite` from a Phase 0 backup into `dev_root\dev_data\` and
  point `VIDEO_DIRECTORY` at a folder with matching clips.

## Build stamp in dev

`pnpm dev` builds show `nuko dev` in the sidebar version box (no `VITE_NUKO_VERSION`).
`/api/health` reports `build_sha: dev` etc. Only the CI image bakes real values.
