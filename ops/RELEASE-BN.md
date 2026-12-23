# SonicShrink Pro রিলিজ ও পুনরুদ্ধার

## ১। একবারের জন্য অ্যাক্সেস ও ব্যাকআপ

- GitHub → kiron78640-lang/sonicshrink → Settings → Pages-এ বর্তমান main / ও custom domain লিখে রাখুন। Actions → pages-build-deployment → আগের সফল run-এর github-pages artifact ডাউনলোড করে আলাদা স্থানে extract করে পরীক্ষা করুন। না থাকলে বর্তমান হোস্টের asset snapshot নিন। শুধু Git archive যথেষ্ট নয়।
- Cloudflare → Workers & Pages → sonicshrink → Deployments থেকে ১০০% active version UUID, Settings → Domains & Routes, Bindings ও Compatibility settings সংরক্ষণ করুন। বিদ্যমান Worker না থাকলে বা এটি আলাদা API Worker হলে এই workflow চালাবেন না। এটির জন্য আগে staging-এ ASSETS-সহ আলাদা frontend Worker যাচাই করুন। Cloudflare-এ weartrendora.com এর বিদ্যমান frontend Worker route নিশ্চিত করুন। API বা AI Worker এই workflow দিয়ে প্রতিস্থাপন করবেন না।
- Oracle Console → Compute → Instances → free-arm-server → Boot volume ও সংযুক্ত Block volumes শনাক্ত করুন। চলতি ডেটার consistent backup নিন। অতিরিক্ত খরচের সম্ভাবনা থাকলে cloud snapshot নেবেন না। ব্যক্তিগত encrypted storage-এ config, DB-এর নিজস্ব consistent export, uploads ও state সংরক্ষণ করুন। Cloudflare D1/KV/Durable Object থাকলে তাদেরও আলাদা export ও staging restore পরীক্ষা করুন। গোপন ফাইল GitHub-এ দেবেন না।
- SSH-তে PM2 মালিক হিসেবে, backend ZIP extract করে ops যে ফোল্ডারে আছে সেখানে যান। নিচের diagnostics কোনো service restart করে না। পরে configuration archive নিজের encrypted backup-এ সরিয়ে নিন।

~~~bash
bash ops/check-host.sh
umask 077
backup="$HOME/sonic-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$backup"
test -f "$HOME/.pm2/dump.pm2" && cp "$HOME/.pm2/dump.pm2" "$backup/"
sudo tar -C / -czf - etc/nginx etc/systemd/system > "$backup/system.tgz" && tar -tzf "$backup/system.tgz" >/dev/null
tar -C "$HOME" -czf "$backup/api.tgz" sonicshrink-api && tar -tzf "$backup/api.tgz" >/dev/null
sha256sum "$backup"/* > "$backup/SHA256"
~~~

প্রথমে disk space দেখুন। $HOME/sonicshrink-api ভিন্ন হলে প্রকৃত path ব্যবহার করুন। DB ও বাইরের state এই tar-এ নাও থাকতে পারে। staging-এ restore, signed-in upload → process → download, cancellation, API CORS এবং rollback পরীক্ষা না হওয়া পর্যন্ত production ধাপে যাবেন না।

## ২। Oracle pull configuration

GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token। শুধু sonicshrink-backend- repo, Contents Read-only, Actions Read-only, Metadata Read-only। টার্মিনালের গোপন prompt-এ দিন। আগে agent থাকলে পুরোনো timer ও pending recovery যাচাই করে একই agent আপডেট করুন। দ্বিতীয় agent চালাবেন না। প্রথমবারের জন্য backend ZIP-এর root থেকে নিচের কমান্ড ব্যবহার করুন।

~~~bash
(
set -eu
umask 077
D="$HOME/.sonic-pull"
test ! -e "$D" || { echo 'Existing agent detected. Inspect before updating.'; exit 1; }
mkdir -m 700 "$D"
cp -R ops "$D/ops"
chmod 700 "$D/ops/askpass"
realpath "$HOME/sonicshrink-api" > "$D/api-dir"
read -rsp 'GitHub read-only token: ' token; echo
printf '%s\n' "$token" > "$D/github.token"
unset token
chmod 600 "$D/github.token"
cmp ops/approve-backend.yml .github/workflows/approve-backend.yml
cmp ops/python-lock backend/requirements.txt
)
~~~

Node 22.16+/24, Python 3.11+, Git, curl, FFmpeg, ffprobe, npm, PM2 এবং বর্তমান API dependencies লাগবে। PM2 fork mode-এ reload সাময়িক restart করতে পারে। active jobs drain করুন। baseline hash mismatch হলে সরাসরি hash বদলাবেন না। live source-এর diff যাচাই করে reconcile করুন।

## ৩। GitHub এবং Cloudflare

- Cloudflare → My Profile → API Tokens → Create Custom Token → Account → Workers Scripts → Edit, নির্দিষ্ট account only। Route পরিবর্তনের permission লাগবে না। GitHub frontend repo → Settings → Environments → New environment → sonic-production → Deployment branches → Selected branches → main। বিনামূল্যে পাওয়া গেলে required reviewer দিন। Environment secrets-এ CLOUDFLARE_API_TOKEN ও environment variables-এ CLOUDFLARE_ACCOUNT_ID দিন। SAFETY_SHA আপাতত খালি রাখুন। GitHub Actions-এর paid overage বন্ধ রাখুন। private repo-তে included minutes না থাকলে থামুন।
- Settings → Pages → Build and deployment → Source → GitHub Actions। বর্তমান domain, HTTPS ও আগের site সচল আছে যাচাই করুন। Legacy main / চালু থাকলে frontend merge করবেন না। ops/approved-pages.yml পুরোনো template, এটি সক্রিয় করবেন না। নতুন release-worker.yml কেবল বিদ্যমান Cloudflare Worker ও ASSETS প্রকাশ করে, GitHub Pages-কে sync করে না।
- প্রথমে backend PR #6 checks ও review শেষ হলে merge করুন। এটি production approval পাঠায় না। তারপর VPS-এ PM2 মালিকের shell-এ প্রথমবার arm করুন।

~~~bash
python3 "$HOME/.sonic-pull/ops/pull.py" backend --arm
~~~

- Backend repo → Actions → Approve backend production → Run workflow → main → DEPLOY ও সদ্য merge করা main-এর ৪০ অক্ষরের commit SHA দিন। সফল হলে এক ঘণ্টার মধ্যে চালান।

~~~bash
python3 "$HOME/.sonic-pull/ops/pull.py" backend
bash "$HOME/.sonic-pull/ops/check-host.sh"
~~~

স্বয়ংক্রিয় polling চাইলে PM2 মালিকের crontab -e থেকে নিচের একটিমাত্র লাইন যোগ করুন। আগে command -v node npm pm2 দেখে প্রকৃত PATH বসান। প্রথমে manual run যাচাই করুন।

~~~cron
*/3 * * * * /bin/bash -lc 'python3 "$HOME/.sonic-pull/ops/pull.py" backend' >> "$HOME/.sonic-pull/poll.log" 2>&1
~~~

