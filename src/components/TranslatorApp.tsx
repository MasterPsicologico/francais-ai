"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, BookOpen, Copy, Languages, Mic, Volume2, Sparkles, RefreshCw } from "lucide-react";

type Direction = "es-fr" | "fr-es";
type Saved = { source: string; translation: string; date: number };
type SpeechRecognitionResultLike = { readonly 0: { readonly transcript: string } };
type SpeechRecognitionEventLike = { readonly results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionErrorLike = { readonly error?: string };
type SpeechRecognitionLike = {
 lang: string;
 onresult: ((event: SpeechRecognitionEventLike) => void) | null;
 onend: (() => void) | null;
 onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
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
 const [listening,setListening]=useState(false);
 const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
 const [selectedVoiceURI,setSelectedVoiceURI]=useState("");
 const [speechRate,setSpeechRate]=useState(0.9);

 useEffect(()=>{try{setHistory(JSON.parse(localStorage.getItem("francais-ai-history")||"[]"));setSelectedVoiceURI(localStorage.getItem("francais-ai-voice")||"");const savedRate=Number(localStorage.getItem("francais-ai-rate"));if(savedRate>=0.6&&savedRate<=1.2)setSpeechRate(savedRate);}catch{}},[]);
 useEffect(()=>{localStorage.setItem("francais-ai-history",JSON.stringify(history));},[history]);
 useEffect(()=>{localStorage.setItem("francais-ai-voice",selectedVoiceURI);},[selectedVoiceURI]);
 useEffect(()=>{localStorage.setItem("francais-ai-rate",String(speechRate));},[speechRate]);
 useEffect(()=>{
  if(!("speechSynthesis" in window))return;
  const refresh=()=>setVoices(window.speechSynthesis.getVoices());
  refresh();
  window.speechSynthesis.addEventListener("voiceschanged",refresh);
  return ()=>window.speechSynthesis.removeEventListener("voiceschanged",refresh);
 },[]);

 const target=direction==="es-fr"?"fr-FR":"es-ES";
 const matchingVoices=useMemo(()=>voices.filter(v=>v.lang.toLowerCase().startsWith(target.slice(0,2).toLowerCase())),[voices,target]);
 const selectedVoice=matchingVoices.find(v=>v.voiceURI===selectedVoiceURI)||matchingVoices.find(v=>v.default)||matchingVoices[0];
 function speak(value:string, language=target){
  if(!value.trim()||!("speechSynthesis" in window))return;
  window.speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(value);
  u.lang=language;u.rate=speechRate;
  const voiceForLanguage=language.startsWith("fr")?voices.filter(v=>v.lang.toLowerCase().startsWith("fr")):voices.filter(v=>v.lang.toLowerCase().startsWith("es"));
  const chosen=voiceForLanguage.find(v=>v.voiceURI===selectedVoiceURI)||voiceForLanguage.find(v=>v.default)||voiceForLanguage[0];
  if(chosen)u.voice=chosen;
  window.speechSynthesis.speak(u);
 }
 async function translateText(text:string, playAudio=false){
  const cleanText=text.trim();
  if(!cleanText||busy)return;
  setBusy(true);setError("");
  try{
   const currentDirection=direction;
   const r=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:cleanText,direction:currentDirection})});
   const d=await r.json();
   if(!r.ok)throw new Error(d.error||"Error de traducción");
   const result=String(d.translatedText||"");
   setTranslation(result);
   setHistory(h=>[{source:cleanText,translation:result,date:Date.now()},...h].slice(0,100));
   if(playAudio&&result)speak(result,currentDirection==="es-fr"?"fr-FR":"es-ES");
  }catch(e){setError(e instanceof Error?e.message:"Error inesperado");}
  finally{setBusy(false);}
 }
 function translate(){void translateText(source,false);}
 function swap(){
  setDirection(d=>d==="es-fr"?"fr-es":"es-fr");
  setSource(translation);setTranslation(source);
 }
 function dictate(){
  const speechWindow=window as WindowWithSpeechRecognition;
  const Recognition=speechWindow.SpeechRecognition||speechWindow.webkitSpeechRecognition;
  if(!Recognition){setError("El dictado no está disponible en este navegador. Prueba con Chrome.");return;}
  setError("");
  const rec=new Recognition();
  let spokenText="";
  rec.lang=direction==="es-fr"?"es-ES":"fr-FR";
  rec.onresult=(event)=>{
   const last=event.results[event.results.length-1]?.[0]?.transcript||"";
   if(last)spokenText=last;
   setSource(spokenText);
  };
  rec.onerror=(event)=>{setListening(false);setError(event.error==="not-allowed"?"Permite el acceso al micrófono para usar el dictado.":"No se pudo reconocer la voz. Inténtalo de nuevo.");};
  rec.onend=()=>{
   setListening(false);
   if(spokenText.trim())void translateText(spokenText,true);
  };
  setListening(true);
  try{rec.start();}catch{setListening(false);setError("No se pudo iniciar el micrófono. Inténtalo otra vez.");}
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
    <div className="panel"><label>ESCRIBE O DICTA</label><textarea value={source} onChange={e=>setSource(e.target.value)} placeholder="Escribe aquí lo que quieres traducir…"/><div className="actions"><button onClick={dictate} disabled={listening||busy}><Mic size={16}/> {listening?"Escuchando…":"Dictar y traducir"}</button><span>{source.length}/5000</span></div></div>
    <div className="panel result"><label>TRADUCCIÓN</label><div className="output">{busy?"Traduciendo tu mensaje…":translation||"Tu traducción aparecerá aquí…"}</div><div className="actions"><button disabled={!translation} onClick={()=>speak(translation)}><Volume2 size={16}/> Escuchar</button><button disabled={!translation} onClick={()=>navigator.clipboard.writeText(translation)}><Copy size={16}/> Copiar</button></div></div>
   </div>
   <section className="voice-settings">
    <div className="voice-heading"><div><strong><Volume2 size={17}/> Configuración de voz</strong><small>Selecciona una voz instalada en tu dispositivo</small></div><button type="button" className="refresh-voices" onClick={()=>setVoices(window.speechSynthesis.getVoices())} aria-label="Actualizar voces"><RefreshCw size={16}/></button></div>
    <label htmlFor="voice-select">VOZ PARA {direction==="es-fr"?"FRANCÉS":"ESPAÑOL"}</label>
    <select id="voice-select" value={selectedVoice?.voiceURI||""} onChange={e=>setSelectedVoiceURI(e.target.value)}>
     {matchingVoices.length===0?<option value="">No se detectaron voces instaladas</option>:matchingVoices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}{v.default?" · Predeterminada":""}</option>)}
    </select>
    {matchingVoices.length===0&&<p className="voice-hint">Instala una voz de {direction==="es-fr"?"francés":"español"} en los ajustes de texto a voz de Android y pulsa actualizar.</p>}
    <div className="voice-rate"><label htmlFor="speech-rate">VELOCIDAD DE PRONUNCIACIÓN</label><div><input id="speech-rate" type="range" min="0.6" max="1.2" step="0.05" value={speechRate} onChange={e=>setSpeechRate(Number(e.target.value))}/><span>{speechRate.toFixed(2)}×</span></div></div>
    <button type="button" className="test-voice" onClick={()=>speak(direction==="es-fr"?"Bonjour ! Comment allez-vous ?":"¡Hola! ¿Cómo estás?")}><Volume2 size={16}/> Probar voz seleccionada</button>
    <p className="voice-hint">Las voces disponibles dependen del navegador y de los paquetes de voz instalados en tu teléfono.</p>
   </section>
   {error&&<p className="error">{error}</p>}
   <div className="submit"><span>El dictado se traduce y reproduce automáticamente al terminar de hablar.</span><button disabled={busy||!source.trim()} onClick={translate}>{busy?"Traduciendo…":"Traducir ahora"} <Sparkles size={16}/></button></div>
  </section>:<section className="learning"><h2>Tu historial de aprendizaje</h2><p>Las traducciones que practiques aparecerán aquí para repasarlas.</p>{history.length?history.map((h,i)=><article key={i}><small>{new Date(h.date).toLocaleString()}</small><p>{h.source}</p><b>{h.translation}</b><button onClick={()=>speak(h.translation)}><Volume2 size={15}/> Escuchar</button></article>):<div className="empty">Todavía no hay traducciones. Empieza con una frase sencilla.</div>}</section>}
  <footer>FRANÇAIS AI <span>Aprender un idioma es abrir una puerta.</span></footer>
 </main>;
}
