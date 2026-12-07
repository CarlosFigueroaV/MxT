# Guion de demo: minuto y medio

**Mensaje central:** alguien que nunca ha usado una billetera dona en segundos, la fundación recibe
en su propia cuenta y cualquiera puede verificar que la donación quedó registrada en Truway.

Demo en vivo: https://carlosfigueroav.github.io/MxT/ (red de pruebas: el dinero no vale nada).

## Antes de presentar (5 minutos antes)

- [ ] Abre la demo en el computador y ten **otra pestaña** lista para hacer de "persona que dona".
- [ ] El QR abre en cualquier celular, con datos o en otro Wi-Fi: siempre apunta a la demo publicada.
- [ ] Haz una donación de prueba completa **una vez**, pagando en Pollar, para confirmar que Pollar
      y la red de pruebas responden (tarda unos 30 segundos). Deja abierto su comprobante por si
      algo falla en vivo.
- [ ] Pollar se abre en una pestaña o ventana nueva: si el navegador la bloquea, permite las
      ventanas emergentes de la demo. Al terminar en Pollar, vuelve a la pestaña de la donación.
- [ ] Cada cuenta de prueba puede pagar hasta $80.000 al día en Pollar (unas 4 donaciones de
      $20.000). Si ensayas varias veces en el mismo navegador, cuando Pollar avise el tope la demo
      ofrece una cuenta de prueba nueva.
- [ ] Si algo se ve desactualizado, publica la última versión con `npm run deploy:pages`.

## Paso a paso

| Tiempo | Qué haces en pantalla | Qué dices |
|---|---|---|
| 0:00 | Portada. Señala el titular y las tres tarjetas. | "Donar hoy exige saber qué es una billetera. Aquí no: la persona dona en pesos, como siempre." |
| 0:10 | Clic en **Recibir donaciones**. Aparece el formulario de la campaña. | "Lo primero es la campaña. La cuenta de la fundación se crea sola mientras escribe, sin instalar nada." |
| 0:20 | Escribe la causa, pon una meta (por ejemplo `5000000`) y pulsa **Crear enlace de donación** cuando diga "Tu cuenta de prueba está lista". | "Pone una meta en pesos, o elige 'Sin límite'. Obtiene un enlace y un QR para compartir." |
| 0:30 | En la otra pestaña (o con el celular) abre el enlace. Escribe **20000** (se ve como $20.000; es lo máximo por pago en la pasarela de prueba) y pulsa **Donar**. | "Quien dona elige cuánto, en pesos, y ve la conversión con la TRM oficial de hoy. Su cuenta se crea sola, sin instalar nada." |
| 0:35 | Pulsa **Abrir pasarela · 20.000 COP**. En la ventana de Pollar pulsa, en orden: **Aprobar verificación**, **Transferencia Bancaria**, **Continuar**, **Confirmar** y **Simular transferencia recibida**. Cuando diga "Depósito acreditado en tu wallet", cierra esa ventana. | "Paga en pesos en Pollar, una pasarela real conectada a Stellar, como una transferencia bancaria. En la red de pruebas la transferencia se simula." |
| 0:50 | De vuelta en la pestaña de la donación aparece **¡Gracias por donar $19.400!** con la barra de la meta avanzando. | "Los pesos llegaron a su cuenta, se cambiaron a dólares digitales y la donación quedó registrada en Truway. Pollar cobra 1 % más $400: por eso llegan $19.400." |
| 1:00 | Pulsa **Ver mi comprobante**. Señala el monto, la fecha y el código. | "Este comprobante se lee directamente de la red Stellar. Nadie lo puede editar ni borrar." |
| 1:07 | Pulsa **Verificar en Stellar Expert**. | "Y cualquiera puede comprobarlo por su cuenta, sin confiar en nosotros." |
| 1:13 | Abre el panel de la campaña y señala las gráficas (recaudado en el tiempo, tamaño de las donaciones, últimos 7 días). | "Donar sin saber de cripto, y con trazabilidad total: la fundación ve su campaña crecer en vivo." |

## Si algo falla

- **La red de pruebas tarda o no responde:** di "la red de pruebas a veces se demora" y enseña el
  comprobante que dejaste abierto. Es una donación real en testnet.
- **Pollar avisa que superaste el tope:** cierra su ventana, vuelve a la pestaña de la donación y
  pulsa **Probar con una cuenta de prueba nueva**. Luego **Abrir pasarela** otra vez.
- **Pollar no abre o se queda cargando:** di "la pasarela de prueba a veces se demora", vuelve a
  pulsar **Abrir pasarela** y, si sigue igual, enseña el comprobante que dejaste abierto.
- **El QR no abre en el celular:** revisa que el celular tenga internet. Como respaldo, usa
  **Copiar enlace** y envíalo por WhatsApp.
- **No carga el panel en vivo:** los eventos de la red se leen con unos segundos de retraso; recarga
  la página una vez.

## Preguntas que pueden hacer

- **¿Es dinero real?** No. Todo corre en la red de pruebas de Stellar. Pasar a la red real es otro
  proyecto: exige auditar el contrato, revisar la parte legal y cambiar las cuentas de prueba por
  billeteras con fondos.
- **¿Qué es Pollar?** Una pasarela conectada a Stellar (un "ancla"): recibe pesos por transferencia
  bancaria y entrega pesos digitales (COP) en la cuenta de quien dona. Usamos su modo de pruebas, así
  que la transferencia se simula. Después, la red de Stellar cambia esos pesos digitales por dólares
  digitales (USDC) y eso es lo que llega a la tesorería de la fundación.
- **¿Por qué doné $20.000 y dice $19.400?** Pollar cobra 1 % más $400 por pago. En Truway se
  registra el equivalente en dólares de los $19.400 que llegaron, con la TRM del día.
- **¿Dónde se guarda el registro?** En el contrato `budget-treasury` de Truway: cada donación emite
  el evento público `project_funded` (estándar Proof of Spend de este repositorio).
- **¿Por qué los pesos cambian un poco?** Las donaciones viajan en dólares digitales (USDC) y los
  pesos se calculan con la TRM oficial del día (Superintendencia Financiera, en datos.gov.co); por
  eso las cifras en pesos se muestran redondeadas.
- **¿Hay servidor o base de datos?** No propios. La campaña viaja dentro del enlace, el pago en pesos
  pasa por Pollar y todo lo demás se lee de la red Stellar.
