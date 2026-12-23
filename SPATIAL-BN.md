# SonicShrink Pro • পর্যালোচনার চেকলিস্ট

PR #12 এবং #6-এর আগের সংস্করণ থেকে এই পরিবর্তন। সক্রিয় production release নয়।

| Master Prompt | বাস্তবে যা আছে ও বাকি যাচাই |
|---|---|
| ১. পুরোনো ত্রুটি | আগের video size guard, fonts, retry, expiry, batch, PDF password ও proxy পরিবর্তন রাখা হয়েছে। browser test পাস। live Firestore rules, Nginx, qpdf sandbox, upload speed ও সব cancel race যাচাই বাকি। |
| ২. ডিজাইন | প্রকাশকের UI UX Pro Max generator 8509e35 দিয়ে Liquid Glass ভিত্তি। design-system/MASTER.md-তে সামঞ্জস্য করা হয়েছে। নতুন hero, desktop quick grid, mobile strip, studio filter, contextual toolbar, full screen, chat sheet ও editor surfaces। সব editor-এর timeline, PDF thumbnail sidebar ও একেবারে নতুন internal layout সম্পূর্ণ নয়। |
| ৩. Shrinky | স্থানীয় গাইড ও PDF থেকে প্রাসঙ্গিক অংশ খোঁজা, prompt shortcut, chat history, stop, retry, copy। PDF থেকে সর্বোচ্চ ২০ পৃষ্ঠা বা ২৪ হাজার অক্ষর। Scan হলে OCR প্রয়োজন। অফলাইনে general LLM নেই। |
| ৪. Provider | Gemini ও Groq streaming এবং explicit consent। Gemini-তে ছবি, লেখালেখি, OCR correction, subtitle translation ও document classification-এর code path। account quota ও বর্তমান শর্ত যাচাই হয়নি। Cloud secrets অনুপস্থিত। ব্যবহারকারীর অনুমতি ছাড়া অন্য provider-এ তথ্য যায় না। |
| ৫. Kaggle | research/optimize.py-তে offline TorchScript export ও MatMul/Gemm quantization এবং CPU run। x86-তে U²-Net-এর synthetic input median ১৮৫.৬ ms। Kaggle GPU/TPU বা ARM test হয়নি। ONNX conversion dependency অনুপস্থিত। |
| ৬. Credit | ব্যবহারকারীভিত্তিক style wallet module পাঁচটি সফল কাজ, সর্বোচ্চ দশ, ব্যর্থতায় release। Cloudflare Worker-এর source ও binding অনুপস্থিত, পুরোনো wallet এখনও live। নতুন quota-based tools-এর পৃথক UID reconciliation বাকি। স্থানীয় upscale ও server batch cutout-এ daily credit নেই। Cloud বিকল্পে আগের নিয়ম আছে। |
| ৭. Advanced AI | RDN ২× PNG সরাসরি browser worker-এ। সর্বোচ্চ ১,০৪৮,৫৭৬ input pixels, শনাক্ত low-memory-তে ২৬২,১৪৪ এবং প্রতি পাশে ২০৪৮। ৬×/৮× করলে আউটপুট যথাক্রমে ৩৬/৬৪ গুণ pixels। যাচাইকৃত weights, লাইসেন্স ও quality benchmark ছাড়া বড় upscale, restoration, colorization, vocal separation ও AI video enhancement চালু হয়নি। Noise ও podcast filter, transcription, subtitle ও contact sheet আছে। স্বয়ংক্রিয় scene detection, caption styling ও 4K throughput যাচাই বাকি। |
| ৮. Oracle | Local inference thread cap তিন। research/benchmark.cjs-এ synthetic 1200×900 WebP upload থেকে download। x64 এক কাজ ৩৫৯ ms, দুই ১৮৪–১৮৯ ms, চার ২৮৭–৪২২ ms। warm-up ভিন্ন, একবারের sample, capacity estimate নয়। |
| ৯. Performance | On-demand model, worker termination, overlapping tiles, single-thread WASM, motion preference, low-memory guard। বাস্তব ১ GB ফোন, iOS Safari, FPS, ETA accuracy ও দীর্ঘ session profiling বাকি। |
| ১০. Utility | পূর্বের Favorites, Presets, TXT detector, JPEG GPS, A4, PDF comparison, audio levels, subtitles ও exact duplicates বজায়। audio levels পূর্ণ LUFS নয়। ব্যক্তিগত compression recommendation ও স্থায়ী cross-device history বাকি। |
| ১১. Admin | বর্তমান restricted usage dashboard রাখা। পরবর্তী ধাপে verified admin role, audit log, daily/monthly aggregate, credits, feedback, job metrics ও deployment history। Production access যাচাই হয়নি। |
| ১২. SEO | ৮২ URL metadata, manifest ও offline checks পাস। Google index, analytics consent, review moderation ও search performance বাহ্যিক যাচাই বাকি। |
| ১৩. Deployment | ops/approved-pages.yml ও backend ops/approve-backend.yml নিষ্ক্রিয়। Backend-এ approval SHA, HTTPS pull, backup, health ও rollback simulation। Pages workflow আগের SHA থেকে recovery artifact তৈরি করে, byte-for-byte live backup নয়। প্রথমে বর্তমান সাইট আলাদাভাবে সংরক্ষণ, অনুমোদিত baseline-এ sonic-release.txt, Pages source Actions, protected environment এবং একক publisher দরকার। main/root-এ সরাসরি merge বিপজ্জনক। Cloudflare-এ একই site-এর দ্বিতীয় publisher চালাবেন না। |
| ১৪. খরচ | paid API, subscription ও billing নিষ্ক্রিয়। ভবিষ্যৎ provider/Actions/Workers quota যাচাই ছাড়া শূন্য খরচের নিশ্চয়তা নেই। |
| ১৫. যাচাই | clean npm ci --omit-optional --ignore-scripts, build, npm test, release gate, workspace ও local AI browser tests পাস। npm audit-এ frontend-এর পরিচিত vulnerability শূন্য। Backend ১৯ ও pull simulation ৭ পাস। পুরো production end-to-end হয়নি। |
| ১৬. নিয়ন্ত্রণ | দুই Draft PR। কোনো production database, VPS installation, PM2 restart, live release বা merge হয়নি। |

## প্রিভিউ

শুধু পরীক্ষার জন্য ছোট অ-ব্যক্তিগত ফাইল ব্যবহার করুন। Firebase, analytics ও অন্য external request CSP দিয়ে বন্ধ। Preview-এর uploaded test file আলাদা অস্থায়ী server-এ যায়। On-device AI-তে প্রথমবার model download দরকার। Preview server বন্ধ হলে URL কাজ করবে না।
