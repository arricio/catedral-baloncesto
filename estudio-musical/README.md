# Acorde · Estudio musical

Aplicación web (móvil y portátil, instalable como app) para crear canciones al estilo de los generadores con IA, y editarlas en un estudio completo.

## Crear (pantalla principal)
- **Sencillo**: describe la canción («una salsa alegre sobre la playa, voz femenina») y pulsa **Crear**.
- **Personalizado**: pega o escribe tu letra (`[verse]`, `[chorus]`, `[bridge]`), o pulsa «✨ Escribir letra por mí»; elige estilo, título y duración.
- **Cantantes Acorde (propios, gratis y sin conexión)**: la app escribe la letra en español, la divide en sílabas con pronunciación de España, inventa la melodía sobre los acordes y la canta con un sintetizador de voz por formantes hecho a mano. 8 voces: Lucía, Carmen, Alba y Rocío (mujeres); Javier, Manuel, Antonio y Dani (hombres). Arreglos: solista, solista con coros, dúo (hombre y mujer) o coro completo. Pulsa una voz para oírla.
- **Voz IA en la nube (opcional)**: modelo abierto ACE-Step 1.5 en Hugging Face, gratis y sin cuentas; voz más realista, depende del cupo gratuito del servidor.
- **Mis canciones**: biblioteca con portada, reproductor, descarga, «me gusta», nueva versión, ver letra y **Abrir en el estudio** para editarla, hacer un remix o un cover.

## Estudio
Canción (arreglo), Editor (piano roll y batería), Mezclador, Componer con estilo (27 estilos: pop, reggaetón, salsa, bachata, merengue, rumba española, pasodoble, ska, electrónica…) y Cover y Remix (separar voz, cambiar tempo y tono, detectar BPM y tonalidad, extraer melodía, trocear). Exporta WAV, pistas por separado, MIDI y proyecto `.acorde`.

Todo se guarda en el navegador (IndexedDB); nada se sube salvo las peticiones a la IA en la nube.
