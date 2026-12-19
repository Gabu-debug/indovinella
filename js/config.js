// ============================================================
//  CONFIGURAZIONE DI INDOVINELLA
//  Per cambiare la parola da raggiungere modifica solo PAROLA_OBIETTIVO.
//  Deve essere una parola italiana di 4, 5 o 6 lettere, senza accenti.
// ============================================================
window.CONFIG = {
  NOME_GIOCO: "Indovinella",
  PAROLA_OBIETTIVO: "cacca",

  // Data del puzzle n. 1 (anno, mese, giorno). Il numero del puzzle cresce di 1 ogni giorno.
  DATA_INIZIO: "2026-12-19",

  // Quanti passaggi minimi deve avere la parola di partenza (difficoltà).
  PASSI_MIN: 3,
  PASSI_MAX: 6,

  // Indirizzo del sito online (usato nel messaggio da condividere e nell'anteprima link).
  URL_SITO: "https://gabu-debug.github.io/indovinella/",

  // Aiuti disponibili ogni giorno.
  AIUTI: 3
};
