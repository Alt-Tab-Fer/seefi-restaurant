/* Zet de class "beweeg" op <html>, behalve als de bezoeker om minder beweging vraagt.
   Staat zonder "defer" in de <head>, zodat dit gebeurt vóór de pagina zichtbaar wordt. */
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('beweeg');
}
