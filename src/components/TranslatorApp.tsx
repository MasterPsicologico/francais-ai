"use client";
import { useEffect, useState } from "react";
import { ArrowLeftRight, BookOpen, Copy, Languages, Mic, Volume2, Sparkles } from "lucide-react";

type Direction = "es-fr" | "fr-es";
type Saved = { source: string; translation: string; date: number };
type SpeechRecognitionResultLike = { readonly 0: { readonly transcript: string } };
type SpeechRecognitionEventLike = { readonly results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionLike = {
 lang: string;
 onresult: ((event: SpeechRecognitionEventLike) => void) | null;
 start: () => void;
};
type SpeechRecognitionConstructorLike = new () => SpeechRecognitionLike;
type WindowWithSpeechRecognition = Window & {
 SpeechRecognition?: SpeechRecognitionConstructorLike;
 webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
};

export default function TranslatorApp() {
 const [direction,setDirection]=useState<Direction>("es-fr");
 const [source,setSource]=useState("");
 const [translation,setTranslation]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [history,setHistory]=useState<Saved[]>([]);
 const [tab,setTab]=useState<"translate"|"learn">("translate");

 useEffect(()=>{try{setHistory(JSON.parse(localStorage.getItem("francais-ai-history")||"[]"));}catch{}},[]);
 useEffect(()=>{localStorage.setItem("francais-ai-history",JSON.stringify(history));},[history]);

 const target=direction==="es-fr"?"fr-FR":"es-ES";
 function speak(value:string){
  if(!value.trim()||!("speechSynthesis" in window))return;
  window.speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(value);
  u.lang=target;u.rate=.88;window.speechSynthesis.speak(u);
 }
 async function translate(){
  if(!source.trim()||busy)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:source,direction})});
   const d=await r.json();
   if(!r.ok)throw new Error(d.error||"Error de traducción");
   setTranslation(d.translatedText||"");
   setHistory(h=>[{source,translation:d.translatedText,date:Date.now()},...h].slice(0,100));
  }catch(e){setError(e instanceof Error?e.message:"Error inesperado");}
  finally{setBusy(false);}
 }
 function swap(){
  setDirection(d=>d==="es-fr"?"fr-es":"es-fr");
  setSource(translation);setTranslation(source);
 }
 function dictate(){
  const speechWindow=window as WindowWithSpeechRecognition;
  const Recognition=speechWindow.SpeechRecognition||speechWindow.webkitSpeechRecognition;
  if(!Recognition){setError("El dictado no está disponible en este navegador.");return;}
  const rec=new Recognition();
  rec.lang=direction==="es-fr"?"es-ES":"fr-FR";
  rec.onresult=(event)=>setSource(event.results[0][0].transcript);
  rec.start();
 }

 return <main className="app">
  <header><div className="brand"><span className="logo"><Languages size={22}/></span><span>FRANÇAIS <b>AI</b><small>TRADUCCIÓN INTELIGENTE</small></span></div>
   <nav><button className={tab==="translate"?"active":""} onClick={()=>setTab("translate")}>Traductor</button><button className={tab==="learn"?"active":""} onClick={()=>setTab("learn")}><BookOpen size={16}/> Mi aprendizaje</button></nav>
   <span className="online">● IA disponible al configurar API</span>
  </header>
  <section className="hero"><span className="eyebrow"><Sparkles size={14}/> TU PUENTE ENTRE DOS IDIOMAS</span><h1>Piensa en español.<br/><em>Habla en francés.</em></h1><p>Traduce, escucha y construye tu vocabulario paso a paso.</p></section>
  {tab==="translate"?<section className="translator">
   <div className="langbar"><strong>{direction==="es-fr"?"🇪🇸 Español":"🇫🇷 Français"}</strong><button className="swap" onClick={swap} aria-label="Intercambiar idiomas"><ArrowLeftRight/></button><strong>{direction==="es-fr"?"🇫🇷 Français":"🇪🇸 Español"}</strong></div>
   <div className="panels">
    <div className="panel"><label>ESCRIBE O DICTA</label><textarea value={source} onChange={e=>setSource(e.target.value)} placeholder="Escribe aquí lo que quieres traducir…"/><div className="actions"><button onClick={dictate}><Mic size={16}/> Dictar</button><span>{source.length}/5000</span></div></div>
    <div className="panel result"><label>TRADUCCIÓN</label><div className="output">{translation||"Tu traducción aparecerá aquí…"}</div><div className="actions"><button disabled={!translation} onClick={()=>speak(translation)}><Volume2 size={16}/> Escuchar</button><button disabled={!translation} onClick={()=>navigator.clipboard.writeText(translation)}><Copy size={16}/> Copiar</button></div></div>
   </div>
   {error&&<p className="error">{error}</p>}
   <div className="submit"><span>La traducción se guardará en tu historial.</span><button disabled={busy||!source.trim()} onClick={translate}>{busy?"Traduciendo…":"Traducir ahora"} <Sparkles size={16}/></button></div>
  </section>:<section className="learning"><h2>Tu historial de aprendizaje</h2><p>Las traducciones que practiques aparecerán aquí para repasarlas.</p>{history.length?history.map((h,i)=><article key={i}><small>{new Date(h.date).toLocaleString()}</small><p>{h.source}</p><b>{h.translation}</b><button onClick={()=>speak(h.translation)}><Volume2 size={15}/> Escuchar</button></article>):<div className="empty">Todavía no hay traducciones. Empieza con una frase sencilla.</div>}</section>}
  <footer>FRANÇAIS AI <span>Aprender un idioma es abrir una puerta.</span></footer>
 </main>;
}
