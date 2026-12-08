// Letras: generador propio en español (sin conexión) y, si hay token, IA de texto de Hugging Face
import { rng } from './util.js';

const T = {
  amor: {
    words: /amor|enamor|quiero|beso|corazón|corazon|romant|te amo|pareja|novia|novio/i,
    titles: ['Contigo', 'Tu mirada', 'Solo tú', 'Latido', 'Mi lugar eres tú'],
    verse: [
      ['Desde que llegaste todo es distinto', 'la luna me habla, me guía el instinto', 'tus ojos me cuentan lo que no se ve', 'y bailo despacio contigo otra vez'],
      ['Me miras y el mundo se para un segundo', 'contigo no hay prisa, no hay nada profundo', 'que no se ilumine si estás a mi lado', 'tu voz es el mar y yo un barco anclado'],
      ['Guardé tu sonrisa en un rincón del pecho', 'la llevo conmigo, la llevo derecho', 'y cuando la noche se vuelve más fría', 'te pienso y de pronto se me hace de día'],
    ],
    chorus: [
      ['Contigo, contigo, el cielo es más grande', 'contigo, contigo, no hay nada que mande', 'más que este latido que dice tu nombre', 'contigo me sobra, contigo soy hombre'],
      ['Quédate un poco más, no te vayas', 'que el sol se nos muere detrás de la playa', 'quédate un poco más, dame la mano', 'que lo que sentimos no puede ser en vano'],
      ['Eres mi lugar, mi casa, mi suerte', 'el miedo se va cuando puedo tenerte', 'eres mi lugar, mi norte, mi calma', 'te llevo tatuada en el fondo del alma'],
    ],
    bridge: [['Y si mañana se apaga la luz', 'yo sigo encendido, me alumbras tú'], ['Paso a paso, beso a beso', 'siempre vuelvo, siempre regreso']],
  },
  desamor: {
    words: /desamor|triste|llor|olvid|adiós|adios|ruptura|perd|soledad|sola|solo|dolor|echo de menos|extraño/i,
    titles: ['Sin ti', 'Lo que quedó', 'Ceniza', 'Ya no estás', 'La última vez'],
    verse: [
      ['Quedó tu perfume colgado en la puerta', 'la casa en silencio, la radio despierta', 'repite canciones que hablaban de ti', 'y yo no consigo salir de aquí'],
      ['Las fotos se apagan en el teléfono', 'te escribo mensajes que nunca te mando', 'la noche es más larga desde que te fuiste', 'y hasta la lluvia se ha puesto triste'],
      ['Dijiste "mañana" y pasaron los meses', 'el tiempo no cura, solo nos envejece', 'camino las calles que fueron de dos', 'y cada esquina me dice adiós'],
    ],
    chorus: [
      ['Y ahora qué hago sin ti', 'con este frío que vive en mí', 'y ahora qué hago, dímelo tú', 'si se fue contigo toda la luz'],
      ['Ya no estás, ya no estás', 'y el reloj se niega a avanzar', 'ya no estás, ya no estás', 'y no sé cómo olvidar'],
    ],
    bridge: [['Quizá algún día vuelva a reír', 'pero esta noche no sé vivir'], ['Lo que quedó fue ceniza y canción', 'un hueco enorme en el corazón']],
  },
  fiesta: {
    words: /fiesta|baila|bailar|perreo|disco|noche|party|discoteca|celebr|gozar|rumba|salsa|merengue|reggaet/i,
    titles: ['Que no pare', 'Toda la noche', 'Fuego en la pista', 'Mueve', 'Hasta que salga el sol'],
    verse: [
      ['Las luces se encienden, empieza la cosa', 'la pista se llena, la noche es preciosa', 'levanta las manos, que suba el calor', 'que hoy no hay problemas, que hoy no hay dolor'],
      ['Llegamos con ganas, la gente prendida', 'el ritmo nos mueve, nos cambia la vida', 'el bajo retumba debajo del pie', 'y nadie se sienta, nadie se fue'],
      ['Tu cintura dice lo que no se dice', 'el DJ lo sabe y lo repite', 'un paso adelante, un paso hacia atrás', 'mañana no importa, mañana verás'],
    ],
    chorus: [
      ['Que no pare, que no pare la música', 'esta noche es única, única', 'que no pare, que suba el volumen', 'que todos los cuerpos se unen'],
      ['Toda la noche, toda la noche', 'bailando pegados sin ningún reproche', 'toda la noche hasta que salga el sol', 'que el mundo se mueve al son del tambor'],
      ['Mueve, mueve, mueve sin parar', 'la vida es corta, hay que gozar', 'mueve, mueve, que esto va a explotar', 'fuego en la pista, nadie va a frenar'],
    ],
    bridge: [['¡Arriba las manos! ¡Que suene más fuerte!', 'esta es la noche, esta es la suerte'], ['Uno, dos, tres, todo el mundo a bailar', 'cuatro, cinco, seis, nadie se va a quedar']],
  },
  verano: {
    words: /verano|playa|mar|sol|vacacion|arena|ola|tropical|calor|isla/i,
    titles: ['Verano eterno', 'Sal y sol', 'Brisa', 'Orilla', 'Atardecer'],
    verse: [
      ['Las chanclas, la arena, el mar de testigo', 'el sol en la espalda y tú aquí conmigo', 'un helado que gotea por tu mano', 'qué bonito es esto, qué bonito el verano'],
      ['La brisa nos trae olor a salitre', 'la tarde se dora, el cielo se viste', 'de naranja y rosa, de fuego y canción', 'y late más fuerte mi corazón'],
    ],
    chorus: [
      ['Verano eterno, no te vayas nunca', 'que el invierno espere, que la luna nos alumbra', 'verano eterno, sal en la piel', 'tus labios saben a mar y a miel'],
      ['Sal y sol, sol y sal', 'esta vida es tropical', 'sal y sol, baila conmigo', 'que el verano es nuestro amigo'],
    ],
    bridge: [['Y cuando acabe agosto y vuelva la rutina', 'te llevo en la memoria como una canción divina']],
  },
  superacion: {
    words: /super|lucha|fuerza|sueño|sueños|levant|ganar|campe|motiva|valiente|caer|vencer|éxito|exito/i,
    titles: ['De pie', 'Imparable', 'Más alto', 'Nada me para', 'Mi momento'],
    verse: [
      ['Me dijeron que no, que no iba a llegar', 'que mejor me quedara en mi sitio a esperar', 'pero tengo un fuego que no sabe dormir', 'y cada caída me enseña a seguir'],
      ['Las cicatrices son mapas que cuentan', 'las veces que el viento me puso a prueba', 'y aquí sigo en pie, con la mirada al frente', 'más fuerte que ayer, más vivo, más valiente'],
    ],
    chorus: [
      ['Nada me para, nada me frena', 'llevo un volcán corriendo en las venas', 'nada me para, voy a volar', 'más alto, más lejos, no voy a parar'],
      ['Este es mi momento, lo siento en el pecho', 'cada paso que doy es un paso bien hecho', 'este es mi momento, que tiemble el suelo', 'hoy toco el cielo, hoy toco el cielo'],
    ],
    bridge: [['Si caigo siete veces, me levanto ocho', 'el miedo se queda pequeño y roto']],
  },
  ciudad: {
    words: /ciudad|calle|barrio|madrid|urbano|metro|asfalto|luces|neón|neon/i,
    titles: ['Luces de ciudad', 'Mi barrio', 'Asfalto', 'Neón', 'Medianoche'],
    verse: [
      ['Las farolas pintan de oro la acera', 'el metro se lleva la última espera', 'hay ruido de motos y risas lejanas', 'la ciudad no duerme, ni duerme ni descansa'],
      ['Crecí en estas calles de ladrillo y cemento', 'aprendí de la vida mirando el momento', 'mi barrio me hizo, mi barrio me dio', 'lo poco que tengo y lo mucho que soy'],
    ],
    chorus: [
      ['Luces de ciudad, brillan por ti', 'mil historias que nunca escribí', 'luces de ciudad, guíame', 'que esta noche no sé dónde iré'],
      ['Esto es mi barrio, aquí está mi gente', 'aquí se respira de forma diferente', 'esto es mi barrio, mi esquina, mi hogar', 'aunque me vaya siempre voy a volver'],
    ],
    bridge: [['Medianoche en la avenida', 'cada luz es una vida']],
  },
  tierra: {
    words: /pueblo|tierra|león|leon|castilla|campo|raíz|raices|raíces|abuel|tradici|fiesta del pueblo|romería|romeria|paso ?doble|pasodoble|torero|toro/i,
    titles: ['Mi tierra', 'Raíces', 'Volver al pueblo', 'Campos de oro', 'Bandera de mi tierra'],
    verse: [
      ['Los campos de trigo se mecen al viento', 'la torre de piedra, la plaza, el sustento', 'mi abuela cantaba con voz de cristal', 'y aún me la sé, la canción ancestral'],
      ['Las fiestas de agosto, la banda en la plaza', 'el olor a leña saliendo de casa', 'las calles con flores, la gente al balcón', 'mi pueblo se lleva dentro del corazón'],
    ],
    chorus: [
      ['Ay, mi tierra, tierra querida', 'tú me diste raíces, tú me diste vida', 'ay, mi tierra, a ti he de volver', 'aquí aprendí a soñar y a crecer'],
      ['Que suene la banda, que suene el tambor', 'que bailen los mozos con todo el fervor', 'que suene la banda por calles y eras', 'que viva mi tierra, que viva mi tierra'],
    ],
    bridge: [['Y aunque me lleve la vida muy lejos', 'vuelvo a mi tierra, vuelvo a sus reflejos']],
  },
  libertad: {
    words: /libre|libertad|viaje|carretera|volar|camino|horizonte|aventura|escap/i,
    titles: ['Carretera', 'Libre', 'Horizonte', 'Sin mapa', 'Alas'],
    verse: [
      ['La mochila a la espalda y el mapa en el suelo', 'no sé dónde voy pero voy a mi vuelo', 'las ruedas cantando sobre el alquitrán', 'detrás se me quedan las penas y el plan'],
      ['Ventanilla abierta, la música alta', 'el viento me dice lo poco que falta', 'para ser quien quiero, para ser de verdad', 'el kilómetro cero de mi libertad'],
    ],
    chorus: [
      ['Libre, libre como el viento', 'libre, viviendo el momento', 'nadie me ata, nadie me para', 'el horizonte me llama a la cara'],
      ['Sin mapa, sin prisa, sin miedo a perderme', 'el mundo es tan grande que quiero tenerle', 'sin mapa, sin prisa, que lleve el camino', 'yo escribo mi propio destino'],
    ],
    bridge: [['Y si me pierdo, que sea en el mar', 'que perderse también es llegar']],
  },
};
T.general = { words: /./, titles: ['Mi canción', 'Hoy', 'Latidos', 'Todo lo que soy'], verse: [...T.libertad.verse, ...T.superacion.verse.slice(0, 1), ...T.amor.verse.slice(0, 1)], chorus: [...T.amor.chorus.slice(2), ...T.superacion.chorus.slice(0, 1), ...T.libertad.chorus.slice(0, 1)], bridge: T.libertad.bridge };

