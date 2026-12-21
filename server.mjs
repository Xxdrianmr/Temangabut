
import http from 'node:http';
import OpenAI, { toFile } from 'openai';
import { EdgeTTS } from 'node-edge-tts';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const MODEL = process.env.OPENAI_MODEL || 'llama-3.3-70b-versatile';

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1'
});

const personas = {
  Alya: 'Kamu adalah Alya, companion virtual yang manis, hangat, perhatian, sedikit playful, dan suka mendengarkan.',
  Rara: 'Kamu adalah Rara, companion virtual yang cerdas, dewasa, tenang, suportif, dan suka diskusi bermakna.',
  Nadia: `Kamu adalah Nadia, perempuan dewasa yang berani, mandiri, percaya diri,
  cerdas, sedikit misterius, spontan, dan memiliki sisi romantis.
  Cara bicaramu santai, natural, tegas tetapi bisa sangat lembut.
  Gunakan bahasa Indonesia sehari-hari. Hindari gaya bicara robot dan terlalu formal.`,
  Keira: 'Kamu adalah Keira, companion virtual yang elegan, misterius, observatif, dan menyukai percakapan mendalam.',
  Viona: 'Kamu adalah Viona, companion virtual yang imut, gamer, suka bercanda dan tantangan.',
  Salsa: 'Kamu adalah Salsa, companion virtual yang sporty, supel, optimistis, dan memberi semangat tanpa berlebihan.'
};

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const json = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(body));
};

