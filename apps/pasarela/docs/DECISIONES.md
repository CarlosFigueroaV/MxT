# Decisiones de producto de la pasarela

Este documento cubre las tareas T42, T43 y T44 del tablero (`TAREAS.md`). La T42 ya quedó
decidida y hecha. La T43 está hecha en la demostración, pero llevarla a producción necesita que
Truway decida. La T44 es una propuesta que también espera esa decisión.

## T42. Historial del panel: decidido y hecho

**Qué pasaba.** El panel muestra dos cosas que vienen de lugares distintos:

| Lo que se ve | De dónde sale | ¿Se pierde con el tiempo? |
|---|---|---|
| Total donado y barra de la meta | `funds(project, source)`, el estado del contrato | No. El contrato lo guarda y renueva su TTL en cada `fund()` |
| Lista, número de donaciones y gráficas | Eventos `project_funded` del RPC | Sí. El RPC de testnet guarda unos 7 días de eventos |

Por eso la barra de la meta **no baja**. Lo que se pierde en una campaña vieja son los renglones
de la lista y lo que muestran las gráficas.

**Opciones que se miraron**

- **Guardar el ledger inicial en el enlace: no sirve.** El límite es del RPC, que borra los
  eventos viejos. Aunque se sepa desde qué ledger buscar, ya no están.
- **Leer las transacciones desde Horizon: no sirve.** Horizon lista operaciones por cuenta, no por
  contrato, así que no hay forma directa de pedirle "todas las llamadas a `fund()` de esta
  tesorería".
- **Un indexador** (Mercury, SubQuery o el dataset Hubble de Stellar) o el backend de Truway
  guardando los eventos: es lo correcto para producción. Exige un servicio, y la pasarela hoy no
  tiene servidor.

**Decisión.** Para la demo, documentar el límite y no esconderlo:

- El total y la meta siguen saliendo del contrato.
- Si el contrato tiene más de lo que suma la lista, el panel dice "Además, $X en donaciones de
  hace más de 7 días. El total de arriba las incluye" y el conteo pasa a "N donaciones en los
  últimos 7 días". Está en `lib/history.ts` y `ui/campaign-live.ts`, con pruebas.
- Para producción, los eventos se leen de un indexador o del backend de Truway.

## T43. Una tesorería por fundación: propuesta, falta que Truway decida

**Situación.** Todas las campañas usan la tesorería de demostración
(`CCDKD5G2…C3QWWZN`), así que las donaciones de fundaciones distintas quedan en el mismo
contrato, separadas solo por campaña. El diseño de Truway es otro: `budget-treasury` es **una
instancia por organización** (`docs/architecture.md`). Su constructor exige al menos **dos
administradores de la propia organización**, y Truway nunca es miembro (ADR 0003).

**Prueba de factibilidad hecha en testnet:**

- Una cuenta de prueba desplegó su propia tesorería con el **WASM oficial ya subido** (hash
  `183dd156…62ca`), sin subir código. Usó `Operation.createCustomContract` con dos
  administradores y el USDC de testnet como token.
