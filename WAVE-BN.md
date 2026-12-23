# SonicShrink Pro • Wave review

বর্তমান কাজ আগের SPATIAL-BN.md ও backend REVIEW-BN.md-এর পরের ধাপ। শুধু ব্যক্তিগত preview ও upgrade/free-media branch। নিচের ফল test পরিবেশের।

## যা চালিয়ে দেখা হয়েছে

- হোমের পুরোনো ellipse geometry এখন Canvas-এ ১২ সেকেন্ডের periodic motion। Desktop pointer, theme, reduced motion, tab visibility, viewport ও route অনুসরণ করে। অডিও শুনতে Choose a file-এর পাশে wave চিহ্ন চাপুন। নতুন preview-তে স্থানীয় audio file সরাসরি Web Audio Analyser-এ যায়। সম্পাদক খুললে হোমের preview বন্ধ হয়ে blob ও context মুক্ত হয়। আলাদা editor-এর player এই হোম canvas-এ সংযুক্ত নয়।
- Chromium-এ এক সেকেন্ডে desktop ৬১ ও mobile ৩০ draw দেখা গেছে। lite test-এ ২০। লক্ষ্য ৬০/৩০/২৪, যন্ত্রভেদে ফল আলাদা। ১৭২ ও ২৭৫৬ Hz WAV-তে FFT বিন ১–২ থেকে ৩১-এ গেছে। viewport-এর বাইরে, reduced motion ও পরীক্ষায় visibilitychange পাঠানোর পর draw বন্ধ হয়েছে। বাস্তব iPhone বা ১ GB ফোনের benchmark হয়নি।
- Desktop-এ একই studio switcher ভেতরে গুটিয়ে থাকে। GIF width, frame rate, MP3 bitrate ও cutter finishing-এর controls মূল engine field ব্যবহার করে। ৩ viewport-এ ৬৪০ px এবং Fade নির্বাচন পরীক্ষা হয়েছে। AI, Product, image, background, PDF, OCR ও media workspace-এ shared layout বদলানো হয়েছে। আগের সব editor সম্পূর্ণ পুনর্নির্মাণ, PDF thumbnail sidebar অথবা নতুন পূর্ণ video timeline শেষ হয়নি।
- ৩৯০×৮৪৪, ৭৬৮×১০২৪ ও ১৪৪০×৯০০ viewport-এ ১৭টি view-এর light/dark screenshot। পরীক্ষিত route-এ document horizontal overflow পাওয়া যায়নি। সব screenshot-এর প্রতিটি অংশ হাতে যাচাই হয়নি।
- টাইলভিত্তিক RDN ২×, দুই ধাপে ৪×। ৯৬×৬৪ test card থেকে বাস্তব PNG। ২× ৪৫১ ms, ৪× ৯৩৮ ms। পরীক্ষামাত্র ৬× ৩৫০৭ ms (৮× থেকে resample), ৮× ৩৪১৩ ms। প্রতিটি একবারের সময়, বড় ছবির estimate নয়। ৬×/৮× সাধারণ UI-তে নেই। ৪× input প্রায় ০.২৬ MP বা lite-এ ০.০৬৫ MP, চওড়া বা লম্বা সর্বোচ্চ ১০২৪ px। Alpha সংরক্ষিত। Local upscale ও server cutout-এ কোনো দৈনিক credit নেই, পুরোনো Cloud editor-এর limit বহাল।
- Local PDF extraction, RDN PNG download, filter, backend upload, download, Whisper ও high-resolution cutout পরীক্ষা পাস। OCR export-এর browser test-এ test response ব্যবহৃত হয়। Firebase sign-in, paid billing status, live reviews, Cloudflare credits ও real external AI call যাচাই করা হয়নি।
- npm test পাস, ৮২ URL metadata এবং ১২ route-সহ browser checks। Backend ১৯/১৯। sharp-এর high severity advisory-এর জন্য ০.৩৫.৬ নেওয়া হয়েছে। frontend ও backend npm audit-এ পরিচিত vulnerability শূন্য। এটি পূর্ণ security audit নয়।
- Kaggle notebook-এর Python চালানো হয়েছে স্থানীয় x86 CPU-তে। Synthetic mask IoU মূল মডেলে ০.৯৯৬১, FP16-এ ০.৯৯৬৬, INT8-এ ০.৩১০৮। মূল ৪.৫৭ MB, FP16 ২.৩৭ MB, INT8 ১.৩২ MB। INT8 গ্রহণযোগ্য নয়। বাস্তব চুল, পোশাক, স্বচ্ছ বস্তু, ARM ও Kaggle GPU-এর পরীক্ষা বাকি। আলাদা ONNX SR checkpoint ও TorchScript input সরবরাহ করা হয়নি।

## বাকি ও প্রয়োজনীয় access

১. Active Cloud environment-এর status এবং process-এ GEMINI_API_KEY ও GROQ_API_KEY binding পাওয়া যায়নি। একই environment-এর runtime binding যাচাই করে নতুন session-এ প্রয়োগ করতে হবে। কোনো key চ্যাটে দেবেন না। Billing বন্ধ, account quota, ব্যবহারবিধি ও supported model যাচাই না হওয়া পর্যন্ত provider বন্ধ। স্থানীয় guide ও extractive PDF search সাধারণ LLM নয়।
২. বর্তমান Cloudflare AI Worker-এর /api/edit, /api/credits, Firebase verification ও storage binding-এর source প্রয়োজন। UID wallet module live নয়। ৫–১০ সফল style, retry recovery ও আলাদা নতুন AI quota production-এ কার্যকর নয়।
৩. Oracle ARM staging-এ অনুমোদিত আলাদা run ছাড়া throughput, concurrent user সংখ্যা, upload/download speed ও memory guarantee দেওয়া যায় না। Voice separation, photo restoration, generative product shoot ও heavy video enhancement release হয়নি।
৪. Production-এ main/root Pages source বদলের আগে baseline artifact, protected manual approval, single publisher ও recovery rehearsal লাগবে। ops/approved-pages.yml ও backend ops/approve-backend.yml নিষ্ক্রিয়। আগের সাতটি backend deployment simulation real rollback নয়। বর্তমান review-তে কোনো activation, install, restart, billing বা production change হয়নি।
