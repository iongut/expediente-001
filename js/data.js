/* =========================================================
   EXPEDIENTE 001 · LA ÚLTIMA VISITA
   Datos narrativos del caso (separados de la lógica del juego)
   ========================================================= */
window.CASE = {
  title: 'EXPEDIENTE 001',
  subtitle: 'LA ÚLTIMA VISITA',

  /* ---------- Llamada inicial ---------- */
  intro: [
    '|23:42. Llueve sobre la ciudad. Suena el teléfono.',
    'COMISARÍA|¿Detective? Siento la hora. Tenemos un muerto en la calle Almirante, 14, 3ºA.',
    'COMISARÍA|Daniel Varela. Periodista. Ruiz dice que es un robo que salió mal, pero el comisario quiere que lo mire usted.',
    'DETECTIVE|Nada sale mal por casualidad. Voy para allá.',
    '|00:05. Apartamento de Daniel Varela.'
  ],

  /* ---------- Declaración inicial de Ruiz ---------- */
  briefing: [
    { who: 'RUIZ', text: 'Detective. Gracias por venir con este tiempo.' },
    { who: 'RUIZ', text: 'La víctima es Daniel Varela, 54 años, periodista de investigación. Vivía solo.' },
    { who: 'RUIZ', text: 'La vecina del 3ºB, Carmen Ortega, oyó un golpe fuerte a las 23:05. Nos llamó a las 23:20.', fx: 'golpe' },
    { who: 'RUIZ', text: 'La puerta estaba cerrada con llave y sin forzar. Tuvimos que abrir con la llave del portero.', fx: 'puerta' },
    { who: 'RUIZ', text: 'Empezó a diluviar sobre las 23:00. Antes apenas chispeaba.', fx: 'tormenta' },
    { who: 'RUIZ', text: 'Esta noche le visitó Martín Salas, su antiguo editor y socio. Ya hemos hablado con él.' },
    { who: 'RUIZ', text: 'Dice que llegó a las 21:30, que hablaron cinco minutos en la puerta y que se fue a las 22:00. Después estuvo en el bar El Faro: pagó a las 22:47.', fx: 'declaracion' },
    { who: 'RUIZ', text: 'Para mí está claro: un ladrón entró por esa ventana, Daniel le sorprendió y en la pelea el reloj se paró a las 22:15. A esa hora Salas estaba en el bar.' },
    { who: 'RUIZ', text: 'Pero el comisario quiere su opinión antes de cerrarlo. Todo suyo.' },
    { who: 'DETECTIVE', text: 'Algo no me cuadra. Veamos qué nos cuenta esta habitación.' },
    { who: '', text: 'Muévete con WASD / flechas o haciendo clic. Examina con E o clic sobre los objetos marcados. Abre el tablero con N para unir pistas con hilo. Si te atascas, pulsa H.' }
  ],

  /* ---------- Pistas, testimonios y deducciones ---------- */
  clues: {
    // Testimonios
    golpe:       { kind: 'testimonio', title: 'Golpe a las 23:05', text: 'La vecina, Carmen Ortega, oyó un golpe fuerte a las 23:05 y llamó a la policía a las 23:20.' },
    puerta:      { kind: 'testimonio', title: 'Puerta cerrada con llave', text: 'La puerta estaba cerrada con llave y la cerradura no está forzada.' },
    tormenta:    { kind: 'testimonio', title: 'La tormenta', text: 'Empezó a llover con fuerza sobre las 23:00.' },
    declaracion: { kind: 'testimonio', title: 'Declaración de Martín Salas', text: 'Martín Salas, ex socio de Daniel: «Llegué a las 21:30, hablamos cinco minutos en la puerta y me fui a las 22:00». Pagó en el bar El Faro a las 22:47.' },

    // Pistas físicas
    ventana:   { kind: 'pista', title: 'Ventana abierta', text: 'La ventana está abierta de par en par. Según Ruiz, el ladrón entró por aquí.' },
    alfeizar:  { kind: 'pista', title: 'Alféizar intacto', text: 'Polvo sin marcas en el alféizar y una telaraña entera en el marco. Nadie ha pasado por aquí.' },
    charco:    { kind: 'pista', title: 'Charco pequeño', text: 'Bajo la ventana solo hay un charco pequeño. Con este diluvio, debería estar todo empapado.' },
    reloj:     { kind: 'pista', title: 'Reloj parado a las 22:15', text: 'El reloj de pared marca las 22:15. El cristal está intacto y el hueco de la pila está vacío.' },
    pila:      { kind: 'pista', title: 'Pila en la papelera', text: 'Una pila AA tirada en la papelera, entre papeles arrugados. Todavía tiene carga.' },
    cafetera:  { kind: 'pista', title: 'Cafetera: 22:58', text: 'La pantalla de la cafetera dice: «ÚLTIMO CAFÉ 22:58».' },
    tazas:     { kind: 'pista', title: 'Dos tazas', text: 'Dos tazas de café usadas en la mesa del salón, una frente a la otra. Daniel vivía solo.' },
    colgador:  { kind: 'pista', title: 'Falta la copia', text: 'Colgador de llaves con dos ganchos: «CASA» y «COPIA». El de la copia está vacío.' },
    periodico: { kind: 'pista', title: 'Periódico marcado', text: '«Quince años sin Elena Llobet». Daniel subrayó en rojo: «¿Quién firmó los pagos?» y escribió al margen: «M.S.»' },
    herida:    { kind: 'pista', title: 'Golpe en la nuca', text: 'Un único golpe en la nuca. Le atacaron por la espalda: le dio la espalda a alguien en quien confiaba.' },
    arma:      { kind: 'pista', title: 'El trofeo', text: 'Premio Pluma de Oro 2009, con sangre en la base. Grabado: «A Daniel Varela y Martín Salas, por la serie sobre el caso Llobet».' },
    nota:      { kind: 'pista', title: 'La nota oculta', text: '«M. ha estado aquí. Dice que volverá esta noche. Si me pasa algo, todo queda grabado. La llave, donde siempre: entre la verdad y la mentira.»' },
    carpeta:   { kind: 'pista', title: 'Carpeta «Llobet»', text: 'Copias de transferencias de 2009 a una sociedad fantasma. Todas firmadas por Martín Salas. Elena Llobet era la contable que las descubrió.' },
    grabacion: { kind: 'pista', title: 'La grabación', text: 'Martín volvió pasadas las 22:58 y entró con la copia de la llave. Daniel iba a publicar lo de Llobet. Golpe. Martín: «...el reloj... la ventana...».' },

    // Deducciones
    d_montaje:  { kind: 'deduccion', title: 'Robo fingido', text: 'Nadie entró por la ventana: alguien la abrió desde dentro para simular un robo.' },
    d_reloj:    { kind: 'deduccion', title: 'La hora es falsa', text: 'El reloj no se paró en una pelea: alguien le quitó la pila y lo dejó en las 22:15 a propósito.' },
    d_mentira:  { kind: 'deduccion', title: 'Martín mintió', text: 'No hablaron cinco minutos en la puerta: Martín estuvo dentro, tomando café con Daniel.' },
    d_hora:     { kind: 'deduccion', title: 'Hora real: 23:05', text: 'Daniel seguía vivo a las 22:58, preparándose un café. Murió hacia las 23:05, cuando la vecina oyó el golpe.' },
    d_llave:    { kind: 'deduccion', title: 'Salió por la puerta', text: 'El asesino salió por la puerta y la cerró con la copia del colgador: alguien con acceso a la casa.' },
    d_coartada: { kind: 'deduccion', title: 'Sin coartada', text: 'La coartada de Martín solo cubre hasta las 22:47. A las 23:05 nadie sabe dónde estaba.' },
    d_tarde:    { kind: 'deduccion', title: 'Ventana abierta tarde', text: 'Si apenas entró agua, la ventana se abrió después de las 23:00, ya con la tormenta: después de la muerte.' },
    d_motivo:   { kind: 'deduccion', title: 'El móvil', text: 'Daniel iba a publicar que Martín firmó los pagos del caso Llobet. Martín lo perdía todo.' }
  },

  /* Conectar dos pistas en el expediente. Cualquier elemento de "a" con cualquiera de "b". */
  recipes: [
    { a: ['ventana'], b: ['alfeizar'], result: 'd_montaje' },
    { a: ['reloj'], b: ['pila'], result: 'd_reloj' },
    { a: ['tazas'], b: ['declaracion'], result: 'd_mentira' },
    { a: ['cafetera'], b: ['golpe'], result: 'd_hora' },
    { a: ['colgador'], b: ['puerta'], result: 'd_llave' },
    { a: ['d_hora'], b: ['declaracion'], result: 'd_coartada' },
    { a: ['charco', 'd_montaje'], b: ['tormenta'], result: 'd_tarde' },
    { a: ['periodico', 'arma'], b: ['carpeta'], result: 'd_motivo' }
  ],

  /* ---------- Objetos de inventario ---------- */
  items: {
    lapiz:     { name: 'Lápiz', desc: 'Un lápiz de carpintero, de mina gruesa.' },
    pila:      { name: 'Pila AA', desc: 'Una pila AA con carga. ¿Por qué tirarla a la papelera?' },
    llave:     { name: 'Llave pequeña', desc: 'Una llave pequeña de latón. Parece de un cajón.' },
    grabadora: { name: 'Grabadora', desc: 'Micrograbadora con una cinta dentro. No enciende: le falta la pila.' },
    carpeta:   { name: 'Carpeta «Llobet»', desc: 'Una carpeta gruesa con documentos del caso Llobet.' }
  },

  /* ---------- La cinta ---------- */
  recording: [
    'CINTA|[Clic. Lluvia contra el cristal. Una cafetera termina de pitar.]',
    'DANIEL|...¿Martín? ¿Cómo has entrado?',
    'MARTÍN|Con la copia del colgador. Siempre la dejabas a la vista.',
    'DANIEL|Son casi las once. Te dije que no volvieras.',
    'MARTÍN|Daniel, no publiques lo de Elena Llobet. Han pasado quince años. Ya no le importa a nadie.',
    'DANIEL|A su familia sí. Tú firmaste esos pagos, Martín. Sale mañana.',
    'MARTÍN|Si sale, estamos acabados. Los dos.',
    'DANIEL|Tú. Yo solo tardé demasiado en contarlo... Vete de mi casa.',
    'CINTA|[Pasos. Un golpe seco. Algo pesado cae al suelo.]',
    'CINTA|[Silencio. Una respiración agitada.]',
    'MARTÍN|(lejos) ...el reloj... la ventana... tranquilo, Martín. Tranquilo...',
    'CINTA|[La grabación se corta. Ahí se agotó la pila original.]',
    'DETECTIVE|Martín Salas volvió. Ahora Ruiz tendrá que escucharme.'
  ],

  /* ---------- Resolución: preguntas finales ---------- */
  questions: [
    {
      q: '¿Entró alguien por la ventana?',
      options: [
        { t: 'Sí: un ladrón trepó desde la calle y entró por ella.', ok: false, r: 'El polvo del alféizar y la telaraña están intactos. Por ahí no ha entrado nadie.' },
        { t: 'Solo para huir: el asesino salió por ella después del golpe.', ok: false, r: 'Ni para entrar ni para salir: el alféizar no tiene una sola marca.' },
        { t: 'No. Daniel la abrió para ventilar antes de morir.', ok: false, r: 'Entonces el suelo estaría empapado: diluvia desde las 23:00 y apenas hay un charco.' },
        { t: 'No. Alguien la abrió desde dentro para fingir un robo.', ok: true, r: 'Un montaje. Y como apenas entró agua, la abrieron hace muy poco: después de la muerte.' },
        { t: 'La abrieron mis agentes al llegar.', ok: false, r: 'Mis agentes no han tocado nada, detective. La encontramos así.' }
      ]
    },
    {
      q: '¿Por qué el reloj marca las 22:15?',
      options: [
        { t: 'Se cayó durante la pelea y se paró.', ok: false, r: 'Ni una grieta en el cristal. Ese reloj no se ha caído.' },
        { t: 'Se le acabó la pila por casualidad.', ok: false, r: '¿Y la pila acaba en la papelera, todavía con carga? Alguien la quitó.' },
        { t: 'Daniel lo paró a propósito para dejarnos una pista.', ok: false, r: 'Daniel dejó sus pistas en el bloc y en la cinta. Esto es obra de otro.' },
        { t: 'Alguien le quitó la pila y lo dejó en una hora falsa.', ok: true, r: 'Las 22:15: justo cuando Martín estaba en el bar. Muy conveniente.' },
        { t: 'Porque es la hora real de la muerte.', ok: false, r: 'La cafetera se usó a las 22:58. A las 22:15 Daniel estaba vivo.' }
      ]
    },
    {
      q: '¿A qué hora murió realmente Daniel?',
      options: [
        { t: 'A las 22:00, justo cuando Martín dice que se fue.', ok: false, r: 'A las 22:58 alguien se preparó un café. Daniel seguía vivo.' },
        { t: 'A las 22:15, cuando se paró el reloj.', ok: false, r: 'Al reloj le quitaron la pila. Esa hora es un decorado.' },
        { t: 'Hacia las 22:47, mientras Martín pagaba en el bar.', ok: false, r: 'A las 22:47 Martín pagaba en El Faro, sí... pero Daniel aún se hizo un café a las 22:58.' },
        { t: 'Hacia las 23:05, cuando la vecina oyó el golpe.', ok: true, r: 'Café a las 22:58, golpe a las 23:05. Encaja.' },
        { t: 'Pasadas las 23:30, justo antes de llegar la policía.', ok: false, r: 'La vecina oyó el golpe a las 23:05 y a las 23:20 ya nos estaba llamando.' }
      ]
    },
    {
      q: '¿Cómo salió el asesino del piso?',
      options: [
        { t: 'Por la ventana, descolgándose hasta el piso de abajo.', ok: false, r: 'Ya hemos visto que por la ventana no ha pasado nadie.' },
        { t: 'Por la puerta, con las llaves de Daniel, y luego las colgó.', ok: false, r: 'Las llaves de Daniel siguen en el gancho de «CASA». Lo que falta es la copia.' },
        { t: 'Por la puerta: Daniel no había echado la llave.', ok: false, r: 'La encontramos cerrada con llave. Alguien la cerró al salir.' },
        { t: 'Por la puerta, cerrando con la copia de la llave.', ok: true, r: 'Por eso la cerradura está intacta y falta la copia.' },
        { t: 'No salió: seguía escondido en el piso.', ok: false, r: 'Registramos el piso entero al llegar. Aquí no había nadie más.' }
      ]
    },
    {
      q: '¿Quién mató a Daniel Varela?',
      options: [
        { t: 'Un ladrón desconocido.', ok: false, r: '¿Un ladrón que no entra por la ventana, tiene llave, no se lleva nada y amaña el reloj? No.' },
        { t: 'La vecina, Carmen Ortega.', ok: false, r: 'Fue ella quien nos llamó. No tiene llave ni ningún motivo.' },
        { t: 'El portero del edificio.', ok: false, r: 'Nos abrió con su llave maestra, sí. Pero la que falta es la copia del colgador, y él no tenía nada contra Daniel.' },
        { t: 'Martín Salas.', ok: true, r: 'Mintió sobre la visita, su coartada acaba a las 22:47 y su voz está en la cinta.' },
        { t: 'Nadie: fue un accidente.', ok: false, r: '¿Un accidente con un trofeo ensangrentado y un golpe en la nuca? No.' }
      ]
    },
    {
      q: '¿Por qué lo hizo?',
      options: [
        { t: 'Por dinero: quería llevarse algo de valor del piso.', ok: false, r: 'No falta nada de valor. Ni siquiera la cartera.' },
        { t: 'Celos: nunca le perdonó que el premio fuera de los dos.', ok: false, r: 'Ese premio lo compartían. Tiene que ser algo más grave.' },
        { t: 'Una discusión que se le fue de las manos.', ok: false, r: 'Volvió de noche, con la copia de la llave y una coartada preparada. Eso no es un arrebato.' },
        { t: 'Daniel le debía dinero de los años de la editorial.', ok: false, r: 'No hay nada de eso en sus papeles. Lo que había en el cajón era la carpeta Llobet.' },
        { t: 'Daniel iba a destapar su papel en el caso Llobet.', ok: true, r: 'Quince años escondiendo lo de Elena Llobet. Daniel iba a destaparlo.' }
      ]
    }
  ],

  /* ---------- Reconstrucción final ---------- */
  ending: [
    'A las 21:30 Martín Salas visitó a Daniel. No hablaron en la puerta: tomaron café y Daniel le contó que iba a publicar la verdad sobre el caso Llobet.',
    'Al irse a las 22:00, Martín se llevó la copia de la llave del colgador y se fabricó una coartada en el bar El Faro.',
    'Daniel lo temía. Escribió una nota, escondió la llave del cajón en un libro hueco y dejó la grabadora en marcha.',
    'A las 22:58 Daniel se preparó un café. Martín volvió, entró con la copia y, cuando Daniel le dio la espalda, le golpeó con el trofeo que compartían. Eran las 23:05.',
    'Luego arrancó la nota del bloc, quitó la pila del reloj, lo dejó en las 22:15 —cuando él estaba en el bar— y abrió la ventana para fingir un robo. Ya diluviaba: por eso apenas entró agua.',
    'Salió por la puerta y cerró con la copia. Pero tiró la pila a la papelera... y no sabía que Daniel lo estaba grabando todo.'
  ]
};