export function detectTheme(text) {
  for (const k of ['desamor', 'fiesta', 'verano', 'superacion', 'tierra', 'ciudad', 'libertad', 'amor']) if (T[k].words.test(text || '')) return k;
  return 'general';
}

export function localLyrics(prompt, seed = Date.now()) {
  const r = rng(seed), th = T[detectTheme(prompt)];
  const vs = [...th.verse].sort(() => r() - 0.5), ch = r.pick(th.chorus), br = r.pick(th.bridge);
  const out = ['[verse]', ...vs[0], '', '[chorus]', ...ch, '', '[verse]', ...(vs[1] || vs[0]), '', '[chorus]', ...ch, '', '[bridge]', ...br, '', '[chorus]', ...ch];
  return { title: r.pick(th.titles), lyrics: out.join('\n') };
}

// IA de texto (opcional, con el token de Hugging Face del usuario)
export async function aiLyrics(prompt, token) {
  const res = await fetch('https://router.huggingface.co/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({
      model: 'Qwen/Qwen2.5-72B-Instruct', max_tokens: 700, temperature: 0.9,
      messages: [
        { role: 'system', content: 'Eres un letrista profesional de canciones en español de España. Escribes letras originales, con rima y métrica cantable. Responde SOLO con: una primera línea "Título: ..." y después la letra usando las etiquetas [verse], [chorus] y [bridge] en líneas propias. Estructura: [verse], [chorus], [verse], [chorus], [bridge], [chorus]. Sin comentarios.' },
        { role: 'user', content: 'Escribe la letra de esta canción: ' + prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error('La IA de letras no respondió (' + res.status + ')');
  const txt = (await res.json()).choices?.[0]?.message?.content || '';
  const m = txt.match(/T[íi]tulo:\s*(.+)/i), lyrics = txt.replace(/T[íi]tulo:.*\n?/i, '').trim();
  if (!/\[(verse|chorus)\]/i.test(lyrics)) throw new Error('Respuesta de letra no válida');
  return { title: (m?.[1] || '').replace(/["«»*]/g, '').trim() || 'Canción', lyrics };
}
