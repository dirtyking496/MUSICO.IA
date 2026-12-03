const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const OUTPUT_DIR = path.join(__dirname, "..", "public", "generated");
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

const jobs = new Map();
const MAX_DURATION_SECONDS = 600;
const MODEL_ID = process.env.ELEVENLABS_MUSIC_MODEL || "music_v2_5";
let active = false;

function buildPrompt(job) {
  const voice = {
    female: "female lead vocals",
    male: "male lead vocals",
    duet: "male and female duet vocals",
    instrumental: "instrumental only, no vocals"
  }[job.voice] || "lead vocals";
  const parts = [
    "Create a fully produced, original song.",
    "Title: " + job.title,
    "Genre and style: " + job.style + ".",
    "Creative direction: " + job.description,
    "Vocal direction: " + voice + ".",
    "Target duration: about " + job.duration + " seconds.",
    "Production: polished studio recording, balanced mix, clear arrangement, finished mastering.",
    "DJ production mode: " + ({autotune:"strong modern Auto-Tune pitch correction, melodic rap vocal, tuned harmonies and tasteful ad-libs",hard:"extreme robotic hard-tuned vocal, tight pitch quantization, chopped ad-libs and futuristic vocal effects",smooth:"subtle smooth Auto-Tune, warm melodic vocal and natural transitions",clean:"natural untreated vocal, no pitch correction"}[job.djMode] || "strong modern Auto-Tune pitch correction") + ".",
    "Beat direction: " + (job.beatMood || "Dark mélodique") + " type beat at " + (job.bpm || 140) + " BPM, in " + (job.musicalKey || "an appropriate key") + ". Build a clear intro, hard-hitting drums, 808 bass, melodic hook, space for vocals, transitions, DJ drops and a polished loud mix."
  ];
  if (job.lyrics.trim()) parts.push("Use these exact user-provided lyrics as the song lyrics:\n" + job.lyrics.trim());
  else if (job.voice !== "instrumental") parts.push("Write original lyrics that fit the title and creative direction. Use a clear verse and memorable chorus.");
  return parts.join("\n\n").slice(0, 4000);
}

async function generateWithElevenLabs(job) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    const error = new Error("Moteur non configuré : ajoute ELEVENLABS_API_KEY dans les variables d'environnement Render.");
    error.statusCode = 503;
    throw error;
  }

  job.status = "generating";
  job.progress = 12;
  job.currentStep = "Composition, interprétation et production en cours";
  job.melody = "active";
  job.vocals = job.voice === "instrumental" ? "skipped" : "active";
  job.mastering = "pending";
  job.updatedAt = new Date().toISOString();

  const body = {
    prompt: buildPrompt(job),
    model_id: MODEL_ID,
    music_length_ms: Math.min(MAX_DURATION_SECONDS, Math.max(3, Number(job.duration) || 90)) * 1000,
    force_instrumental: job.voice === "instrumental"
  };

  const response = await fetch("https://api.elevenlabs.io/v1/music?output_format=mp3_48000_192", {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", "Accept": "audio/mpeg" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12 * 60 * 1000)
  });

  if (!response.ok) {
    const details = (await response.text()).slice(0, 1200);
    const err = new Error("Le fournisseur musical a refusé la demande (" + response.status + "). " + details);
    err.statusCode = response.status === 401 || response.status === 403 ? 502 : 502;
    throw err;
  }

  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length < 2048) throw new Error("Le fournisseur a retourné un fichier audio vide ou invalide.");

  const filename = job.id + ".mp3";
  const filepath = path.join(OUTPUT_DIR, filename);
  await fs.promises.writeFile(filepath, audio);

  job.status = "completed";
  job.progress = 100;
  job.currentStep = "Chanson générée et fichier MP3 prêt";
  job.melody = "completed";
  job.vocals = job.voice === "instrumental" ? "skipped" : "completed";
  job.mastering = "completed";
  job.audioUrl = "/generated/" + filename;
  job.audioBytes = audio.length;
  job.updatedAt = new Date().toISOString();
}