- signed-in upload ও download নিশ্চিত হলে frontend PR #12 merge করুন। নতুন main SHA environment variable SAFETY_SHA-তে দিন। Actions → Release verified Worker and site → Run workflow → main, একই SHA, আগের 100% Worker version UUID ও DEPLOY। শেষে SAFETY_SHA সরান। production-এ আগে থেকেই sonicshrink Worker ও domain সংযুক্ত না থাকলে deploy ব্যর্থ হবে।
- backend-এর tools/MP3 probe ব্যর্থ হলে rollback চলে। interrupted backend.pending থাকলে পুনরায় একই pull command চালান। পরে manual rollback দরকার হলে polling থামিয়ে সঠিক backup directory বেছে নিন। নতুন user data overwrite করবেন না।

~~~bash
cd "$HOME/.sonic-pull/ops"
ls -dt ../backend-*/
read -rp 'Verified backup directory: ' restore
python3 -c 'import pull,sys; p=pull.Path(sys.argv[1]).resolve(); assert p.parent==pull.HOME and p.name.startswith("backend-") and not (pull.HOME/"backend.pending").exists(); pull.rollback("backend",p)' "$restore"
~~~

- Worker smoke ব্যর্থ হলে workflow আগের version ফেরানোর চেষ্টা করে। job বন্ধ হয়ে গেলে বা পরবর্তী signed-in test ব্যর্থ হলে Cloudflare → Deployments → আগের version → Roll back / Deploy 100%। Cache → Configuration → Custom Purge-এ বদলানো URLs purge করুন। API বা DB-এর rollback আলাদা। Worker পরিবর্তনের সময় নতুন version এসে গেলে automatic overwrite নিষিদ্ধ।

## ৪। ঐচ্ছিক যাচাই

Google AI Studio → Usage & Billing ও Groq Console → Settings → Billing / Limits-এ সংশ্লিষ্ট project-এর free plan, paid overage বন্ধ এবং model limits যাচাই করুন। SONIC_FREE_AI=0 রাখুন। Cloud runtime-এর keys Oracle-এ নিজে থেকে যায় না। প্রয়োজনে PM2 মালিকের private env file (600) ব্যবহার করুন। AI Worker source, Firebase ID ও App Check validation এবং per-user Durable Object binding ছাড়া production credit policy অনুমোদন করবেন না।

Google Search Console → weartrendora.com → Sitemaps → sitemap.xml জমা দিন কেবল live ১২টি URL নিশ্চিত হলে। Pages → Duplicate ও Not found → URL Inspection → Test live URL-এ প্রভাবিত উদাহরণ ঠিক হলে Validate fix করুন। Full user বা Owner লাগবে। GA4 → Admin → Events / Key events-এ সফল export বনাম media_download_started ও automatic file_download DebugView-তে মিলিয়ে নিন। একই conversion দুবার গণনা করবেন না। Editor access-এ Data streams → Web → Configure tag settings → Define internal traffic, তারপর Data filters → Internal traffic → Testing। যাচাই ছাড়া Active করবেন না।
