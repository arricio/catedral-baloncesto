# Acorde · Estudio musical

Aplicación web (móvil y portátil, instalable como app) para crear canciones al estilo de los generadores con IA, y editarlas en un estudio completo.

## Crear (pantalla principal)
- **Sencillo**: describe la canción («una salsa alegre sobre la playa, voz femenina») y pulsa **Crear**.
- **Personalizado**: pega o escribe tu letra (`[verse]`, `[chorus]`, `[bridge]`), o pulsa «✨ Escribir letra por mí»; elige estilo, título y duración.
- **Motores**:
  - **☁️ IA con voz**: usa el modelo abierto ACE-Step en Hugging Face (gratis). Canta la letra. Depende de la cuota gratuita del servidor; con un token propio de Hugging Face («🔑 Ajustes de IA») hay más cuota y letras con IA.
  - **⚡ Rápido**: compone, arregla y mezcla una versión instrumental en el propio dispositivo, sin conexión.
- **Mis canciones**: biblioteca con portada, reproductor, descarga, «me gusta», nueva versión, ver letra y **Abrir en el estudio** para editarla, hacer un remix o un cover.

## Estudio
Canción (arreglo), Editor (piano roll y batería), Mezclador, Componer con estilo (27 estilos: pop, reggaetón, salsa, bachata, merengue, rumba española, pasodoble, ska, electrónica…) y Cover y Remix (separar voz, cambiar tempo y tono, detectar BPM y tonalidad, extraer melodía, trocear). Exporta WAV, pistas por separado, MIDI y proyecto `.acorde`.

Todo se guarda en el navegador (IndexedDB); nada se sube salvo las peticiones a la IA en la nube.
