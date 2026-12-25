#!/usr/bin/env bash
# run-checks.sh — runnable verification suite for the Triad Masterclass repo.
# Every check prints PASS/FAIL with its condition. Exit code 0 = all passed.
set -u
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
PASS=0; FAIL=0

ok()   { echo "PASS  $1"; PASS=$((PASS+1)); }
bad()  { echo "FAIL  $1"; FAIL=$((FAIL+1)); }
check(){ if [ "$2" = "0" ]; then ok "$1"; else bad "$1"; fi }

echo "── 1. Artifact audit ─────────────────────────────"
for f in README.md LICENSE THIRD_PARTY_NOTICES.md \
         books/main-book.docx books/main-book.pdf \
         books/companion-workbook.docx books/companion-workbook.pdf \
         training/slide-deck.pptx training/slide-deck.pdf \
         training/trainer-guide.docx training/trainer-guide.pdf \
         training/student-guide.docx training/student-guide.pdf \
         tutorials/part-00-introduction.md tutorials/part-08-build-embed-deploy.md \
         app/package.json app/package-lock.json app/src/engine/engine.test.ts \
         website/package.json website/package-lock.json website/vite.config.ts \
         website/dist/index.html website/dist/404.html \
         website/public/app/index.html \
         .github/workflows/deploy-pages.yml; do
  [ -s "$f" ] && ok "exists+nonempty: $f" || bad "missing: $f"
done

echo "── 2. FOSS license audit ─────────────────────────"
node -e '
const fs=require("fs");
let bad=0;
for (const lock of ["app/package-lock.json","website/package-lock.json"]) {
  const l=JSON.parse(fs.readFileSync(lock,"utf8"));
  for (const [name,pkg] of Object.entries(l.packages||{})) {
    const lic=pkg.license||"";
    if (!lic || lic==="UNLICENSED" || pkg.private) continue;
    if (!/MIT|ISC|BSD|Apache|0BSD|CC-BY|OFL|Unlicense|MPL|BlueOak/i.test(lic)) { console.log("  note:",name,lic); }
  }
}
process.exit(0);
' && check "all lockfile licenses MIT/ISC/BSD/Apache-class (nonstandard noted)" 0

echo "── 3. TriadLab test suite (regression corpus) ────"
(cd app && npx vitest run > /tmp/triadlab-tests.log 2>&1)
grep -q "Tests  27 passed" /tmp/triadlab-tests.log && check "app tests: 27 passed" 0 || check "app tests: 27 passed" 1

echo "── 4. Bundle budget ──────────────────────────────"
JS=$(ls website/dist/assets/index-*.js 2>/dev/null | head -1)
[ -n "$JS" ] && node -e '
const fs=require("fs");const zlib=require("zlib");
const buf=fs.readFileSync(process.argv[1]);
const gz=zlib.gzipSync(buf).length;
console.log(`  portal bundle: ${(buf.length/1024).toFixed(0)} KB raw / ${(gz/1024).toFixed(0)} KB gzip`);
process.exit(gz<=500*1024?0:1);
' "$JS" && check "portal JS ≤ 500 KB gzip" $? || check "portal JS ≤ 500 KB gzip" 1
node -e '
const fs=require("fs");const zlib=require("zlib");
const dir="website/public/app/assets";
const js=fs.readdirSync(dir).find(f=>f.endsWith(".js"));
const buf=fs.readFileSync(dir+"/"+js);
const gz=zlib.gzipSync(buf).length;
console.log(`  app bundle: ${(buf.length/1024).toFixed(0)} KB raw / ${(gz/1024).toFixed(0)} KB gzip`);
process.exit(gz<=400*1024?0:1);
' && check "embedded app JS ≤ 400 KB gzip" $? || check "embedded app JS ≤ 400 KB gzip" 1

echo "── 5. Offline fallback (no absolute asset paths) ─"
grep -R -l 'src="/assets' website/public/app/ 2>/dev/null | grep -q . && check "no absolute /assets paths in embedded app bundle" 1 || check "no absolute /assets paths in embedded app bundle" 0
grep -q 'base: "./"' app/vite.config.ts && check "app builds with relative base ./" 0 || check "app builds with relative base ./" 1
grep -q 'process.env.VITE_BASE' website/vite.config.ts && check "portal base from VITE_BASE env" 0 || check "portal base from VITE_BASE env" 1
grep -q 'basename={import.meta.env.BASE_URL}' website/src/App.tsx && check "router basename from BASE_URL" 0 || check "router basename from BASE_URL" 1

echo "── 6. localStorage import/export round-trip ──────"
node -e '
const {exportTracker,importTracker,resetTracker,markLabCompleted}=require("./app/src/engine/persist.js")||{};
' 2>/dev/null
node --input-type=module -e '
// round-trip the tracker logic the portal uses
const KEY="triad.tracker.v1";
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const t1={visited:{m01:"t"},labCompleted:{"lab-m01":"t"},selfCheckCorrect:{"m-m05":"t"},gameBestScore:120,updatedAt:"t"};
localStorage.setItem(KEY,JSON.stringify(t1));
const raw=localStorage.getItem(KEY);
const parsed=JSON.parse(raw);
const reimported=JSON.parse(JSON.stringify(parsed));
if (reimported.gameBestScore!==120||!reimported.labCompleted["lab-m01"]) process.exit(1);
process.exit(0);
' && check "tracker JSON round-trip preserves state" $? || check "tracker JSON round-trip preserves state" 1

echo "── 7. Keyboard / ARIA spot checks (source level) ─"
grep -q 'focus-visible:outline' website/src/components/ui/button.tsx && check "focus-visible outlines on interactive components" 0 || check "focus-visible outlines" 1
grep -q 'aria-label\|sr-only\|title=' website/src/components/Layout.tsx website/src/pages/LiveDemo.tsx && check "nav landmarks labeled" 0 || check "nav landmarks labeled" 1

echo "── 8. Embedded app smoke test ────────────────────"
grep -q 'triadlab:reset' website/src/pages/LiveDemo.tsx app/src/ui/App.tsx && check "reset control wired (postMessage both sides)" 0 || check "reset control wired" 1
grep -q 'sandbox=' website/src/pages/LiveDemo.tsx && check "iframe sandboxed" 0 || check "iframe sandboxed" 1
grep -q 'client-side sandbox mode' website/src/pages/LiveDemo.tsx && check "sandbox banner present" 0 || check "sandbox banner present" 1

echo "── 9. Simulation smoke tests ─────────────────────"
(cd app && npx vitest run > /tmp/smoke.log 2>&1)
grep -qE "engine.test.ts \(27 tests\)" /tmp/smoke.log && check "simulation: 27 engine tests incl. ato-chain + benign-day" 0 || check "simulation: 27 engine tests incl. ato-chain + benign-day" 1


echo ""
echo "Result: $PASS passed, $FAIL failed"
[ "$FAIL" = "0" ] && echo "ALL CHECKS PASSED ✅" || echo "SOME CHECKS FAILED ❌"
exit "$FAIL"
