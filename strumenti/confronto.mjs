import fs from "fs";
import { costruisciSequenza, eventiAudio } from "/home/user/allenamento/sequenza.js";
const d = JSON.parse(fs.readFileSync("/home/user/allenamento/sedute.json"));
const s = d.sedute.find(x => x.id === "2026-12-16_A");
const f = costruisciSequenza(s);
const atteso = []; let base = 0;
f.forEach((x, i) => { for (const e of eventiAudio(f, i)) atteso.push({ fase: i, tipo: e.tipo, n: e.n ?? null, t: base + e.t }); base += x.durata; });
const reg = JSON.parse(fs.readFileSync("/tmp/verifica/registro_suoni.json"));
let diff = 0, maxScarto = 0;
atteso.forEach((a, k) => { const r = reg[k]; if (!r || r.fase !== a.fase || r.tipo !== a.tipo || r.n !== a.n) diff++; else maxScarto = Math.max(maxScarto, Math.abs(r.t - a.t)); });
const cont = {}; reg.forEach(r => cont[r.tipo] = (cont[r.tipo] || 0) + 1);
console.log("attesi", atteso.length, "registrati", reg.length, "differenze", diff, "scarto max (s, a x10)", maxScarto, cont);
// tabella fasi
let t = 0; const righe = f.map((x, i) => { const r = `${String(i).padStart(2)} ${String(Math.floor(t/60)).padStart(2)}:${String(t%60).padStart(2,"0")} ${x.tipo.padEnd(13)} ${String(x.durata).padStart(3)}s ${x.parte} | ${x.posizione||""} | ${x.titolo || d.esercizi[x.ex]?.nome || ""}${x.prossimo?" (prossimo)":""}${x.cambio_lato?" [cambia lato]":""}`; t += x.durata; return r; });
fs.writeFileSync("/tmp/verifica/sequenza_seduta_A.txt", righe.join("\n") + `\nTOTALE ${t} s = ${t/60} min\n`);
console.log(righe.slice(0, 22).join("\n"));
