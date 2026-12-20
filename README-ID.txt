YUMEAI REALISTIC — PAKET SIAP DEPLOY KE BROWSER / INTERNET

ISI PAKET
- Website responsif dan foto 6 karakter.
- Backend Node.js yang menyajikan halaman dan endpoint chat AI.
- render.yaml untuk membantu deployment di Render.

DEPLOY ONLINE (SARAN: RENDER)
1. Ekstrak ZIP ini.
2. Unggah seluruh isi folder yumeai-realistic ke repository GitHub baru. Pastikan index.html, server.mjs, package.json, render.yaml, dan folder assets berada di root repository.
3. Buka https://dashboard.render.com/ dan login.
4. Pilih New > Blueprint, lalu hubungkan repository GitHub tadi.
5. Render membaca render.yaml. Saat diminta, isi OPENAI_API_KEY dengan API key OpenAI milikmu.
6. Pastikan OPENAI_MODEL bernilai gpt-6.3-astra. Pilih Apply / Deploy.
7. Tunggu deployment selesai. Buka URL *.onrender.com yang diberikan Render.

PENTING
- Jangan mengunggah file .env atau API key ke GitHub.
- API key dimasukkan sebagai environment variable/secret di Render.
- API OpenAI memiliki billing dan biaya penggunaan terpisah dari ChatGPT.
- Paket Render Free dapat tidur setelah 15 menit tidak aktif; kunjungan berikutnya mungkin perlu menunggu server bangun.
- Link publik baru tersedia setelah kamu menyelesaikan deployment pada akun hostingmu.

JALANKAN LOKAL (OPSIONAL)
1. Install Node.js 20+.
2. Buat file .env berdasarkan .env.example, isi OPENAI_API_KEY.
3. Jalankan npm install, lalu npm start.
4. Buka http://localhost:3000.
