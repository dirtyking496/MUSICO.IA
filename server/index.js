const express=require("express");
const path=require("path");
const crypto=require("crypto");
const app=express();
const PORT=process.env.PORT||3000;
app.use(express.json({limit:"1mb"}));
app.use(express.static(path.join(__dirname,"..","public")));
const jobs=new Map();
app.post("/api/jobs",(req,res)=>{
 const {title,description,lyrics="",style="Pop",voice="female",duration=90}=req.body||{};
 if(!title||!description)return res.status(400).json({error:"Le titre et la description sont obligatoires."});
 const job={id:crypto.randomUUID(),title,description,lyrics,style,voice,duration,status:"waiting_for_provider",progress:0,currentStep:"En attente du moteur de génération",melody:"pending",vocals:voice==="instrumental"?"skipped":"pending",mastering:"pending",audioUrl:null,error:null,createdAt:new Date().toISOString()};
 jobs.set(job.id,job);res.status(202).json(job);
});
app.get("/api/jobs",(_req,res)=>res.json([...jobs.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))));
app.get("/api/jobs/:id",(req,res)=>{const job=jobs.get(req.params.id);if(!job)return res.status(404).json({error:"Création introuvable."});res.json(job)});
app.get("/health",(_req,res)=>res.json({ok:true,service:"musico-ia-studio"}));
app.listen(PORT,()=>console.log("MUSICO.IA prêt sur le port "+PORT));