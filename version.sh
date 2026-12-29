#!/bin/sh
# ใส่เลขเวอร์ชันท้ายไฟล์ใน index.html ก่อน commit ทุกครั้ง เบราว์เซอร์จะได้ไม่ใช้ไฟล์เก่าที่จำไว้
cd "$(dirname "$0")" || exit 1
for f in style.css art.js config.js store.js app.js; do
  v=$(sha256sum "$f" | cut -c1-8)
  sed -i -E "s#\"$f(\?v=[0-9a-f]+)?\"#\"$f?v=$v\"#" index.html
done
