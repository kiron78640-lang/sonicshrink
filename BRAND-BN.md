# SonicShrink Pro • নতুন যাচাই

## সম্পন্ন
- পুরোনো icon রেখেই 390px-এ নাম 16→18px, desktop-এ 22→24.75px। PRO 39×20→26×13.5px, PDF-এ 37→26px। 320, 360, 390, 768, 1024, 1440-এ হেডার মাপা হয়েছে। 320-এ action থেকে 11px দূরত্ব।
- Hero-তে local file বাছার পর আলাদা Play লাগে। দুটি frequency-তে FFT পরিবর্তন, hidden tab, reduced motion ও pointer test। এক সেকেন্ডে 1440/390/360 viewport-এ 54/31/20 draw। এটি Chromium-এর ক্ষণিক নমুনা। প্রকৃত ফোনের তাপ, ব্যাটারি বা স্থায়ী FPS যাচাই হয়নি।
- Video Compressor-এ seek, Set in/out ও Play cut, PDF-এ একবারে একটি page render ও navigation, on-device upscale শেষে Original/Result slider। PDF ও ভিডিও দিয়ে tests/editor.py এবং PNG download ও comparison, PDF text search দিয়ে tests/local-ai.py যাচাই।
- npm test (build, routes, browser), release.mjs, workspace.py, hero-wave.py পাস। ৩ মাপ × ২ theme × ১৭ view-এ document overflow নেই। বাছাই করা screenshot দেখা হয়েছে। backend-এ ২০ test এবং isolated pull/rollback-এ ৭ test পাস। npm audit-এ দুই lockfile-এ পরিচিত vulnerability ০। এটি পূর্ণ penetration test নয়।
- Backend RAM admission ও temporary RAM disk-এর সিদ্ধান্তে process limit বিবেচনা করে। Local FFmpeg, Whisper ও cutout test পাস।

## বাস্তব ছবি
lovell/sharp c9234b9-এর test/fixtures/2569067123_aca715a2ee_o.jpg থেকে কেন্দ্রের crop Lanczos দিয়ে ছোট করে পুনর্গঠন। Chromium CPU, একবার করে, worker থেকে PNG পাওয়া পর্যন্ত। Linux-এ Playwright ও Chromium child RSS প্রতি 250ms যোগ করা হয়েছে। shared page একাধিকবার গোনা হতে পারে। এটি শুধু model memory নয়। পুনরায় মাপতে preview চালু রেখে Pillow, psutil ও Playwright সহ python3 tests/photo-bench.py PHOTO চালান।

|স্কেল|আউটপুট|সময় s|peak MiB|RDN PSNR dB|Lanczos dB|
|---|---|---:|---:|---:|---:|
|2×|1536×1152|12.578|918|41.53|42.72|
|4×|1536×1152|16.542|932|33.60|34.47|
|6×|1152×864|16.870|956|30.05|30.70|
|8×|1536×1152|15.695|957|28.73|29.25|

প্রতিটি সারিতে একই target-এর দুই পদ্ধতির মান তুলনীয়। PSNR বেশি ভালো। এই ছবিতে RDN-এর সুবিধা প্রমাণিত হয়নি। পূর্ণ ৬ MP ছবিকে ৮ গুণ করা হয়নি। ৬× হলো ৮× থেকে resample। ২×/৪× UI-তে আছে। ৬×/৮× কেবল lab। FP16 ফল backend research/KAGGLE-BN.md-তে।

## আংশিক
- পূর্বের workspace, studio filter, expand ও fullscreen ব্যবহৃত হয়েছে। অডিও, ইমেজ, AI Photo, Product, Background, OCR, Cutter, GIF ও Shrinky-এর এই রাউন্ডে নতুন পূর্ণাঙ্গ editor তৈরি হয়নি। PDF thumbnail strip, multi-track video ও সব reference-এর pixel-level মিল যাচাই বাকি।
- Image enhancement, denoise ও product compositing আছে। এগুলোকে generative product photography, neural restoration বা voice separation ধরা হয়নি। Smart optimization-এর সর্বজনীন quality guarantee নেই।
- Local PDF text search ও tool suggestions কাজ করে। private preview-তে production connection বন্ধ। Live multilingual model chat, image/document understanding এবং quota যাচাই বাকি।

## বাকি ও বাধা
- Voice separation ও neural restoration-এর পরীক্ষিত model নেই। Kaggle T4 access এবং Oracle ARM-এর বাস্তব concurrency, transfer ও p95 benchmark বাকি।
- Firebase sign-in, live reviews, cloud credits, installed PWA update, বাস্তব ফোনে share ও সব ভাষার পূর্ণ end-to-end যাচাই হয়নি। Cloudflare Worker ও runtime key দরকার। backend REVIEW-BN.md দেখুন।
- Production hosting origin, manual approval, backup restore ও rollback rehearsal অনুমোদনের পর staging-এ করতে হবে। কোনো live পরিবর্তন করা হয়নি।
