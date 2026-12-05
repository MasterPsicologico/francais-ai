"use client";
import { useEffect, useRef, useState } from "react";
import { createSilenceFinalizer } from "../lib/live-speech-timing.mjs";
import { ArrowLeftRight, BookOpen, Copy, Languages, Mic, Volume2, Sparkles, RefreshCw, SlidersHorizontal, Activity, Trash2 } from "lucide-react";

type Direction = "es-fr" | "fr-es";
type Saved = { source: string; translation: string; date: number };
type DiagnosticEvent = { id: number; at: string; elapsed: number; stage: string; detail: string; level: "info" | "success" | "warning" | "error"; duration?: number };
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
 const [tab,setTab]=useState<"translate"|"learn"|"diagnostics">("translate");
 const [diagnostics,setDiagnostics]=useState<DiagnosticEvent[]>([]);
 const [liveDebounceMs,setLiveDebounceMs]=useState(120);
 const [sessionStarted]=useState(()=>Date.now());
 const [diagnosticCounter,setDiagnosticCounter]=useState(0);
 function logDiagnostic(stage:string,detail:string,level:DiagnosticEvent["level"]="info",duration?:number){
  const event:DiagnosticEvent={id:Date.now()+Math.random(),at:new Date().toLocaleTimeString(),elapsed:Date.now()-sessionStarted,stage,detail,level,duration};
  setDiagnostics(items=>[event,...items].slice(0,150));setDiagnosticCounter(n=>n+1);
 }
 const [listening,setListening]=useState(false);
 const [activeRecognition,setActiveRecognition]=useState<SpeechRecognitionLike|null>(null);
 const manuallyStoppedRef=useRef(false);
 const silenceFinalizerRef=useRef<{activity:()=>void;cancel:()=>void}|null>(null);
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
  if(chosen)u.voice=chosen;
  logDiagnostic("Síntesis de voz","Fragmento enviado a la voz "+(chosen?.name||language)+"; "+value.length+" caracteres.");
  u.onstart=()=>logDiagnostic("Audio iniciado","El navegador comenzó a reproducir el fragmento.","success");
  u.onend=()=>logDiagnostic("Audio finalizado","Terminó la reproducción del fragmento.","success");
  u.onerror=(event)=>logDiagnostic("Error de audio",event.error||"No se pudo reproducir el fragmento.","error");
  window.speechSynthesis.speak(u);
 }
 function playUiCue(kind:"start"|"stop"|"complete"){
  try{
   const AudioContextClass=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
   if(!AudioContextClass)return;
   const context=new AudioContextClass();const now=context.currentTime;
   const notes=kind==="start"?[880]:kind==="stop"?[660]:[740,990];
   notes.forEach((frequency,index)=>{const oscillator=context.createOscillator();const gain=context.createGain();oscillator.type="sine";oscillator.frequency.value=frequency;const start=now+index*0.105;gain.gain.setValueAtTime(0.0001,start);gain.gain.exponentialRampToValueAtTime(0.075,start+0.012);gain.gain.exponentialRampToValueAtTime(0.0001,start+0.095);oscillator.connect(gain);gain.connect(context.destination);oscillator.start(start);oscillator.stop(start+0.105);});
   window.setTimeout(()=>{void context.close().catch(()=>{});},450);
   logDiagnostic("Aviso sonoro","Se reprodujo la señal "+(kind==="start"?"de inicio":kind==="stop"?"de finalización":"de traducción")+".","success");
  }catch(e){logDiagnostic("Aviso sonoro no disponible",e instanceof Error?e.message:"El navegador bloqueó el sonido.","warning");}
 }
 function speak(value:string, language=target){
  if(!value.trim()||!("speechSynthesis" in window))return;
  window.speechSynthesis.cancel();speakFragment(value,language);
 }
 async function translateText(text:string, playAudio=false){
  const cleanText=text.trim();if(!cleanText||busy)return;
  const requestStarted=performance.now();logDiagnostic("Solicitud iniciada","Traducción manual; texto recibido ("+cleanText.length+" caracteres).");
  setBusy(true);setError("");setTranslation("");
  try{
   const currentDirection=direction;
   const fetchStarted=performance.now();logDiagnostic("Conexión con API","Enviando solicitud al servidor de traducción.");
   const r=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:cleanText,direction:currentDirection})});
   logDiagnostic("Respuesta HTTP","Servidor respondió con estado "+r.status+"."+(r.headers.get("Server-Timing")?" · "+r.headers.get("Server-Timing"):""),r.ok?"success":"error",performance.now()-fetchStarted);
   if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.error||"Error de traducción");}
   if(!r.body)throw new Error("El navegador no pudo recibir la traducción.");
   const reader=r.body.getReader();const decoder=new TextDecoder();let result="";let firstChunk=true;const streamStarted=performance.now();
   const speechLanguage=currentDirection==="es-fr"?"fr-FR":"es-ES";
   let pendingSpeech="";
   if(playAudio&&"speechSynthesis" in window)window.speechSynthesis.cancel();
   const queueReadySpeech=(final=false)=>{
    if(!playAudio||!("speechSynthesis" in window))return;
    while(pendingSpeech.trim()){
     const sentence=pendingSpeech.match(/^[\s\S]*?[.!?…](?:["'»)]*)\s+/);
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
    if(firstChunk){firstChunk=false;logDiagnostic("Primer fragmento recibido","La traducción comenzó a llegar.", "success",performance.now()-streamStarted);}
    result+=piece;setTranslation(result);
    if(playAudio){pendingSpeech+=piece;queueReadySpeech();}
   }
   const finalPiece=decoder.decode();
   if(finalPiece){result+=finalPiece;setTranslation(result);if(playAudio)pendingSpeech+=finalPiece;}
   if(playAudio)queueReadySpeech(true);
   if(!result.trim())throw new Error("El modelo devolvió una respuesta vacía.");
   setTranslation(result);
   setHistory(h=>[{source:cleanText,translation:result,date:Date.now()},...h].slice(0,100));
   logDiagnostic("Traducción completada","Se recibieron "+result.length+" caracteres.","success",performance.now()-requestStarted);
  }catch(e){const message=e instanceof Error?e.message:"Error inesperado";setError(message);logDiagnostic("Error de traducción",message,"error",performance.now()-requestStarted);}
  finally{setBusy(false);}
 }
 function translate(){void translateText(source,true);}
 function swap(){setDirection(d=>d==="es-fr"?"fr-es":"es-fr");setSource(translation);setTranslation(source);}
 function stopDictation(){manuallyStoppedRef.current=true;silenceFinalizerRef.current?.cancel();activeRecognition?.stop();setListening(false);logDiagnostic("Dictado detenido","Se solicitó detener el micrófono; se enviará la última transcripción.");}
 function dictate(){
  manuallyStoppedRef.current=false;
  const speechWindow=window as WindowWithSpeechRecognition;const Recognition=speechWindow.SpeechRecognition||speechWindow.webkitSpeechRecognition;
  if(!Recognition){setError("El dictado en tiempo real no está disponible en este navegador. Prueba con Chrome.");return;}
  setError("");setSource("");setTranslation("");playUiCue("start");
  const rec=new Recognition();rec.lang=direction==="es-fr"?"es-ES":"fr-FR";
  const recognitionStarted=performance.now();let firstSpeechResult=true;logDiagnostic("Micrófono solicitado","Iniciando reconocimiento "+rec.lang+".");
  rec.continuous=true;rec.interimResults=true;
  let latestTranscript="";let lastRequested="";let lastResult="";let lastResultText="";let lastSavedTranscript="";let timer:ReturnType<typeof setTimeout>|undefined;
  let activeRequests=0;let pendingText="";let pendingFinal=false;let requestNumber=0;let fatalRecognitionError=false;let spokenTranslation="";
  const languageDirection=direction;const speechLanguage=direction==="es-fr"?"fr-FR":"es-ES";
  const silenceFinalizer=createSilenceFinalizer(()=>{
   if(manuallyStoppedRef.current)return;
   logDiagnostic("Pausa de 2 segundos","Se detectaron 2 segundos sin voz: se cierra el dictado y se envía la traducción final inmediatamente.","success");
   manuallyStoppedRef.current=true;setListening(false);
   if(latestTranscript.trim())scheduleTranslation(latestTranscript,true,true);
   try{rec.stop();}catch{}
  },2000);
  silenceFinalizerRef.current=silenceFinalizer;
  const saveFinalResult=(original:string,result:string)=>{
   if(!original.trim()||!result.trim()||lastSavedTranscript===original)return;
   lastSavedTranscript=original;setHistory(items=>[{source:original,translation:result,date:Date.now()},...items].slice(0,100));
  };
  const queueStableSpeech=(value:string,final=false)=>{
   if(!value.trim()||!("speechSynthesis" in window))return;
   const normalized=value.replace(/\s+/g," ").trim();
   const words=normalized.split(" ");
   const stable=final?normalized:words.length>1?words.slice(0,-1).join(" "):"";
   if(!stable)return;
   const already=spokenTranslation;
   if(stable===already||stable.startsWith(already+" ")){
    const suffix=stable.slice(already.length).trim();
    if(suffix)speakFragment(suffix,speechLanguage);
    spokenTranslation=stable;
   }else if(final){
    logDiagnostic("Corrección final de voz","La traducción cambió respecto al fragmento provisional; se reproduce la frase corregida.","warning");
    speakFragment(normalized,speechLanguage);spokenTranslation=normalized;
   }
  };
  const pumpTranslation=async()=>{
   if(activeRequests>=2||!pendingText.trim())return;
   const text=pendingText;const isFinal=pendingFinal;pendingText="";pendingFinal=false;
   if(text===lastRequested){
    if(isFinal&&lastResult&&lastResultText===text){setTranslation(lastResult);queueStableSpeech(lastResult,true);saveFinalResult(text,lastResult);return;}
    if(!isFinal)return;
   }
   activeRequests++;lastRequested=text;const thisRequest=++requestNumber;const liveStarted=performance.now();
   logDiagnostic(isFinal?"Envío inmediato al finalizar el habla":"Actualización de traducción en directo","Se envían "+text.length+" caracteres; máximo 2 solicitudes simultáneas para no bloquear la actualización más reciente.");
   try{
    const response=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,direction:languageDirection})});
    if(!response.ok){const d=await response.json().catch(()=>({}));throw new Error(d.error||"Error de traducción");}
    logDiagnostic("API en directo","Respuesta HTTP "+response.status+"."+(response.headers.get("Server-Timing")?" · "+response.headers.get("Server-Timing"):""),"success",performance.now()-liveStarted);
    if(!response.body)throw new Error("El navegador no pudo recibir la traducción.");
    const reader=response.body.getReader();const decoder=new TextDecoder();let result="";let firstChunk=true;
    while(true){
     const {value,done}=await reader.read();if(done)break;
     const part=decoder.decode(value,{stream:true});if(!part)continue;result+=part;
     if(firstChunk){firstChunk=false;logDiagnostic("Primer fragmento de traducción","La traducción comenzó a llegar; el micrófono puede seguir activo.","success",performance.now()-liveStarted);}
     if(thisRequest===requestNumber){setTranslation(result);queueStableSpeech(result,false);}
    }
    result+=decoder.decode();
    if(thisRequest===requestNumber&&result.trim()){
     lastResult=result.trim();lastResultText=text;setTranslation(lastResult);
     queueStableSpeech(lastResult,isFinal&&!pendingText.trim());
     if(isFinal)saveFinalResult(text,lastResult);
     logDiagnostic("Actualización en directo terminada","Traducción actualizada ("+lastResult.length+" caracteres).","success",performance.now()-liveStarted);
    }
   }catch(e){
    const message=e instanceof Error?e.message:"No se pudo traducir en directo.";
    if(thisRequest===requestNumber){setError(message);logDiagnostic("Fallo de traducción en directo",message,"error",performance.now()-liveStarted);}
   }finally{
    activeRequests--;
    if(pendingText.trim())void pumpTranslation();
   }
  };
  const scheduleTranslation=(text:string,immediate=false,final=false)=>{
   if(!text.trim())return;
   pendingText=text;pendingFinal=pendingFinal||final;
   if(timer)clearTimeout(timer);
   timer=setTimeout(()=>{timer=undefined;void pumpTranslation();},immediate?0:liveDebounceMs);
  };
  const restartRecognition=()=>{
   if(manuallyStoppedRef.current||fatalRecognitionError)return;
   try{rec.start();setListening(true);setActiveRecognition(rec);logDiagnostic("Micrófono reanudado","El navegador reanudó el reconocimiento; el contador de silencio sigue activo.","success");}
   catch{setTimeout(()=>{if(manuallyStoppedRef.current||fatalRecognitionError)return;try{rec.start();setListening(true);setActiveRecognition(rec);}catch(e){logDiagnostic("No se pudo reanudar el micrófono",e instanceof Error?e.message:"Error al reanudar","warning");}},250);}
  };
  rec.onresult=(event)=>{
   silenceFinalizer.activity();
   let transcript="";
   for(let i=0;i<event.results.length;i++){const item=event.results[i];const wordText=item?.[0]?.transcript||"";if(wordText)transcript+=wordText;}
   const clean=transcript.trim();if(!clean||clean===latestTranscript)return;
   if(firstSpeechResult){firstSpeechResult=false;logDiagnostic("Primera transcripción","El navegador entregó el primer texto provisional.","success",performance.now()-recognitionStarted);}
   latestTranscript=clean;setSource(clean);
   logDiagnostic("Texto reconocido en directo","Transcripción actualizada ("+clean.length+" caracteres); se programa traducción en "+liveDebounceMs+" ms.");
   scheduleTranslation(clean);
  };
  rec.onerror=(event)=>{
   const code=event.error||"unknown";
   if(manuallyStoppedRef.current||code==="aborted")return;
   if(code==="not-allowed"||code==="service-not-allowed"){fatalRecognitionError=true;setError("Permite el acceso al micrófono para usar el dictado.");}
   else if(code!=="no-speech"){setError("Se interrumpió el reconocimiento de voz ("+code+"). Intentando reanudar.");}
   logDiagnostic("Evento de reconocimiento",code==="no-speech"?"El navegador detectó una pausa; se conserva la transcripción.":code,"warning");
  };
  rec.onend=()=>{
   setListening(false);setActiveRecognition(null);
   if(manuallyStoppedRef.current){
    silenceFinalizer.cancel();
    if(latestTranscript.trim())scheduleTranslation(latestTranscript,true,true);
    playUiCue("stop");logDiagnostic("Dictado finalizado","La sesión terminó; se envió la última transcripción.","success");return;
   }
   if(latestTranscript.trim())scheduleTranslation(latestTranscript,true,false);
   logDiagnostic("Reinicio del reconocimiento","El navegador cerró un ciclo de escucha; se reanuda sin finalizar la sesión.");
   restartRecognition();
  };
  setListening(true);setActiveRecognition(rec);logDiagnostic("Micrófono activo","Traducción provisional con espera de 180 ms y cierre automático tras 2 segundos sin voz.","success");
  try{rec.start();}catch{fatalRecognitionError=true;silenceFinalizer.cancel();setListening(false);setActiveRecognition(null);playUiCue("stop");setError("No se pudo iniciar el micrófono. Inténtalo otra vez.");}
 }
 return <main className="app">
  <header><div className="brand"><span className="logo"><Languages size={22}/></span><span>FRANÇAIS <b>AI</b><small>TRADUCCIÓN INTELIGENTE</small></span></div>
   <nav><button className={tab==="translate"?"active":""} onClick={()=>setTab("translate")}>Traductor</button><button className={tab==="learn"?"active":""} onClick={()=>setTab("learn")}><BookOpen size={16}/> Mi aprendizaje</button><button className={tab==="diagnostics"?"active":""} onClick={()=>setTab("diagnostics")}><Activity size={16}/> Diagnóstico</button></nav><span className="online">● IA disponible</span>
  </header>
  <section className="hero"><span className="eyebrow"><Sparkles size={14}/> TU PUENTE ENTRE DOS IDIOMAS</span><h1>Piensa en español.<br/><em>Habla en francés.</em></h1><p>Traduce, escucha y construye tu vocabulario paso a paso.</p></section>
  {tab==="translate"?<section className="translator">
   <section className="voice-toolbar"><div className="voice-toolbar-title"><span className="voice-icon"><SlidersHorizontal size={17}/></span><div><strong>Voz y reproducción</strong><small>Configura cómo escucharás cada traducción</small></div><button type="button" className="refresh-voices" onClick={()=>setVoices(window.speechSynthesis.getVoices())} title="Actualizar voces"><RefreshCw size={16}/></button></div>
    <div className="voice-toolbar-controls"><div className="voice-choice"><label htmlFor="voice-select">VOZ {languageKey==="fr"?"FRANCESA":"ESPAÑOLA"}</label><select id="voice-select" value={selectedVoice?.voiceURI||""} onChange={e=>setVoiceChoices(v=>({...v,[languageKey]:e.target.value}))}>{matchingVoices.length===0?<option value="">No hay voces detectadas</option>:matchingVoices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}{v.default?" · Predeterminada":""}</option>)}</select>{matchingVoices.length===0&&<small className="voice-note">Instala voces en Android y pulsa actualizar.</small>}</div>
     <div className="rate-choice"><label htmlFor="speech-rate">VELOCIDAD <b>{speechRate.toFixed(2)}×</b></label><input id="speech-rate" type="range" min="0.75" max="1.35" step="0.05" value={speechRate} onChange={e=>setSpeechRate(Number(e.target.value))}/><div className="rate-ends"><span>Más pausada</span><span>Más rápida</span></div></div>
     <button type="button" className="test-voice" onClick={()=>speak(direction==="es-fr"?"Bonjour ! Comment allez-vous ?":"¡Hola! ¿Cómo estás?")}><Volume2 size={16}/> Probar</button></div>
   </section>
   <div className="langbar"><strong>{direction==="es-fr"?"🇪🇸 Español":"🇫🇷 Français"}</strong><button className="swap" onClick={swap} aria-label="Intercambiar idiomas"><ArrowLeftRight/></button><strong>{direction==="es-fr"?"🇫🇷 Français":"🇪🇸 Español"}</strong></div>
   <div className="panels"><div className="panel"><label>ESCRIBE O DICTA</label><textarea value={source} onChange={e=>setSource(e.target.value)} placeholder="Escribe aquí lo que quieres traducir…"/><div className="actions"><button onClick={listening?stopDictation:dictate} disabled={busy&&!listening}><Mic size={16}/> Dictar en directo</button><span>{source.length}/5000</span></div></div>
    <div className="panel result"><label>TRADUCCIÓN</label><div className="output">{busy?"Recibiendo traducción…":translation||"Tu traducción aparecerá aquí…"}</div><div className="actions"><button disabled={!translation||busy} onClick={()=>speak(translation)}><Volume2 size={16}/> Escuchar</button><button disabled={!translation||busy} onClick={()=>navigator.clipboard.writeText(translation)}><Copy size={16}/> Copiar</button></div></div></div>
   {error&&<p className="error">{error}</p>}<div className="submit"><span>La traducción aparece progresivamente; el contenido final no se modifica.</span><button disabled={busy||!source.trim()} onClick={translate}>{busy?"Traduciendo…":"Traducir ahora"} <Sparkles size={16}/></button></div>
  </section>:tab==="learn"?<section className="learning"><h2>Tu historial de aprendizaje</h2><p>Las traducciones que practiques aparecerán aquí para repasarlas.</p>{history.length?history.map((h,i)=><article key={i}><small>{new Date(h.date).toLocaleString()}</small><p>{h.source}</p><b>{h.translation}</b><button onClick={()=>speak(h.translation)}><Volume2 size={15}/> Escuchar</button></article>):<div className="empty">Todavía no hay traducciones. Empieza con una frase sencilla.</div>}</section>:null}
  {tab==="diagnostics"?<section className="diagnostics">
   <div className="diagnostics-head"><div><span className="eyebrow"><Activity size={14}/> MONITOR DE RENDIMIENTO</span><h2>Diagnóstico inteligente</h2><p>Registro técnico de reconocimiento, red, traducción y reproducción durante esta sesión.</p></div><button onClick={()=>setDiagnostics([])}><Trash2 size={15}/> Limpiar registro</button></div>
   <div className="diagnostic-metrics"><article><small>EVENTOS REGISTRADOS</small><strong>{diagnosticCounter}</strong></article><article><small>ESTADO DEL MICRÓFONO</small><strong>{listening?"Activo":"Inactivo"}</strong></article><article><small>AJUSTE DE ACTUALIZACIÓN</small><strong>{liveDebounceMs} ms</strong></article><article><small>TIEMPO DE SESIÓN</small><strong>{Math.round((Date.now()-sessionStarted)/1000)} s</strong></article></div>
   <div className="diagnostic-advice"><strong>Optimización automática controlada</strong><p>El sistema registra los tiempos y adapta la espera entre actualizaciones para evitar saturar la API. No cambia el modelo ni modifica código de producción.</p><div className="diagnostic-actions"><button onClick={()=>setLiveDebounceMs(v=>Math.max(40,v-20))}>Más frecuente</button><button onClick={()=>setLiveDebounceMs(v=>Math.min(500,v+20))}>Menos solicitudes</button><button onClick={()=>setLiveDebounceMs(120)}>Restablecer</button></div></div>
   <div className="diagnostic-log-head"><strong>Registro de actividad</strong><span>{diagnostics.length} eventos visibles · máximo 150</span></div>
   <div className="diagnostic-log">{diagnostics.length?diagnostics.map(item=><article key={item.id} className={"diagnostic-event "+item.level}><div className="diagnostic-event-top"><strong>{item.stage}</strong><time>{item.at}</time></div><p>{item.detail}</p><small>+{(item.elapsed/1000).toFixed(1)} s desde inicio{item.duration!==undefined?" · Duración: "+Math.round(item.duration)+" ms":""}</small></article>):<div className="diagnostic-empty">Aún no hay actividad registrada. Inicia una traducción o un dictado y aquí aparecerá cada etapa.</div>}</div>
   <button className="diagnostic-export" onClick={()=>navigator.clipboard.writeText(JSON.stringify({sessionStarted:new Date(sessionStarted).toISOString(),liveDebounceMs,events:diagnostics},null,2))}>Copiar informe técnico</button>
  </section>:null}
  <footer>FRANÇAIS AI <span>Aprender un idioma es abrir una puerta.</span></footer>
 </main>;
}