app.get("/api/config", (_req, res) => {
  res.json({
    provider: "ElevenLabs Music",
    configured: Boolean(process.env.ELEVENLABS_API_KEY),
    model: MODEL_ID,
    maxDurationSeconds: MAX_DURATION_SECONDS,
    yueAvailable: false,
    yueMessage: "YuE is not deployed through Hugging Face Inference Providers for this model; it requires a dedicated GPU endpoint."
  });
});

app.post("/api/jobs", async (req, res) => {
  const { title, description, lyrics = "", style = "Pop", voice = "female", djMode = "autotune", bpm = 140, musicalKey = "Auto", beatMood = "Dark mélodique", duration = 90 } = req.body || {};
  if (!title || !description) return res.status(400).json({ error: "Le titre et la description sont obligatoires." });
  if (active) return res.status(429).json({error:"Une création est déjà en cours."});
  if (!process.env.ELEVENLABS_API_KEY) {
    return res.status(503).json({
      error: "Le moteur ElevenLabs Music n'est pas configuré. Ajoute ELEVENLABS_API_KEY dans Render > Environment."
    });
  }

  if (!["female","male","duet","instrumental"].includes(voice)) return res.status(400).json({error:"Voix invalide."});
  const safeDuration = Math.min(MAX_DURATION_SECONDS, Math.max(3, Number(duration) || 90));
  const job = {
    id: crypto.randomUUID(), title: String(title).slice(0, 100),
    description: String(description).slice(0, 2000), lyrics: String(lyrics).slice(0, 8000),
    style: String(style).slice(0, 100), voice, djMode: ["autotune","hard","smooth","clean"].includes(djMode) ? djMode : "autotune", bpm: Math.min(180, Math.max(60, Number(bpm) || 140)), musicalKey: String(musicalKey).slice(0, 30), beatMood: String(beatMood).slice(0, 80), duration: safeDuration,
    status: "queued", progress: 0, currentStep: "Demande acceptée par le serveur",
    melody: "pending", vocals: voice === "instrumental" ? "skipped" : "pending",
    mastering: "pending", audioUrl: null, error: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  jobs.set(job.id, job);
  res.status(202).json(job);

  active=true;
  Promise.resolve().then(()=>generateWithElevenLabs(job)).catch(error => {
    job.status = "failed";
    job.error = error.message || "Erreur de génération audio.";
    job.currentStep = "La génération a échoué";
    job.updatedAt = new Date().toISOString();
    console.error("[music-generation]", job.id, error.name);
  }).finally(()=>{active=false;});
});

app.get("/api/jobs", (_req, res) => {
  res.json([...jobs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

app.get("/api/jobs/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "Création introuvable." });
  res.json(job);
});

let encoding=false;
app.post("/api/encode/mp3", express.raw({type:"audio/wav",limit:"32mb"}), (req,res)=>{
  if(encoding)return res.status(429).json({error:"Encodeur occupé."});
  const b=req.body;
  if(!Buffer.isBuffer(b)||b.length<44||b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,12)!=="WAVE")return res.status(400).json({error:"WAV invalide."});
  encoding=true;
  const child=require("child_process").spawn("ffmpeg",["-hide_banner","-loglevel","error","-f","wav","-i","pipe:0","-t","180","-vn","-codec:a","libmp3lame","-b:a","192k","-f","mp3","pipe:1"],{stdio:["pipe","pipe","ignore"]});
  const parts=[];let size=0,done=false;
  const finish=(ok)=>{if(done)return;done=true;encoding=false;clearTimeout(timeout);if(res.destroyed)return;if(ok&&size>0){res.type("audio/mpeg").send(Buffer.concat(parts));}else res.status(422).json({error:"Conversion MP3 impossible."});};
  const timeout=setTimeout(()=>{child.kill("SIGKILL");},45000);
  child.stdout.on("data",p=>{size+=p.length;if(size>8*1024*1024)child.kill("SIGKILL");else parts.push(p)});
  child.stdin.on("error",()=>{});child.on("error",()=>finish(false));child.on("close",code=>finish(code===0));res.on("close",()=>{if(!done)child.kill("SIGKILL")});child.stdin.end(b);
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "musico-ia-studio",
    musicProvider: "elevenlabs",
    musicProviderConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
    yueAvailable: false
  });
});

app.listen(PORT, () => console.log("MUSICO.IA prêt sur le port " + PORT));