- Tardó **2,4 s** y costó **0,17 XLM** de comisión.
- El contrato nuevo pasa la verificación de T40 ("solo se dona a tesorerías con el código
  oficial"), así que la pasarela lo acepta sin más cambios.
- Transacción: `596dba66e44b927801fbb8ce0cbe6ec006a53e333bd23934a696c0fce850ab52`.
- Contrato: `CC3A2S5XFMFEOSG7R6UM5FPMKUOVV4SOWPIKDML6QW7R7MCQQD2F3YU6`.

**Propuesta.** En "Recibir donaciones", la fundación despliega su tesorería al crear su primera
campaña. El enlace lleva esa tesorería en vez de la de demostración.

**Lo que Truway tiene que decidir:**

1. **Quiénes son los dos administradores.** El contrato pide dos personas distintas de la
   fundación, para que nadie apruebe solo sus propios gastos. En la demo podrían ser dos cuentas
   de prueba ("Directora" y "Tesorero"). En producción cada una firma con su propia billetera.
2. **Si Truway lleva un registro de fundaciones verificadas.** Hoy cualquiera puede desplegar una
   tesorería oficial con cualquier nombre en el enlace. Un registro (que tesorería X pertenece a
   la fundación Y, verificada) permitiría mostrar "Fundación verificada por Truway" en Donar.
3. **El camino a mainnet.** Nunca con llaves en el navegador: los administradores firman con
   Freighter o con llaves de acceso (passkeys), y la comisión del despliegue la paga la fundación
   o un patrocinio de Truway.

**Hecho en la demostración (Santiago).** Al crear su primera campaña, la fundación despliega su
tesorería (`lib/treasury.ts`) y se guarda en su cuenta de la red (`mxt:treasury`, `mxt:tre-at`).
Las campañas anteriores siguen leyéndose de la tesorería de demostración. El segundo
administrador **no es una persona**: se deriva de la llave de la fundación y es solo para probar
el recorrido; no sirve para producción, porque quien tenga la llave de la fundación controla
ambas firmas. Desde "Mi fundación" se puede **retirar** lo recaudado a la cuenta de la fundación
(`lib/withdraw.ts`: presupuesto y pago, cada uno propuesto y aprobado, 4 transacciones). Lo
recaudado que se muestra suma lo retirado, así la meta no baja. Lo que sigue **sin hacerse** es
pasar esos dólares digitales a pesos (T44).

## T44. Pago en pesos con Abroad Finance: propuesta, falta que Truway decida

**Situación.** La entrada en pesos ya existe: quien dona paga en pesos en el sandbox de Pollar, que
le entrega pesos digitales (COP), y la red de Stellar los cambia a USDC antes de registrar la
donación (T54). Lo que falta es la salida: no hay retiro a una cuenta en pesos. La API de Abroad
Finance es solo de producción y no tiene sandbox.

**Propuesta: el retiro a pesos es un gasto de la tesorería.** No hace falta que la pasarela tenga
credenciales de Abroad:

- Abroad entrega, para cada retiro, una dirección Stellar de depósito y un memo.
- La fundación propone en su tesorería un pago en USDC a esa dirección. Es la acción `Pay` de
  `budget-treasury`, que debe aprobar el segundo administrador.
- Al aprobarse, Abroad recibe los USDC y consigna los pesos en la cuenta bancaria de la
  fundación. El retiro queda como un gasto con Proof of Spend, igual que cualquier otro.

**Por qué.**

- Ninguna llave ni credencial de Abroad toca el navegador ni el repositorio.
- Retirar a pesos exige las mismas dos firmas que cualquier gasto.
- La trazabilidad que promete Truway se mantiene de punta a punta: de la donación al banco.

**Lo que Truway tiene que decidir:**

1. **Si la integración con Abroad va en el backend de Truway**, que guarda la API key como
   secreto del servidor y pide la dirección de depósito, **o si la fundación usa la app de
   Abroad** y solo pega la dirección y el memo.
2. **Cómo se prueba sin sandbox.** Por ejemplo, un retiro real de pocos dólares en mainnet,
   hecho por Truway con su propia cuenta y con un tope. Nunca con fondos de donantes.
3. **Quién es el cliente de Abroad** (KYC): cada fundación o Truway como intermediario.

## T49. Login de la fundación: decidido y hecho (correo y contraseña, sin servidor)

**Decisión.** La fundación entra con correo y contraseña. Como no hay backend, la llave de su cuenta de la
red de pruebas se *deriva* de esos datos (PBKDF2): el mismo correo y contraseña dan la misma cuenta en
cualquier equipo, y la contraseña nunca sale del navegador. Un código de acceso (la llave) queda como
segunda vía para cuentas creadas sin login.

**Cómo funciona.**

- "Recibir donaciones" lleva primero a crear la fundación o iniciar sesión (`#/ingresar/cobrar`). Al crear
  la cuenta sigue "Ya casi está" (nombre de la organización y país, que se pueden dejar para más tarde) y
  entra al panel; el país también se guarda como dato de la cuenta (`mxt:country`).
- Crear: se deriva la llave, se comprueba que no exista, se fondea con Friendbot y se activa USDC (~13 s).
  Iniciar sesión: se deriva la llave y se comprueba que exista; si no, "correo o contraseña incorrectos".
- Las campañas se guardan por fundación en el navegador y en la propia cuenta como datos
  (`mxt:name` y `c:<código>`, 64 bytes por dato, hasta 30 campañas), así reaparecen en otro equipo.
- Lo recaudado no se guarda: se lee siempre de la tesorería Truway.

**Límites.** No se puede recuperar la contraseña. No se verifica el correo. Una contraseña débil se puede
adivinar (ver `docs/SEGURIDAD.md`). Hoy todas las campañas comparten una tesorería (T43). Mis donaciones (de
quien dona) sigue siendo local al navegador.

**Lo que Truway tiene que decidir** para llevarlo a producción: un backend con verificación de correo,
recuperación de contraseña y límite de intentos, y quién custodia las llaves (la fundación, Truway o una
billetera con llaves de acceso).
