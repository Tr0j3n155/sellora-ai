#!/bin/bash
# SQLite online backup + restore validation for Sellora AI.
# Usage:
#   backup.sh <target-dir>            → db/custom.db snapshot + integrity check
#   backup.sh restore <backup-file> <target-file>  → restores + row-count validation
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="$ROOT/db/custom.db"

backup() {
  local target_dir="$1"
  mkdir -p "$target_dir"
  local stamp
  stamp=$(date +%Y%m%d-%H%M%S)
  local out="$target_dir/sellora-$stamp.db"
  # .backup uses SQLite's online backup API — consistent even while the app writes
  python3 - "$DB" "$out" <<'EOF'
import sqlite3, sys
src, dst = sys.argv[1], sys.argv[2]
s = sqlite3.connect(src)
d = sqlite3.connect(dst)
s.backup(d)
d.close(); s.close()
print(f"backup written: {dst}")
EOF
  # integrity + count validation on the backup itself
  python3 - "$out" <<'EOF'
import sqlite3, sys, json
con = sqlite3.connect(sys.argv[1])
integrity = con.execute("PRAGMA integrity_check").fetchone()[0]
tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
counts = {t: con.execute(f"SELECT COUNT(*) FROM \"{t}\"").fetchone()[0] for t in sorted(tables)}
total = sum(counts.values())
con.close()
assert integrity == 'ok', f"integrity check failed: {integrity}"
print(json.dumps({"integrity": integrity, "tables": len(tables), "rows": total}))
EOF
  gzip -f "$out"
  echo "backup complete: $out.gz"
}

restore() {
  local src="$1" dst="$2"
  gunzip -k "$src" 2>/dev/null || true
  local plain="${src%.gz}"
  python3 - "$plain" "$dst" <<'EOF'
import sqlite3, sys
src, dst = sys.argv[1], sys.argv[2]
s = sqlite3.connect(src)
d = sqlite3.connect(dst)
s.backup(d)
d.close(); s.close()
print(f"restored to {dst}")
EOF
  python3 - "$dst" "$plain" <<'EOF'
import sqlite3, sys, json
dst, src = sys.argv[1], sys.argv[2]
def counts(path):
    con = sqlite3.connect(path)
    tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    out = {t: con.execute(f"SELECT COUNT(*) FROM \"{t}\"").fetchone()[0] for t in sorted(tables)}
    con.close(); return out
a, b = counts(src), counts(dst)
assert a == b, f"row counts differ after restore: {a} vs {b}"
print(json.dumps({"restore_validated": True, "tables": len(a), "rows": sum(a.values())}))
EOF
}

case "${1:-}" in
  restore) restore "$2" "$3" ;;
  *) backup "${1:-$ROOT/db/backups}" ;;
esac