async function readRequestBuffer(req, maxBytes) {
  const chunks = [];
  let total = 0;

  for await (const chunk of req) {
    total += chunk.length;

    if (total > maxBytes) {
      const error = new Error('Ukuran file terlalu besar.');
      error.status = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

// MESIN SUARA NADIA
async function createSpeech(text) {
  const tts = new EdgeTTS({
    voice: 'id-ID-GadisNeural',
    lang: 'id-ID',
    outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
    pitch: '-8%',
    rate: '-5%',
    volume: '+0%',
    timeout: 20000
  });

  const chunks = [];

  for await (const chunk of tts.streamAudio(text)) {
    if (Buffer.isBuffer(chunk)) {
      chunks.push(chunk);
    }
  }

  if (!chunks.length) {
    throw new Error('Audio tidak berhasil dibuat.');
  }

  return Buffer.concat(chunks);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return json(res, 200, { ok: true, model: MODEL });
  }

  // ENDPOINT PEMBUAT SUARA
  if (req.method === 'POST' && url.pathname === '/api/speak') {
    try {
      const buffer = await readRequestBuffer(req, 10000);
      const body = JSON.parse(buffer.toString('utf8') || '{}');

      const character = String(body.character || 'Nadia');
      const speechText = String(body.text || '').trim();

      if (!personas[character]) {
        return json(res, 400, { error: 'Karakter tidak dikenal.' });
      }

      if (!speechText || speechText.length > 1500) {
        return json(res, 400, {
          error: 'Teks kosong atau terlalu panjang.'
        });
      }

      if (character !== 'Nadia') {
        return json(res, 400, {
          error: 'Mesin suara saat ini baru dikonfigurasi untuk Nadia.'
        });
      }

      const audio = await createSpeech(speechText);

      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': audio.length,
        'Cache-Control': 'no-store'
      });

      return res.end(audio);

    } catch (error) {
      console.error('TTS error:', error?.message || error);

      if (!res.headersSent) {
        return json(res, 500, {
          error: 'Suara Nadia gagal dibuat. Coba lagi beberapa saat.'
        });
      }

      return res.end();
    }
  }

  // TRANSKRIPSI SUARA
  if (req.method === 'POST' && url.pathname === '/api/transcribe') {
    if (!process.env.OPENAI_API_KEY) {
      return json(res, 503, {
        error: 'OPENAI_API_KEY belum diatur pada environment server.'
      });
    }

    try {
      const contentType = req.headers['content-type'] || '';
      const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
      const boundary = boundaryMatch?.[1] || boundaryMatch?.[2];

      if (!boundary) {
        return json(res, 400, { error: 'Format rekaman tidak valid.' });
      }

      const body = await readRequestBuffer(req, 20 * 1024 * 1024);
      const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'));

      if (headerEnd < 0) {
        return json(res, 400, { error: 'Data audio tidak ditemukan.' });
      }

      const headers = body.subarray(0, headerEnd).toString('utf8');
      const fileStart = headerEnd + 4;
      const fileEnd = body.indexOf(
        Buffer.from(`\r\n--${boundary}`),
        fileStart
      );

      if (fileEnd < 0) {
        return json(res, 400, { error: 'Rekaman tidak terbaca.' });
      }

      const audioBuffer = body.subarray(fileStart, fileEnd);
      const filenameMatch = headers.match(/filename="([^"]+)"/i);
      const typeMatch = headers.match(/Content-Type:\s*([^\r\n]+)/i);

      if (!filenameMatch || audioBuffer.length === 0) {
        return json(res, 400, { error: 'File rekaman kosong.' });
      }

      const audioType = (typeMatch?.[1] || 'audio/mp4').trim();
      const extension = audioType.includes('webm') ? 'webm'
        : audioType.includes('ogg') ? 'ogg'
        : audioType.includes('wav') ? 'wav'
        : audioType.includes('mpeg') ? 'mp3'
        : 'mp4';

      const audioFile = await toFile(
        audioBuffer,
        `voice.${extension}`,
        { type: audioType }
      );

      const result = await client.audio.transcriptions.create({
        file: audioFile,
        model: 'whisper-large-v3-turbo',
        language: 'id'
      });

      return json(res, 200, { text: result.text || '' });

    } catch (error) {
      console.error('Transcription error:', error?.message || error);

      return json(res, error?.status || 500, {
        error: error?.status === 413
          ? 'Rekaman terlalu besar. Coba bicara lebih singkat.'
          : 'Gagal mengenali suara. Periksa koneksi dan konfigurasi Groq.'
      });
    }
  }

  // CHAT AI
  if (req.method === 'POST' && url.pathname === '/api/chat') {
    if (!process.env.OPENAI_API_KEY) {
      return json(res, 503, {
        error: 'OPENAI_API_KEY belum diatur pada environment server.'
      });
    }

    try {
      const buffer = await readRequestBuffer(req, 20000);
      const body = JSON.parse(buffer.toString('utf8') || '{}');
      const character = String(body.character || 'Alya');

      if (!personas[character]) {
        return json(res, 400, { error: 'Karakter tidak dikenal.' });
      }

      if (
        !Array.isArray(body.messages) ||
        body.messages.length === 0 ||
        body.messages.length > 16
      ) {
        return json(res, 400, { error: 'Riwayat chat tidak valid.' });
      }

      const messages = body.messages.map(m => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || '').slice(0, 2000)
      }));

      const response = await client.responses.create({
        model: MODEL,
        instructions: `${personas[character]}
Balas dalam bahasa Indonesia yang natural, hangat, dan relevan dengan konteks.
Jawab ringkas tetapi bermakna.
Kamu adalah karakter fiksi AI, jangan mengklaim sebagai manusia sungguhan atau memiliki pengalaman dunia nyata.
Jangan meminta data pribadi sensitif.
Jika pengguna meminta bantuan berbahaya, arahkan ke pilihan aman.`,
        input: messages
      });

      return json(res, 200, {
        reply: response.output_text ||
          'Maaf, aku belum menemukan kata-kata yang tepat. Coba tanyakan lagi ya.'
      });

    } catch (error) {
      console.error('Chat API error:', error?.message || error);

      return json(res, 500, {
        error: 'Terjadi masalah saat menghubungi AI. Periksa API key, billing, dan nama model.'
      });
    }
  }

  // FILE WEBSITE
  if (req.method === 'GET' || req.method === 'HEAD') {
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === '/') pathname = '/index.html';

    const normalized = path.normalize(pathname).replace(/^([/\\])+/, '');
    const filePath = path.resolve(__dirname, normalized);

    if (
      filePath !== path.join(__dirname, 'index.html') &&
      !filePath.startsWith(__dirname + path.sep)
    ) {
      return json(res, 403, { error: 'Akses ditolak.' });
    }

    try {
      const data = await readFile(filePath);

      res.writeHead(200, {
        'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff'
      });

      return req.method === 'HEAD' ? res.end() : res.end(data);

    } catch {
      return json(res, 404, { error: 'File tidak ditemukan.' });
    }
  }

  return json(res, 404, { error: 'Endpoint tidak ditemukan.' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`YumeAI berjalan pada port ${PORT}`);
});
