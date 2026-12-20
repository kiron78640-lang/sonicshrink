# SonicShrink Pro • পরীক্ষামূলক সংস্করণ

ফ্রন্টএন্ড #11 ও ব্যাকএন্ড #5-এর ওপর কাজ। নতুন PR দুটির সঙ্গে পুরোনো PR আলাদা করে merge করবেন না। পুরোনো deployment installer চালাবেন না।

## কী বদলেছে
- ডেস্কটপ sidebar ও বড় canvas, মোবাইলে My studio, Ctrl/Cmd K, Favorites ও সেই তালিকা থেকে খোলা সাম্প্রতিক টুল। Batch preset শুধু প্রযোজ্য size, height, format বা language রাখে।
- Local utilities-এ subtitle search ও timing check, TXT-তে সম্ভাব্য ইমেল ও নম্বর, JPEG GPS tag, A4 sheet, audio levels, video contact sheet, PDF পৃষ্ঠার দৃশ্যগত তুলনা, browser compatibility ও হুবহু duplicate শনাক্তকরণ। সংবেদনশীল লেখা শনাক্তকরণ আংশিক, এটি redaction নয়।
- ব্যাচে সীমিত retry, cooldown, ETA ও expiry বার্তা। ভিডিওতে উপযুক্ত MP4 বড় হয়ে গেলে মূল ফাইল রাখার ব্যবস্থা। এটি format conversion বা সব preset-এ আকার কমার নিশ্চয়তা দেয় না।
- Shrinky-তে session history, copy, stop, retry ও ফাইলের জন্য workspace নির্বাচন। স্থানীয় গাইড নিয়মভিত্তিক। অনুমতি নিয়ে text streaming-এর জন্য পৃথক provider সংযোগ। স্বয়ংক্রিয়ভাবে অন্য provider-এ ব্যক্তিগত বার্তা পাঠানো হয় না।
- নতুন cutout shortcut স্থানীয় সার্ভারের মডেল ব্যবহার করে। পুরোনো cloud editor-এর credit ব্যবস্থা বদলায়নি। Service worker নিজের সংস্করণভিত্তিক পুরোনো cache পরিষ্কার করে।

## পরীক্ষার ফল ও সীমা
- npm test-এ build, ৮২ URL-এর metadata এবং ১২ route-সহ browser suite পাস। আলাদা tests/workspace.py-তে Chromium 390×844, 768×1024 ও 1440×900-এ theme বোতাম, favorite, TXT, SRT ও cutout খোলা পরীক্ষা। আসল iPhone, low-RAM ফোন বা সব টুলের export যাচাই হয়নি।
- Backend ১৭/১৭। Cloud x86_64-তে ছোট test fixture-এর একবারের processing সময় cutout ৬৬৫ ms, SRT ১৫৮২ ms, TXT ১১৯৮ ms, VTT ১২২৫ ms। এগুলো upload-সহ মোট সময় বা Oracle ARM-এর benchmark নয়। Staging-এ একই ইনপুটের ১, ২ ও ৪টি সমান্তরাল job চালিয়ে p50/p95, queue wait, peak RSS, CPU, disk, cancel ও cleanup মাপতে হবে।
- Gemini ও Groq-এর কৃত্রিম stream দিয়ে ভাঙা বাংলা UTF-8 এবং অসম্পূর্ণ উত্তর পরীক্ষা হয়েছে। বর্তমান free quota, শর্ত, Kaggle model licence ও ARM64 runtime যাচাই হয়নি। Provider বন্ধ রাখতে হবে। IP-ভিত্তিক request ceiling আর ব্যবহারকারীভিত্তিক সফল কাজের হিসাব আলাদা। যাচাইকৃত UID, idempotent reservation ও success/refund ledger ছাড়া ৫/দিন বা Styles ৫–১০ চালু হয়নি। Unlimited AI upscale, পূর্ণ multimodal chat, সব advanced AI tool ও সব Studio-র পূর্ণ redesign বাকি।
- PDF password stdin দিয়ে পাঠানোর পরিবর্তন production qpdf sandbox-এ যাচাই বাকি। Proxy-তে আসল client IP নিশ্চিত না করলে একাধিক ব্যবহারকারী একই limit পাবেন। Firestore rules, credit reconciliation, production access ও admin isolation আলাদা পর্যালোচনা প্রয়োজন। কোনো secret বা model source archive-এ যোগ করা হয়নি।

## Preview ও অনুমোদনের পর release
১. Preview-তে SONIC_PREVIEW=1 দিয়ে build করে site-dist-এর কপি preview-dist-এ রাখুন। বিচ্ছিন্ন test API port 3100 ও node preview.mjs port 3000। বাস্তব ব্যক্তিগত ফাইল ব্যবহার করবেন না।
২. Release-এর জন্য preview flag বাদ দিয়ে npm test এবং node tests/release.mjs চালান। শেষের পরীক্ষা font, canonical origin, worker ও গুরুত্বপূর্ণ ফাইলের SHA-256 দেয়। শুধু site-dist publish করার উপযোগী। বর্তমান Pages main/root-এ source merge করলে ভুল build live হতে পারে। আগে অনুমতি নিয়ে Pages source ও publish gate আলাদা করতে হবে। Cloudflare-এর একই domain-এ দ্বিতীয় publisher বন্ধ আছে কি না যাচাই করুন।
৩. Frontend ও backend আলাদা অনুমোদন, commit SHA ও artifact digest সংরক্ষণ করুন। পূর্ববর্তী কার্যকর artifact, config ও state-এর ব্যক্তিগত backup এবং restore drill বাধ্যতামূলক রাখুন। Oracle-এ HTTPS pull-এর আগে স্বাক্ষর ও অনুমোদিত digest মেলান। বিকল্প port-এ API চালিয়ে /v1/tools, X-Sonic-API, ছোট job ও download যাচাই করুন। পুরোনো client-এর সঙ্গে compatibility নিশ্চিত করুন।
৪. অনুমোদিত পরিবর্তনের পর frontend-এর worker hash, fonts ও API smoke test মিলিয়ে দেখুন। ব্যর্থ হলে আগের frontend artifact ফিরিয়ে দিন, backend-এর আগের release pointer ও config ফিরিয়ে health check করুন। চলমান job বা user data মুছবেন না। এই প্রক্রিয়া নির্দেশিকা, কোনো workflow সক্রিয় হয়নি।
