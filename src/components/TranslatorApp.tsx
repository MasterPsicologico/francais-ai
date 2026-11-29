"use client";
import { useEffect, useState } from "react";
import { ArrowLeftRight, BookOpen, Copy, Languages, Mic, Volume2, Sparkles, RefreshCw, SlidersHorizontal } from "lucide-react";

type Direction = "es-fr" | "fr-es";
type Saved = { source: string; translation: string; date: number };
type SpeechRecognitionResultLike = { readonly 0: { readonly transcript: string }; readonly isFinal: boolean };
type SpeechRecognitionEventLike = { readonly results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionErrorLike = { readonly error?: string };
type SpeechRecognitionLike = { lang: string; continuous: boolean; interimResults: boolean; stop: () => void; onresult: ((event: SpeechRecognitionEventLike) => void) | null; onend: (() => void) | null; onerror: ((event: SpeechRecognitionErrorLike) => void) | null; start: () => void };
type SpeechRecognitionConstructorLike = new () => SpeechRecognitionLike;
type WindowWithSpeechRecognition = Window & { SpeechRecognition?: SpeechRecognitionConstructorLike; webkitSpeechRecognition?: SpeechRecognitionConstructorLike };

export default function TranslatorApp() {
 const [direction,setDirection]=useState<Direction>("es-fr");
 const [source,setSource]=useState("");
 const [translation,setTranslation]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [history,setHistory]=useState<Saved[]>([]);
 const [tab,setTab]=useState<"translate"|"learn">("translate");
 const [listening,setListening]=useState(false);
 const [activeRecognition,setActiveRecognition]=useState<SpeechRecognitionLike|null>(null);
 const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
 const [voiceChoices,setVoiceChoices]=useState<Record<string,string>>({fr:"",es:""});
 const [speechRate,setSpeechRate]=useState(1);

 useEffect(()=>{try{setHistory(JSON.parse(localStorage.getItem("francais-ai-history")||"[]"));setVoiceChoices({fr:localStorage.getItem("francais-ai-voice-fr")||"",es:localStorage.getItem("francais-ai-voice-es")||""});const savedRate=Number(localStorage.getItem("francais-ai-rate"));if(savedRate>=0.75&&savedRate<=1.35)setSpeechRate(savedRate);}catch{}},[]);
 useEffect(()=>{localStorage.setItem("francais-ai-history",JSON.stringify(history));},[history]);
 useEffect(()=>{localStorage.setItem("francais-ai-voice-fr",voiceChoices.fr);localStorage.setItem("francais-ai-voice-es",voiceChoices.es);},[voiceChoices]);
 useEffect(()=>{localStorage.setItem("francais-ai-rate",String(speechRate));},[speechRate]);
 useEffect(()=>{if(!("speechSynthesis" in window))return;const refresh=()=>setVoices(window.speechSynthesis.getVoices());refresh();window.speechSynthesis.addEventListener("voiceschanged",refresh);return()=>window.speechSynthesis.removeEventListener("voiceschanged",refresh);},[]);

 const target=direction==="es-fr"?"fr-FR":"es-ES";
 const languageKey=direction==="es-fr"?"fr":"es";
 const matchingVoices=voices.filter(v=>v.lang.toLowerCase().startsWith(languageKey));
 const selectedVoice=matchingVoices.find(v=>v.voiceURI===voiceChoices[languageKey])||matchingVoices.find(v=>v.default)||matchingVoices[0];
 function speakFragment(value:string, language=target){
  if(!value.trim()||!("speechSynthesis" in window))return;
  const u=new SpeechSynthesisUtterance(value);const key=language.toLowerCase().startsWith("fr")?"fr":"es";
  u.lang=language;u.rate=speechRate;
  const available=voices.filter(v=>v.lang.toLowerCase().startsWith(key));
  const chosen=available.find(v=>v.voiceURI===voiceChoices[key])||available.find(v=>v.default)||available[0];
  if(chosen)u.voice=chosen;window.speechSynthesis.speak(u);
 }
 function speak(value:string, language=target){
  if(!value.trim()||!("speechSynthesis" in window))return;
  window.speechSynthesis.cancel();speakFragment(value,language);
 }
 async function translateText(text:string, playAudio=false){
  const cleanText=text.trim();if(!cleanText||busy)return;
  setBusy(true);setError("");setTranslation("");
  try{
   const currentDirection=direction;
   const r=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:cleanText,direction:currentDirection})});
   if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.error||"Error de traducción");}
   if(!r.body)throw new Error("El navegador no pudo recibir la traducción.");
   const reader=r.body.getReader();const decoder=new TextDecoder();let result="";
   const speechLanguage=currentDirection==="es-fr"?"fr-FR":"es-ES";
   let pendingSpeech="";
   if(playAudio&&"speechSynthesis" in window)window.speechSynthesis.cancel();
   const queueReadySpeech=(final=false)=>{
    if(!playAudio||!("speechSynthesis" in window))return;
    while(pendingSpeech.trim()){
     const sentence=pendingSpeech.match(/^.*?[.!?…](?:["'»)]*)\s+/s);
     if(sentence){const part=sentence[0].trim();pendingSpeech=pendingSpeech.slice(sentence[0].length);speakFragment(part,speechLanguage);continue;}
     if(pendingSpeech.length>=85){
      const cut=pendingSpeech.lastIndexOf(" ",85);
      if(cut>=50){const part=pendingSpeech.slice(0,cut).trim();pendingSpeech=pendingSpeech.slice(cut+1);speakFragment(part,speechLanguage);continue;}
     }
     if(final){const part=pendingSpeech.trim();pendingSpeech="";if(part)speakFragment(part,speechLanguage);}
     break;
    }
   };
   while(true){
    const {value,done}=await reader.read();if(done)break;
    const piece=decoder.decode(value,{stream:true});
    result+=piece;setTranslation(result);
    if(playAudio){pendingSpeech+=piece;queueReadySpeech();}
   }
   const finalPiece=decoder.decode();
   if(finalPiece){result+=finalPiece;setTranslation(result);if(playAudio)pendingSpeech+=finalPiece;}
   if(playAudio)queueReadySpeech(true);
   if(!result.trim())throw new Error("El modelo devolvió una respuesta vacía.");
   setTranslation(result);
   setHistory(h=>[{source:cleanText,translation:result,date:Date.now()},...h].slice(0,100));
  }catch(e){setError(e instanceof Error?e.message:"Error inesperado");}
  finally{setBusy(false);}
 }
 function translate(){void translateText(source,true);}
 function swap(){setDirection(d=>d==="es-fr"?"fr-es":"es-fr");setSource(translation);setTranslation(source);}
 function stopDictation(){activeRecognition?.stop();}
 function dictate(){
  const speechWindow=window as WindowWithSpeechRecognition;const Recognition=speechWindow.SpeechRecognition||speechWindow.webkitSpeechRecognition;
  if(!Recognition){setError("El dictado en tiempo real no está disponible en este navegador. Prueba con Chrome.");return;}
  setError("");setSource("");setTranslation("");
  const rec=new Recognition();rec.lang=direction==="es-fr"?"es-ES":"fr-FR";
  rec.continuous=true;rec.interimResults=true;
  let latestTranscript="";let lastRequested="";let timer:ReturnType<typeof setTimeout>|undefined;
  let requestRunning=false;let pendingText="";let stopped=false;let requestNumber=0;
  const languageDirection=direction;
  const runLiveTranslation=async(text:string)=>{
   if(!text.trim()||text===lastRequested)return;
   lastRequested=text;requestRunning=true;const thisRequest=++requestNumber;
   try{
    const response=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,direction:languageDirection})});
    if(!response.ok){const d=await response.json().catch(()=>({}));throw new Error(d.error||"Error de traducción");}
    if(!response.body)throw new Error("El navegador no pudo recibir la traducción.");
    const reader=response.body.getReader();const decoder=new TextDecoder();let result="";
    while(true){
     const {value,done}=await reader.read();if(done)break;
     result+=decoder.decode(value,{stream:true});
     if(thisRequest===requestNumber)setTranslation(result);
    }
    result+=decoder.decode();
    if(thisRequest===requestNumber&&result.trim())setTranslation(result);
   }catch(e){
    if(thisRequest===requestNumber&&!stopped)setError(e instanceof Error?e.message:"No se pudo traducir en directo.");
   }finally{
    requestRunning=false;
    if(pendingText&&pendingText!==lastRequested){
     const next=pendingText;pendingText="";
     void runLiveTranslation(next);
    }else if(stopped&&latestTranscript.trim()&&latestTranscript!==lastRequested){
     void runLiveTranslation(latestTranscript);
    }
   }
  };
  const scheduleTranslation=(text:string,immediate=false)=>{
   if(!text.trim())return;
   if(timer)clearTimeout(timer);
   if(requestRunning){pendingText=text;return;}
   timer=setTimeout(()=>{timer=undefined;void runLiveTranslation(text);},immediate?0:350);
  };
  rec.onresult=(event)=>{
   let transcript="";
   for(let i=0;i<event.results.length;i++){
    const item=event.results[i];const wordText=item?.[0]?.transcript||"";
    if(wordText)transcript+=wordText;
   }
   const clean=transcript.trim();
   if(!clean)return;
   latestTranscript=clean;setSource(clean);
   // Interim hypotheses update the source immediately; the target translation
   // is refreshed continuously, with a short debounce to avoid one API call per phoneme.
   scheduleTranslation(clean);
  };
  rec.onerror=(event)=>{
   stopped=true;setListening(false);setActiveRecognition(null);
   setError(event.error==="not-allowed"?"Permite el acceso al micrófono para usar el dictado.":event.error==="no-speech"?"No se detectó voz. Puedes volver a intentarlo.":"Se interrumpió el reconocimiento de voz. Inténtalo de nuevo.");
   if(timer)clearTimeout(timer);
   if(latestTranscript.trim())scheduleTranslation(latestTranscript,true);
  };
  rec.onend=()=>{
   setListening(false);stopped=true;
   if(timer)clearTimeout(timer);
   if(latestTranscript.trim()){
    if(requestRunning)pendingText=latestTranscript;
    else if(latestTranscript!==lastRequested)void runLiveTranslation(latestTranscript);
   }
  };
  setListening(true);setActiveRecognition(rec);try{rec.start();}catch{stopped=true;setListening(false);setActiveRecognition(null);setError("No se pudo iniciar el micrófono. Inténtalo otra vez.");}
 }

 return <main className="app">
  <header><div className="brand"><span className="logo"><Languages size={22}/></span><span>FRANÇAIS <b>AI</b><small>TRADUCCIÓN INTELIGENTE</small></span></div>
   <nav><button className={tab==="translate"?"active":""} onClick={()=>setTab("translate")}>Traductor</button><button className={tab==="learn"?"active":""} onClick={()=>setTab("learn")}><BookOpen size={16}/> Mi aprendizaje</button></nav><span className="online">● IA disponible</span>
  </header>
  <section className="hero"><span className="eyebrow"><Sparkles size={14}/> TU PUENTE ENTRE DOS IDIOMAS</span><h1>Piensa en español.<br/><em>Habla en francés.</em></h1><p>Traduce, escucha y construye tu vocabulario paso a paso.</p></section>
  {tab==="translate"?<section className="translator">
   <section className="voice-toolbar"><div className="voice-toolbar-title"><span className="voice-icon"><SlidersHorizontal size={17}/></span><div><strong>Voz y reproducción</strong><small>Configura cómo escucharás cada traducción</small></div><button type="button" className="refresh-voices" onClick={()=>setVoices(window.speechSynthesis.getVoices())} title="Actualizar voces"><RefreshCw size={16}/></button></div>
    <div className="voice-toolbar-controls"><div className="voice-choice"><label htmlFor="voice-select">VOZ {languageKey==="fr"?"FRANCESA":"ESPAÑOLA"}</label><select id="voice-select" value={selectedVoice?.voiceURI||""} onChange={e=>setVoiceChoices(v=>({...v,[languageKey]:e.target.value}))}>{matchingVoices.length===0?<option value="">No hay voces detectadas</option>:matchingVoices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}{v.default?" · Predeterminada":""}</option>)}</select>{matchingVoices.length===0&&<small className="voice-note">Instala voces en Android y pulsa actualizar.</small>}</div>
     <div className="rate-choice"><label htmlFor="speech-rate">VELOCIDAD <b>{speechRate.toFixed(2)}×</b></label><input id="speech-rate" type="range" min="0.75" max="1.35" step="0.05" value={speechRate} onChange={e=>setSpeechRate(Number(e.target.value))}/><div className="rate-ends"><span>Más pausada</span><span>Más rápida</span></div></div>
     <button type="button" className="test-voice" onClick={()=>speak(direction==="es-fr"?"Bonjour ! Comment allez-vous ?":"¡Hola! ¿Cómo estás?")}><Volume2 size={16}/> Probar</button></div>
   </section>
   <div className="langbar"><strong>{direction==="es-fr"?"🇪🇸 Español":"🇫🇷 Français"}</strong><button className="swap" onClick={swap} aria-label="Intercambiar idiomas"><ArrowLeftRight/></button><strong>{direction==="es-fr"?"🇫🇷 Français":"🇪🇸 Español"}</strong></div>
   <div className="panels"><div className="panel"><label>ESCRIBE O DICTA</label><textarea value={source} onChange={e=>setSource(e.target.value)} placeholder="Escribe aquí lo que quieres traducir…"/><div className="actions"><button onClick={listening?stopDictation:dictate} disabled={busy&&!listening}><Mic size={16}/> {listening?"Detener dictado":"Dictar en directo"}</button><span>{source.length}/5000</span></div></div>
    <div className="panel result"><label>TRADUCCIÓN</label><div className="output">{busy?"Recibiendo traducción…":translation||"Tu traducción aparecerá aquí…"}</div><div className="actions"><button disabled={!translation||busy} onClick={()=>speak(translation)}><Volume2 size={16}/> Escuchar</button><button disabled={!translation||busy} onClick={()=>navigator.clipboard.writeText(translation)}><Copy size={16}/> Copiar</button></div></div></div>
   {error&&<p className="error">{error}</p>}<div className="submit"><span>La traducción aparece progresivamente; el contenido final no se modifica.</span><button disabled={busy||!source.trim()} onClick={translate}>{busy?"Traduciendo…":"Traducir ahora"} <Sparkles size={16}/></button></div>
  </section>:<section className="learning"><h2>Tu historial de aprendizaje</h2><p>Las traducciones que practiques aparecerán aquí para repasarlas.</p>{history.length?history.map((h,i)=><article key={i}><small>{new Date(h.date).toLocaleString()}</small><p>{h.source}</p><b>{h.translation}</b><button onClick={()=>speak(h.translation)}><Volume2 size={15}/> Escuchar</button></article>):<div className="empty">Todavía no hay traducciones. Empieza con una frase sencilla.</div>}</section>}
  <footer>FRANÇAIS AI <span>Aprender un idioma es abrir una puerta.</span></footer>
 </main>;
}
