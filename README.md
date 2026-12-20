# Frame Window Calculator

A small local web tool for video editors. Use the 23.976, 29.97, or 59.94 FPS preset for the exact broadcast fraction; manually typing a decimal uses that value literally. Calculate the duration of a frame range at integer or fractional FPS. The start frame is included and the end frame is excluded.

```sh
python -m http.server 8000 --bind 127.0.0.1
node --test frame-window.test.mjs
```

Open http://127.0.0.1:8000/ from the project directory. No keys, uploads, backends, or analytics. Stop the server when finished. Fractional FPS reports elapsed seconds separately from non-drop-frame timecode: 1,800 frames at 30000/1001 FPS equals 60.06 seconds, but reads 00:01:00:00 NDF.

![Worked example: 1800 frames at 30000/1001 FPS are 60.06 seconds elapsed and 00:01:00:00 non-drop-frame.](worked-example.svg)

## Drop-frame edit ranges

Open [drop-frame.html](drop-frame.html) directly in your browser. No local server is needed for this page. It converts between timeline frame indices and `HH:MM:SS;FF` at exact 30000/1001 and 60000/1001 rates. It calculates an IN-inclusive, OUT-exclusive range, rejects skipped timecode labels, and reports elapsed seconds. The original calculator remains available for arbitrary FPS and non-drop-frame counts.

Example: `00:00:59;28` to `00:01:00;04` at 29.97 DF spans 4 frames, or 0.133467 seconds. Drop-frame skips timecode labels, not video frames. To include the final frame, use `24:00:00;00` as OUT (or OUT frame index `2589408` at 29.97 DF / `5178816` at 59.94 DF). This boundary is valid only for OUT. Ranges crossing midnight are not supported.

Run `node --test frame-window.test.mjs drop-frame.test.cjs` to check both calculators, including every minute boundary at both drop-frame rates.

## العربية

حاسبة محلية لمدّة مقطع بالفريمات. إطار البداية محسوب وإطار النهاية غير محسوب. عند معدل إطارات كسري، الوقت الفعلي ممكن يختلف عن عدّاد NDF. أزرار معدلات الإطارات الكسرية بتستخدم الكسر الدقيق مباشرةً وبتحدّث النتيجة فوراً. ما في رفع ملفات أو اتصال بخدمة خارجية.

صفحة `drop-frame.html` بتحوّل بين تايم كود Drop-frame وأرقام الفريمات على 29.97 و59.94، وبتحسب طول المقطع من نقطة الدخول لنقطة الخروج بدون رفع أي ملف. إذا بدك تحسب آخر فريم باليوم، حطّ `24:00:00;00` كنقطة خروج بس.
