# Casino Imperial

Casino 3D para navegador en ordenador y móvil. Cada sala tiene un código, un administrador, su propio chat, mesas, saldos e historial. Los jugadores entran con un apodo. Todo se juega con **fichas virtuales sin valor monetario**. El proyecto carece de depósitos, compras, pagos y retiros.

## 1. Subir a GitHub y publicar en Render

El ZIP contiene directamente la raíz del proyecto. **Descomprímelo antes de subirlo.** No hace falta ejecutar nada en tu ordenador para publicarlo.

1. En [GitHub](https://github.com/new) crea un repositorio vacío, por ejemplo `casino-imperial`. Puede ser privado. Si lo haces público, también publicas el código y los audios.
2. Pulsa **Add file → Upload files** o el enlace para subir archivos en el repositorio vacío. Arrastra el contenido descomprimido y confirma con **Commit changes**. En la raíz deben verse `render.yaml`, `package.json`, `package-lock.json`, `config.json`, `server.js`, `public/`, `server/` y `test/`. Comprueba que `public/audio/` contiene los cuatro MP3. Conserva también `.node-version` y `.gitignore` si usas Git.
3. En [Render](https://dashboard.render.com/) elige **New → Blueprint**, conecta GitHub y selecciona el repositorio y la rama. Usa el archivo `render.yaml` de la raíz. Revisa la configuración y confirma el despliegue. Si el nombre del servicio ya está en uso, cambia `name` en el archivo por otro disponible.
4. Abre la dirección HTTPS que muestre Render. Para probarla, añade `/healthz` al final. Debe devolver `Casino Imperial OK`.
5. Crea una sala privada. Pulsa su código, copia el enlace y ábrelo en el móvil o en una ventana privada con otro apodo. Deben aparecer dos jugadores conectados. Prueba después una sala pública desde otra ventana.

El juego requiere un servidor Node.js en marcha para las partidas y los WebSockets. GitHub almacena el proyecto. Elige un **Web Service** si prefieres crear el servicio manualmente en Render. GitHub Pages y los sitios estáticos no ejecutan el servidor.

| Campo en Render | Valor |
| --- | --- |
| Runtime | Node |
| Root Directory | Vacío si subiste el contenido en la raíz |
| Build Command | `npm ci --omit=dev --ignore-scripts --no-fund --no-audit` |
| Start Command | `npm start` |
| Health Check Path | `/healthz` |
| NODE_VERSION | `24.24.0` |
| NODE_ENV | `production` |
| Instancias | 1 |

El servidor usa `0.0.0.0` y lee `PORT` automáticamente. Render termina HTTPS y el navegador abre `wss://` en el mismo dominio, ruta `/play`. Deja que Render asigne el puerto. No hay que instalar certificados ni abrir puertos en el router de casa al jugar en la web alojada.

### Duración de las salas y conservación de datos

El Blueprint elige **plan gratuito**. El almacenamiento local de ese plan es temporal. Cuando Render suspende el proceso, reinicia la instancia o publica una nueva versión, se pueden perder las salas, los saldos y el historial. El primer acceso tras una suspensión puede tardar. Para jugar una sesión con amigos puedes crear otra sala al volver.

Si quieres conservar los datos entre reinicios, utiliza un servicio compatible con [disco persistente](https://render.com/docs/disks), monta el disco en `/var/data` y define `CASINO_DATA=/var/data` en Render. El servicio y el disco pueden generar costes. Revisa el plan en la configuración del Blueprint antes de sincronizar cambios. Mantén una única instancia porque el estado en vivo y los WebSockets se coordinan en memoria.

Con disco, el servidor conserva los perfiles de sala, los saldos, los ajustes y los movimientos. Al arrancar devuelve las reservas de rondas interrumpidas una sola vez. Las manos en curso, las posiciones, la pausa de una mesa y el chat quedan en memoria.

Independientemente del disco, **las salas vacías caducan tras 120 minutos por defecto**. Al caducar o al elegir «Cerrar sala para todos» se elimina su base de datos. Para cambiar el plazo, modifica `emptyMinutes` en `config.json` y vuelve a desplegar.

Más información en las guías de Render sobre [servicios web](https://render.com/docs/web-services), [WebSockets](https://render.com/docs/websocket), [Blueprints](https://render.com/docs/blueprint-spec), [versiones de Node](https://render.com/docs/node-version) y [límites del plan gratuito](https://render.com/docs/free).

### Alternativa con Git desde la terminal

Desde el directorio descomprimido, sustituye `TU_USUARIO` y el nombre del repositorio por los tuyos. Utiliza un repositorio vacío.

```bash
git init -b main
git add .
git status --short
git commit -m "Casino Imperial con salas y voces"
git remote add origin https://github.com/TU_USUARIO/casino-imperial.git
git push -u origin main
```

El archivo `.gitignore` excluye las bases de datos, las dependencias instaladas y los archivos de entorno. Si subes archivos manualmente después de probarlo en local, excluye también `data/`, `node_modules/` y cualquier archivo privado.

## 2. Crear, compartir y administrar salas

- Pulsa **Crear sala**, escribe un apodo de 3 a 18 caracteres y elige nombre y visibilidad. El servidor asigna el rol de administrador al creador de esa sala. No existe un administrador global.
- Las salas **privadas** solo se descubren por código de ocho caracteres o enlace. Cualquier persona que reciba ese enlace puede entrar, así que compártelo solo con tus invitados.
- Las salas **públicas** aparecen en la portada con título y ocupación. Escribe tu apodo y toca **Entrar** junto al nombre de la sala. También puedes usar su código.
- Para invitar, toca el código de la barra superior o abre **Menú → Invitar a la sala**. El enlace contiene únicamente la dirección y el código. Los permisos del creador se conservan aparte.
- El navegador guarda una clave aleatoria de regreso por sala. La base guarda su huella SHA-256. Al volver con el mismo navegador y dominio, el juego recupera tu perfil. **Salir de la sala** conserva esa clave. Para volver a una sala anterior introduce su código en ese mismo navegador. El nombre por sí solo no da acceso a un perfil reservado. Borrar los datos del navegador, cambiar de dispositivo o cerrar la navegación privada puede hacerte perder el acceso de administrador. Evita crear salas desde dispositivos compartidos.
- Si se corta la conexión, el cliente intenta volver a entrar. Se reserva el asiento durante 45 segundos y se conserva la participación en manos pendientes hasta que se resuelvan. Los relojes siguen corriendo. Abrir la misma identidad en otra pestaña cierra la conexión anterior.
- En **Menú → Administrar**, el creador puede gestionar los perfiles de esa sala, ajustar fichas propias o ajenas, renombrar, bloquear, desbloquear y eliminar perfiles. El bloqueo afecta al perfil de invitado. Una persona podría usar otro navegador y un apodo diferente. En una sala privada protege el enlace de entrada.
- Para añadir 500 fichas introduce `500` en **Gestionar → Ajuste**. Para retirarlas escribe `-500`. Incluye el motivo. Se rechazan ajustes sobre apuestas en curso o que dejen un saldo negativo. **Auditoría** muestra autor, jugador, fecha, importe, saldo y motivo.
- En **Límites y saldo inicial** se ajustan el mínimo, máximo, fichas de nuevos invitados y jackpot. Cada mesa se puede pausar, reanudar, reiniciar, cerrar o abrir. Cerrar o reiniciar una mesa devuelve las reservas pendientes. Cerrar la sala completa es definitivo.
- Para ver tu inventario, historial o movimientos desde el móvil abre **☰ → Perfil e inventario**. Para el chat pulsa **Chat**.

## 3. Móvil y ordenador

Usa un navegador actualizado con WebGL 2 y sonido multimedia. La primera pulsación habilita el audio. En el engranaje se pueden cambiar los volúmenes de los crupieres, la música y los efectos por separado. La calidad **Rendimiento** se selecciona inicialmente en dispositivos táctiles.

| Acción | Móvil | Ordenador |
| --- | --- | --- |
| Moverse y orientarse | Joystick a la izquierda y arrastre sobre el escenario | WASD, ZQSD o flechas. Pulsa **F** o **Mirar** para girar sin mantener el clic. **Esc** o **F** libera el puntero |
| Pantalla completa | ⛶ si el navegador lo permite | ⛶ en la barra de cámara |
| Bailar en el salón | Bailes | B o Bailes |
| Acercarse a una mesa | Tocar el destino o la barra inferior | Clic en el destino o E al acercarse |
| Observar | Observar y elegir una zona | V al acercarse o clic derecho en el salón |
| Cambiar cámara | Selector de arriba a la derecha | Selector o C |
| Zoom | Separar o juntar dos dedos | Rueda del ratón |
| Altura en vista libre | Flechas verticales | Espacio y Mayús izquierda |
| Quitar ficha de ruleta | Mantener pulsado más de 450 ms y soltar | Clic derecho sobre la ficha |
| Abrir menú | ☰ | Esc |

Los botones se adaptan al formato vertical u horizontal. Si una barra ocupa más espacio que la pantalla, desliza el dedo dentro de ella. La cámara libre permite mirar sin desplazar el avatar.

En el salón, **Bailes** permite elegir Disco, Shuffle, Robot u Ola. Se activa la tercera persona para que puedas verte. Los demás jugadores ven el mismo baile. Dura diez segundos y puedes detenerlo caminando, sentándote o eligiendo **Parar**.

## 4. Juegos y diálogos

### Arcade

Abre **Arcade** en la barra inferior o en el menú del salón. Si estás en una mesa, sal de ella primero. Todos los juegos usan las mismas fichas virtuales, límites e historial de la sala. El cobro mostrado incluye la apuesta y se redondea hacia abajo a fichas enteras. El neto indica cuánto ha cambiado el saldo.

- **Plinko.** Elige entre 8 y 16 filas, riesgo bajo, medio o alto y tandas de 1, 5 o 10 bolas. La apuesta es por bola y el máximo se aplica a la tanda. Los multiplicadores aparecen debajo de las clavijas. El servidor sortea la dirección en cada impacto y el navegador anima cada tramo con gravedad y rebote. Se liquida cada bola por separado.
- **Minas.** Escoge de 1 a 24 minas y pulsa **Iniciar partida**. Toca una casilla para descubrirla. Cada gema aumenta el multiplicador y habilita **Retirar**. Al encontrar la última gema cobras automáticamente. Una mina pierde la apuesta. Si te desconectas, tienes 45 segundos para volver. Después se cobra lo descubierto o se devuelve la apuesta si no llegaste a abrir ninguna casilla.
- **Crash.** Quienes abren esta pestaña en la misma sala comparten vuelo. Apuesta en la cuenta atrás de ocho segundos. Desde el despegue, pulsa **Retirar** antes del impacto. Importa el momento en que el servidor recibe la petición. El multiplicador puede detenerse desde 1,00× y llega como máximo a 100×. El vuelo sigue si pierdes conexión.
- **Dados.** Selecciona la dirección y una probabilidad del 2 % al 95 %. El servidor sortea un valor entre 0,00 y 99,99. Con el 40 % ganas por debajo de 40 o desde 60 inclusive, según la dirección. El indicador verde señala la zona ganadora.

El creador puede reiniciar, abrir o cerrar cada juego en **Administrar → Arcade**. Escribe el motivo en el campo de operaciones de mesa. Cerrar o reiniciar devuelve las apuestas aún pendientes. Las tiradas de Dados y Plinko se liquidan al lanzarlas. Los resultados se muestran al terminar la animación.

### Mesas y máquinas

**Ruleta europea.** Elige ficha y pulsa un número, línea o cruce. Un caballo entre dos números paga 17 a 1 y un cuadro entre cuatro, 8 a 1. El pleno paga 35 a 1. También hay calles, seisenas, docenas, columnas, colores, paridad y mitades. El cero solo paga las jugadas que lo incluyan. En **Tapete +** puedes elegir el tipo de jugada y tocar directamente una combinación. **Quitar ficha** activa el modo de retirada dentro del panel. Deshacer, rehacer, limpiar y repetir la ronda previa están disponibles mientras se aceptan apuestas. La bola sigue una simulación física simplificada que el servidor resuelve y el cliente reproduce.

**Blackjack.** Pulsa las fichas antes de que termine el contador. Puedes pedir, plantarte, doblar y dividir una pareja del mismo rango una vez. Los ases divididos reciben una carta. El blackjack natural paga 3 a 2 con redondeo hacia abajo a fichas enteras. Al agotarse el tiempo el jugador se planta.

**Texas Hold’em.** Dos a seis jugadores. Pulsa **Estoy listo** para entrar en la siguiente mano y **Dejar de jugar** cuando quieras dejar de participar. Las subidas indican el total de la calle. Sin respuesta pasas si puedes o te retiras. El servidor calcula las mejores manos y los botes secundarios. Las manos retiradas permanecen ocultas.

**Aurora y Regalia.** Un jugador por máquina. Selecciona de una a cinco líneas entre las opciones 1, 3 y 5. El coste total es el valor de la ficha multiplicado por el número de líneas. Pulsa el botón rojo o **Girar**. Tres sietes en la línea central conceden el jackpot. Los premios se consultan en **Reglas**.

### Voces de los crupieres

Las cuatro pistas originales se sirven desde `public/audio/`. El navegador decodifica los MP3 y selecciona fragmentos según el evento de la mesa donde estás sentado. El sonido se detiene al salir, pausar o pasar a otra zona. Los espectadores y las máquinas no activan voces de crupier. Para silenciar solo las voces baja **Voz de los crupieres** a cero en Ajustes.

| Pista | Uso |
| --- | --- |
| `Ruleta.mp3` | Apertura, diez segundos restantes, cierre, giro y consejos. Los anuncios del cero y el once se reservan para esos resultados. |
| `Blackjack.mp3` | Apuestas, reparto, opciones válidas, pareja, dieciséis, reloj, plantarse en 17, empate, exceso de 21 y blackjack natural. |
| `Poker.mp3` | Bienvenida, ciegas 10/20 cuando corresponden, reparto, calles, retiradas, all-in y resolución. |
| `Reacciones.mp3` | Reacciones compartidas entre los tres crupieres según el resultado y la participación. |

Los 45 intervalos de audio, incluidos cortes cortos y largos de algunas frases, están en `public/js/dialogue.js`. El reproductor en `public/js/voice.js` evita superponer frases. Si cambias una grabación, ajusta también sus marcas de tiempo. Los archivos servidos al navegador, incluidos los MP3, son accesibles desde la web publicada.

## 5. Ejecución local y desarrollo

Necesitas Node.js 24 con npm. El ZIP está preparado para instalar dependencias reproducibles en Render o en tu máquina. La primera instalación necesita acceso a npm. Desde la carpeta del proyecto en Linux puedes usar lo siguiente sin permisos de administrador.

```bash
bash start-server.sh
```

También puedes ejecutar los comandos directamente en Linux o Windows.

```bash
npm ci --omit=dev --ignore-scripts --no-fund --no-audit
npm test
npm start
```

Abre [http://localhost:3000](http://localhost:3000) o ejecuta `bash start-client.sh`. Para pruebas desde otro dispositivo en una red local de confianza usa la IP del servidor, por ejemplo `http://192.168.1.34:3000`. El arranque local usa HTTP. En internet comparte la URL HTTPS de Render. Para detener el proceso pulsa Ctrl+C.

### Configuración

- `config.json` establece host, puerto, capacidad, tiempos y valores iniciales. `HOST_IP` y `PORT` prevalecen para la escucha. En Render conserva `0.0.0.0`.
- `capacity` limita los participantes simultáneos de cada sala, inicialmente 24. Se reserva sitio para el creador. `maxRooms` limita las salas concurrentes a 48 por defecto. Son topes configurables, no estimaciones de rendimiento del alojamiento. Cada sala admite hasta 500 perfiles de invitado acumulados, incluido su creador.
- `starting`, `min`, `max` y `jackpot` empiezan en 10.000, 1, 5.000 y 25.000 fichas. El mínimo se aplica a cada ficha de ruleta y blackjack y al coste del giro en máquinas. El máximo limita la reserva por jugador y ronda. En póker la ciega pequeña es el mayor entre 10 y el mínimo.
- `blackjackSeats` permite de 1 a 5 plazas. `decks` admite de 2 a 8 barajas. `hitSoft17` controla el 17 suave y `turnSeconds` establece el tiempo de acción. Los ajustes de juego guardados desde una sala prevalecen para esa sala.
- `CASINO_DATA` indica el directorio privado que contendrá `rooms/`. Por defecto es `data/`. Para copias de seguridad detén la instancia y copia ese directorio completo a un lugar privado. No incluyas bases de datos en Git.

### Módulos y pruebas

`server.js` sirve la web y el canal de partidas. `server/rooms.js` asigna salas y permisos. `server/hall.js` aplica movimientos, turnos y asientos. `server/store.js` y `server/admin.js` gestionan SQLite y ajustes. `server/arcade.js` usa el generador aleatorio de Node y conserva en el servidor las minas ocultas y el punto de impacto. `public/js/odds.js` contiene las fórmulas compartidas. Cada motor usa las funciones comunes de `server/economy.js`. El navegador recibe las cartas que le corresponden. El código 3D está en `public/js/`, con controles táctiles en `touch.js`.

`npm test` comprueba juegos, tipos de apuesta, reservas, temporizadores, audio, aislamiento de salas, perfiles, reconexión y recuperación de datos. Los ensayos crean bases temporales. Ejecútalos con los valores de fábrica de `config.json`.
