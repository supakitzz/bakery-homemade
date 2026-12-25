# Bakery Homemade

เว็บแอปจดขาย ซื้อ และกำไรของร้านขนม เปิดผ่าน GitHub Pages เก็บข้อมูลใน Google Sheet ผ่าน Apps Script
ใน repo นี้มีแต่โค้ด ไม่มียอดขายหรือข้อมูลร้าน

- `index.html` `style.css` `art.js` `app.js` หน้าเว็บ
- `store.js` อ่านและเขียนข้อมูล, `config.js` ลิงก์ Web app ของ Apps Script
- `apps-script/Code.gs` สคริปต์ที่วางใน Google Sheet (แท็บ `products`, `tx`, `photos`)

## เชื่อม Google Sheet

1. เปิดชีต เลือก ส่วนขยาย > Apps Script วางโค้ดจาก `apps-script/Code.gs` แล้วบันทึก
2. โหลดหน้าชีตใหม่ เลือกเมนู 🍰 Bakery > ตั้งรหัสผ่านหน้าเว็บ
3. ใน Apps Script เลือก Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone
4. ใส่ลิงก์ที่ลงท้ายด้วย `/exec` ใน `config.js`

แก้ `Code.gs` ภายหลังให้ใช้ Deploy > Manage deployments > Edit > New version เพื่อให้ลิงก์เดิมใช้ต่อได้
