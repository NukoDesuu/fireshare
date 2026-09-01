# nuko-build — local dev setup

Windows dev notes for the fork. Upstream's `run_local.sh` is bash + assumes Linux;
this is the Windows-native path.

## Toolchain

- Python 3.13 (`python` on PATH)
- Node 22 + **pnpm** 10 (dev tooling standardised on pnpm for this fork)

## Frontend (Vite dev server)

```powershell
cd app\client
pnpm install          # first time; esbuild postinstall is allowed via pnpm-workspace.yaml
pnpm dev              # -> http://localhost:3000  (alias of `pnpm start`)
```

Vite proxies `/api`, `/w/`, `/i/` to `http://localhost:3001` (the Flask backend) —
see `vite.config.js`. So run the backend on 3001.

## Backend (Flask)

`python-ldap` (optional LDAP auth, unused) needs MSVC build tools on Windows and
will fail. Install everything else:

```powershell
cd <repo root>
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
# requirements minus python-ldap:
(Get-Content app\server\requirements.txt) -notmatch 'python-ldap' | Set-Content .venv-requirements.txt
pip install -r .venv-requirements.txt
pip install --no-deps -e app\server      # --no-deps so it doesn't re-pull python-ldap
```

Run it (PowerShell — `.env.dev` is bash syntax, set vars manually or use a .ps1):

```powershell
$env:FLASK_APP        = "app/server/fireshare:create_app()"
$env:FLASK_DEBUG      = "1"
$env:ENVIRONMENT      = "dev"
$env:SECRET_KEY       = "dev-test-key"
$env:DOMAIN           = ""
$env:THUMBNAIL_VIDEO_LOCATION = "50"
$env:DATA_DIRECTORY      = "$PWD\dev_root\dev_data"
$env:VIDEO_DIRECTORY     = "$PWD\dev_root\dev_videos"
$env:IMAGE_DIRECTORY     = "$PWD\dev_root\dev_images"
$env:PROCESSED_DIRECTORY = "$PWD\dev_root\dev_processed"
$env:ENABLE_TRANSCODING  = "false"
$env:STEAMGRIDDB_API_KEY = ""
$env:ADMIN_USERNAME      = "admin"
$env:ADMIN_PASSWORD      = "admin"
$env:DEMO_MODE           = "false"

mkdir dev_root\dev_data, dev_root\dev_videos, dev_root\dev_processed, dev_root\dev_images -Force
python -m flask db upgrade
python -m flask run --host=127.0.0.1 --port=3001
```

### KNOWN WINDOWS ISSUE (unresolved)

`fireshare/__init__.py` `atomic_write()` does `os.replace(tmp, target)` for
`config.json`. On Windows this throws `PermissionError: [WinError 5] Access is
denied` — likely a Defender/indexer handle race on the temp file, or NTFS
replace-while-locked. Options:
  1. Run the backend under **WSL** instead (sidesteps it entirely) — recommended.
  2. Add a retry loop / `time.sleep` fallback in `atomic_write` for `os.replace`
     (would be a legit nuko-build fix; upstream would probably take the PR too).
  3. Exclude the repo dir from Windows Defender real-time scanning.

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
