[English](README.md) · [Svenska](README.sv.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · **Español** · [Italiano](README.it.md)

# Recetario

**Haz una foto de una receta y tu IA la hace tuya.** Medio minuto después está en tu propio recetario, con los productos, los pasos y cada caloría calculada.

![Se fotografía una receta escrita a mano y se convierte en una receta completa con imagen, calorías y pasos](docs/bilder/es/foto-till-recept.webp)

*El programa de verdad y una respuesta de verdad. La espera está cortada.*

Una ficha con la letra de tu abuela, una página de un libro de cocina, un enlace o un texto: todo vale. La IA lee la receta y el programa hace las cuentas, gramo a gramo, con las cifras de las tablas de alimentos y de los envases.

## Y luego pide lo que prefieras

«Más ligera. Y tenemos arroz en casa, no patatas.» Ves solo lo que cambiaría, y no se guarda nada hasta que tú lo digas. Otra carne o la olla de cocción lenta están a un clic.

![La propuesta: las calorías de antes y de después, y los productos que cambian, con los antiguos tachados](docs/bilder/es/forslag.webp)

## La cena de toda la semana

Reparte las recetas entre los días. La lista de la compra se suma sola: las cebollas de tres platos en una línea, y paquetes en vez de gramos.

![La semana, con un plato y sus calorías para cada noche](docs/bilder/es/vecka.webp)

## Y todo va contigo en el teléfono

Cocina paso a paso, con letra grande y temporizadores. Marca lo que tienes en casa y después el resto en la tienda, pasillo a pasillo. La IA también está en el teléfono.

![La aplicación del teléfono: la semana, un paso con temporizador y la lista de la compra](docs/bilder/es/telefon.webp)

## Tu IA lo construye por ti

No hay que registrarse en ningún sitio. Descargas este proyecto y **tu propia IA construye el programa y la aplicación del teléfono**, conectándose ella misma. No hay ninguna IA elegida de antemano, así que usas el servicio que quieras. Todo se queda en tu ordenador y en tu teléfono: sin cuenta y sin nube.

El programa está en español, inglés, sueco, alemán, francés e italiano, y los productos, la tienda y las medidas cambian con él. En Windows y en el teléfono aparece con su nombre sueco, *Receptbanken*.

## Cómo empezar

Necesitas un ordenador con Windows. Tu IA hace la mayor parte del trabajo, y tú dices sí o no por el camino.

1. **Consigue una herramienta que pueda construir programas.** Claude Code, Codex y Grok Build son tres ejemplos. Pregunta a tu servicio si está incluida en tu suscripción.
2. **Pega esto en la herramienta:**

   > Descarga github.com/Badwolfpup/receptbanken, lee AGENTS.md y conéctate como IA en Recetario. Explícame cada paso y pregúntame antes de que algo cueste dinero.

   Te ayuda a elegir un modelo y después construye el programa y la aplicación del teléfono.
3. **Crea una clave** en la web del servicio. Con ella, Recetario puede preguntar a la IA por su cuenta. Pregunta a tu servicio de IA cómo se paga cuando se usa una clave y si tu suscripción incluye algo.
4. **Pega la clave en Recetario**, una vez en el ordenador y otra en el teléfono. Nunca en el chat con la IA.

Conviene saberlo antes de empezar:

- **La clave es como una tarjeta bancaria.** No se la envíes a nadie ni la guardes entre los archivos del proyecto. Si cae en malas manos, elimínala en el servicio y crea una nueva.
- **Pagas por cada pregunta.** Cuando lo probamos con Claude Sonnet, una receta costaba unos 5 a 20 céntimos de dólar. Solo hemos probado con Claude. Tu IA prueba qué conviene en tu servicio.
- **Pon dos límites**, uno en Recetario y otro en el servicio, y **desactiva la recarga automática**.
- **Una IA puede equivocarse.** Lee la receta antes de cocinarla.

## Versión lista para usar sin IA

¿Solo quieres ver cómo es, o prefieres hacerlo sin IA? Aquí está, ya listo:

- [Descargar para Windows](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken-win-Setup.exe)
- [Descargar para Android](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken.apk)

Ahí lo haces todo a mano:
traer recetas de páginas de cocina o escribir las tuyas, buscar productos en la tabla de alimentos y en la tienda, planificar la semana y tener una lista de la compra.

El programa no está firmado, así que Windows puede avisarte la primera vez: elige «Más información» y después «Ejecutar de todas formas».

Si más adelante te pasas a la versión con IA, el programa del ordenador conserva lo que hayas añadido. La aplicación del teléfono, en cambio, hay que eliminarla y sustituirla por la que construya tu IA, así que sincronízala antes con el ordenador.

## De dónde salen las cifras

| Fuente | Para qué | Clave |
|---|---|---|
| [CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) y [USDA FoodData Central](https://fdc.nal.usda.gov) | Los productos de todos los días | USDA: opcional, gratuita |
| [BEDCA](https://www.bedca.net), Base de Datos Española de Composición de Alimentos | Los alimentos que buscas | Ninguna |
| Tienda en línea de Consum | Los nombres de los productos envasados | Ninguna (no oficial, usada con cuidado) |
| [Open Food Facts](https://world.openfoodfacts.org) | La etiqueta de esos productos | Ninguna |
| [Wikimedia Commons](https://commons.wikimedia.org) y [Pexels](https://www.pexels.com/api/) | Las imágenes de las recetas | Pexels: opcional, gratuita |

Las cifras de BEDCA las pide tu programa directamente a su web y no forman parte del proyecto. Las calorías son una estimación y no un consejo médico.

## Qué sale de tu ordenador

Las recetas, tu peso y la semana son archivos en `Documentos\Receptbanken`. El teléfono y el ordenador se sincronizan cifrados en tu propia red. Lo que sale fuera son
las búsquedas en las fuentes de arriba y, con IA, la receta sobre la que le preguntas y los nombres de tus productos.

## Licencia

[MIT](LICENSE): libre para usar, cambiar y compartir, siempre que el texto de la licencia lo acompañe. Las tablas de alimentos incluidas en el proyecto tienen [sus propias licencias](server/livsmedel/LICENSE.md).
