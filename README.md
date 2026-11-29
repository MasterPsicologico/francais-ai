# Français AI

Aplicación web de traducción español ↔ francés con pronunciación y un espacio inicial de aprendizaje.

## Incluye
- Interfaz adaptable a móvil y escritorio.
- Traducción bidireccional mediante NVIDIA NIM.
- La clave NVIDIA se utiliza exclusivamente en el servidor.
- Pronunciación mediante Speech Synthesis del navegador.
- Dictado con Web Speech API cuando el navegador lo soporta.
- Historial local de traducciones con opción de escuchar de nuevo.

## Requisitos
- Node.js 20.9 o superior.
- Una clave NVIDIA API con acceso al modelo de traducción configurado.

## Instalación local
```bash
npm install
cp .env.example .env.local
```
Añade tu clave a `.env.local` y ejecuta:

```bash
npm run dev
```

Abre http://localhost:3000.

## Variables de entorno
- `NVIDIA_API_KEY`: clave privada de NVIDIA.
- `NVIDIA_TRANSLATION_MODEL`: por defecto `nvidia/riva-translate-4b-instruct-v2`.

## Despliegue en Vercel
1. Importa este repositorio desde Vercel.
2. En Settings → Environment Variables configura `NVIDIA_API_KEY`.
3. Configura opcionalmente `NVIDIA_TRANSLATION_MODEL`.
4. Ejecuta el despliegue.

**Seguridad:** nunca publiques la clave, no uses el prefijo `NEXT_PUBLIC_` y no compartas `.env.local`.

## Limitaciones de esta primera versión
- Historial guardado en el navegador; todavía no se sincroniza entre dispositivos.
- La voz depende de las voces instaladas en el navegador o sistema operativo.
- El dictado depende del soporte de Web Speech API.
- La pestaña de aprendizaje presenta el historial; el vocabulario enriquecido y la evaluación fonética quedan para una siguiente fase.
- La disponibilidad del modelo NVIDIA debe validarse con la cuenta y la clave API antes de considerar probada la integración.

## Próximas fases
1. Vocabulario con significado, pronunciación aproximada, género y ejemplos.
2. Seguimiento de progreso y ejercicios guiados.
3. Reconocimiento de voz dedicado y evaluación de pronunciación.
4. Base de datos y sincronización entre dispositivos.
