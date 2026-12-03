/**
 * Lastermittlung: Erddruck auf eine (ggf. geneigte) Wand (ebenes Problem, je m Wandlänge).
 *
 *  - Erddruckbeiwerte nach Coulomb/Müller-Breslau (horizontale Komponente, K_agh bzw. K_pgh) mit Wandneigung α,
 *    Wandreibung δ und Geländeneigung β; je Schicht automatisch oder vom Anwender vorgegeben.
 *  - Erddruckarten: aktiv, erhöht aktiv (Mittel aus aktiv und Ruhedruck), Ruhedruck, passiv; frei wählbarer Faktor.
 *  - Mindesterddruck (Vergleichsrechnung mit Mindest-φ′, c′ = 0), schichtweise Wichten, Kohäsion, Auflast, Grundwasser.
 *  - Zusätze (nur aktiv/erhöht): Verdichtungserddruck (Ingold), Linienlasten, Streifenlasten
 *    (Gleitflächen-/Ersatzlastverfahren, vereinfacht).
 * Vorzeichen Wandneigung: α > 0 = Wandkopf vom Boden weg geneigt, α < 0 = zum Boden hin (wie in der Formel für K_agh).
 * Intern: m, kN, kN/m², Winkel in Grad (Eingabe) bzw. rad (Rechnung).
 */

const GRAD = Math.PI / 180;
const GAMMA_W = 10;            // Wichte des Wassers [kN/m³]

/** Erddruckbeiwerte (horizontale Komponente). Rückgabe NaN, wenn die Formel nicht definiert ist. */
class Erddruckbeiwerte {
  /** Aktiv (Coulomb, allgemein): K_agh = cos²(φ−α) / { cos²α · [1 + √(sin(φ+δ)·sin(φ−β) / (cos(α+δ)·cos(α−β)))]² } */
  static aktiv(phi, delta, beta, alpha = 0) {
    const nenn = Math.cos(alpha + delta) * Math.cos(alpha - beta);
    const f = Math.sin(phi + delta) * Math.sin(phi - beta) / nenn;
    if (!(f >= 0) || beta > phi || !(nenn > 0)) return NaN;
    return Math.cos(phi - alpha) ** 2 / (Math.cos(alpha) ** 2 * (1 + Math.sqrt(f)) ** 2);
  }

  /** Aktiv, Auflast (DIN 4085:2017, Gl. 9): K_aph = cosα·cosβ / cos(α−β) · K_agh; bei α = 0 gilt K_aph = K_agh (Gl. 14) */
  static aktivAuflast(kagh, beta, alpha = 0) { return Math.cos(alpha) * Math.cos(beta) / Math.cos(alpha - beta) * kagh; }

  /** Aktiv, Kohäsion (DIN 4085:2017, Gl. 10): K_ach = 2·cos(α−β)·cosφ·cos(α+δa) / [(1 + sin(φ+α+δa−β))·cosα]; Sonderfall α=β=δ=0: 2·√K_agh (Gl. 13) */
  static aktivKohaesion(phi, delta, beta, alpha = 0) {
    return 2 * Math.cos(alpha - beta) * Math.cos(phi) * Math.cos(alpha + delta) / ((1 + Math.sin(phi + alpha + delta - beta)) * Math.cos(alpha));
  }

  /** Ruhedruck (Jaky), bei ansteigendem Gelände: K_0 = (1 − sinφ)·(1 + sinβ); Wandneigung bleibt unberücksichtigt */
  static ruhe(phi, beta) { return (1 - Math.sin(phi)) * (1 + Math.sin(beta)); }

  /** Passiv (Coulomb, ebene Gleitfläche): K_pgh = cos²(φ+α) / { cos²α · [1 − √(sin(φ+δ)·sin(φ+β) / (cos(α−δ)·cos(α−β)))]² } */
  static passiv(phi, delta, beta, alpha = 0) {
    const nenn = Math.cos(alpha - delta) * Math.cos(alpha - beta);
    const w = Math.sqrt(Math.sin(phi + delta) * Math.sin(phi + beta) / nenn);
    if (!(w < 1) || !(nenn > 0)) return NaN;
    return Math.cos(phi + alpha) ** 2 / (Math.cos(alpha) ** 2 * (1 - w) ** 2);
  }

  /**
   * Passiv, gekrümmte Gleitflächen nach Pregl/Sokolowski (DIN 4085:2017, Gl. 41-43, Tabelle 3):
   *   K_pgh (Bodeneigengewicht), K_pph (großflächige Auflast), K_pch (Kohäsion) = cos(δp+α)·K_p,0·i·g·t
   * Winkel im Bogenmaß; DIN-Vorzeichen: δp = −δ (Wandreibung beim Erdwiderstand negativ), α wie beim aktiven Druck, β > 0 = steigendes Gelände.
   * Grundwerte K_p,0 (α = β = δp = 0): Rankine-Wert tan²(45°+φ/2) für Eigengewicht und Auflast, 2·tan(45°+φ/2) für Kohäsion
   * (entspricht DIN 4085:2017, Gl. 35–37, Sonderfall der glatten, lotrechten Wand).
   * @returns {{g:number, p:number, c:number}}
   */
  static passivPregl(phi, delta, beta, alpha = 0) {
    if (phi <= 0) return { g: 1, p: 1, c: 2 };
    const dp = -delta, t = Math.tan(phi), kp0 = Math.tan(Math.PI / 4 + phi / 2) ** 2;
    // Wandreibung i
    const ipg = dp <= 0 ? (1 - 0.53 * dp) ** (0.26 + 5.96 * phi) : (1 + 0.41 * dp) ** -7.13;
    const ipp = dp <= 0 ? (1 - 1.33 * dp) ** (0.08 + 2.37 * phi) : (1 - 0.72 * dp) ** 2.81;
    const ipc = dp <= 0 ? ipp : (1 + 4.46 * dp * t) ** (-1.14 + 0.57 * phi);
    // Geländeneigung g
    const gpg = beta <= 0 ? (1 + 0.73 * beta) ** 2.89 : (1 + 0.35 * beta) ** (0.42 + 8.15 * phi);
    const gpp = beta <= 0 ? (1 + 1.16 * beta) ** 1.57 : (1 + 3.84 * beta) ** (0.98 * phi);
    const gpc = beta <= 0 ? (1 + 0.001 * beta * t) ** (205.4 + 2232 * phi) : Math.exp(2 * beta * t);
    // Wandneigung t
    const tpg = alpha <= 0 ? (1 + 0.72 * alpha * t) ** (-3.51 + 1.03 * phi) : (1 - 0.0012 * alpha * t) ** (2910 - 1958 * phi);
    const tpp = Math.exp(-2 * alpha * t) / Math.cos(alpha);
    const cs = Math.cos(dp + alpha);
    return { g: cs * kp0 * ipg * gpg * tpg, p: cs * kp0 * ipp * gpp * tpp, c: cs * 2 * Math.sqrt(kp0) * ipc * gpc * tpp };
  }

  /**
   * Ebene Gleitfläche des Wandgewichtskeils (aktiv): Winkel ϑ_a der Gleitfläche gegen die Horizontale [rad].
   * Der Keil mit der größten Erddruckkraft wird numerisch gesucht (Gleichgewicht W + R + E = 0).
   */
  static gleitwinkel(phi, delta, alpha, beta) {
    let bestTh = Math.PI / 4 + phi / 2, best = -Infinity;
    for (let th = 0.5 * GRAD; th < 89.9 * GRAD; th += 0.05 * GRAD) {
      const k = Erddruckbeiwerte._keil(phi, delta, alpha, beta, th);
      if (k && k.F > best) { best = k.F; bestTh = th; }
    }
    return bestTh;
  }

  /** Keilgleichgewicht (h = 1, γ = 1): Horizontalkraft F auf die Wand, nur wenn Normalkräfte positiv sind. */
  static _keil(phi, delta, alpha, beta, th) {
    const a = -alpha, L = 1 / Math.cos(a), T = [L * Math.sin(a), 1];
    const t = (1 - T[0] * Math.tan(beta)) / (Math.sin(th) - Math.cos(th) * Math.tan(beta));
    if (!(t > 0)) return null;
    const G = [t * Math.cos(th), t * Math.sin(th)];
    if (G[0] < T[0] - 1e-9) return null;
    const W = Math.abs(T[0] * G[1] - G[0] * T[1]) / 2;
    const r = [-Math.sin(th) + Math.tan(phi) * Math.cos(th), Math.cos(th) + Math.tan(phi) * Math.sin(th)];
    const f = [Math.cos(a) + Math.tan(delta) * Math.sin(a), -Math.sin(a) + Math.tan(delta) * Math.cos(a)];
    const det = r[0] * f[1] - r[1] * f[0];
    const N = -W * f[0] / det, P = r[0] * W / det;
    return N < 0 || P < 0 ? null : { F: P * f[0] };
  }

  /** Horizontale Erddruckkraft je Einheit lotrechter Last auf der Geländeoberfläche (Gleitfläche ϑ vorgegeben). */
  static lastbeiwert(phi, delta, alpha, theta) {
    const a = -alpha;
    const r = [-Math.sin(theta) + Math.tan(phi) * Math.cos(theta), Math.cos(theta) + Math.tan(phi) * Math.sin(theta)];
    const f = [Math.cos(a) + Math.tan(delta) * Math.sin(a), -Math.sin(a) + Math.tan(delta) * Math.cos(a)];
    const det = r[0] * f[1] - r[1] * f[0], P = r[0] / det;
    return P * f[0];
  }
}

/** Erddruckberechnung für einen geschichteten Boden. */
class Erddruck {
  /**
   * @param {{art:string, faktor:number, p:number, beta:number, alpha:number, phimin:number, verd:number, gw:number, wasser:boolean,
   *          linien:Array<{Q:number,a:number}>, streifen:Array<{q:number,a:number,b:number}>,
   *          schichten:Array<{name:string,d:number,g:number,gs:number,phi:number,c:number,delta:number,ka:number,k0:number,kp:number}>}} m
   *   art: "aktiv" | "erhoeht" | "ruhe" | "passiv"; p: Auflast [kN/m²]; beta: Geländeneigung [°]; alpha: Wandneigung [°];
   *   phimin: Mindest-φ′ für den Mindesterddruck [°] (0/NaN = aus); verd: Walzenlast P′ [kN/m] (0 = aus);
   *   gw: Grundwasser, Tiefe unter Geländeoberkante [m] (NaN = kein Grundwasser); ka/k0/kp: vorgegebene Beiwerte (NaN = berechnen)
   */
  constructor(m) {
    // Wandreibung als Anteil von φ′ (DIN-4085-Auswahl): überschreibt δ je Schicht, sonst gelten die Eingaben
    // Passiv: Berechnungsart voll | vogt | parabel; Auflast bei Mobilisierung voll | mob | k0 (ältere Speicherstände umsetzen)
    const mobart = m.mobart === "vogt" ? "vogt" : m.mobart === "parabel" && m.mobS > 0 ? "parabel" : "voll";
    const vogtP = m.vogtP === "mob" || m.vogtP === "z" || m.vogtP === "zeq" ? "mob" : m.vogtP === "k0" ? "k0" : "voll";
    this.vogtOhneS = m.art === "passiv" && m.mobart === "vogt" && !(m.mobS > 0);
    m = { ...m, mobart, vogtP, gleit: m.gleit || "auto" };
    this.m0 = m;
    const an = m.deltaAnteil;
    let mm = Number.isFinite(an) && an >= 0 ? { ...m, schichten: m.schichten.map(s => ({ ...s, delta: an * s.phi })) } : m;
    // Vogt (RE-ING Teil 2, Abschn. 5, Nr. 2.3): K_ph ist mit δ = −⅔·φ′ zu bestimmen → erzwungen
    this.vogtDeltaAlt = null;
    if (Erddruck.istVogt(mm)) {
      const abw = mm.schichten.filter(s => Math.abs(s.delta - 2 / 3 * s.phi) > 1e-6).map((s, i) => i);
      this.vogtDeltaAlt = abw.length ? mm.schichten.map(s => s.delta) : null;
      mm = { ...mm, schichten: mm.schichten.map(s => ({ ...s, delta: 2 / 3 * s.phi })) };
    }
    this.m = mm;
  }

  /** Vogt-Ansatz aktiv? */
  static istVogt(m) { return m.art === "passiv" && m.mobart === "vogt" && m.mobS > 0; }

  /** Mobilisierter Erdwiderstand (Vogt oder Parabelansatz) aktiv? */
  static istMob(m) { return m.art === "passiv" && (m.mobart === "vogt" || m.mobart === "parabel") && m.mobS > 0; }

  /**
   * Normhinweise zu erzwungenen bzw. ausgeschlossenen Verfahren (werden in der App hervorgehoben angezeigt).
   * @returns {Array<{typ:"erzwungen"|"ausgeschlossen"|"warnung"|"annahme", text:string}>}
   */
  normHinweise() {
    const m = this.m, out = [], vogt = Erddruck.istVogt(m), art = m.art;
    const al = m.alpha || 0, b = m.beta || 0;
    if (art === "aktiv" || art === "erhoeht") {
      if (al !== 0) out.push({ typ: "erzwungen", text: `Wandneigung α ≠ 0: Auflastbeiwert K<sub>aph</sub> = cosα·cosβ/cos(α−β)·K<sub>agh</sub> nach DIN 4085:2017, Gl. (9), statt K<sub>agh</sub> (Gl. (14) gilt nur für α = 0).` });
      if (m.schichten.some(s => s.c > 0) && (al !== 0 || b !== 0 || m.schichten.some(s => s.c > 0 && s.delta > 0)))
        out.push({ typ: "erzwungen", text: "Kohäsion bei α, β oder δ<sub>a</sub> ≠ 0: Kohäsionsbeiwert K<sub>ach</sub> nach DIN 4085:2017, Gl. (10). Die Näherung 2·√K<sub>agh</sub> (Gl. 13) gilt nur für α = β = δ<sub>a</sub> = 0 und ist ausgeschlossen (bei δ<sub>a</sub> &gt; 0 unsicher)." });
    }
    if (art === "passiv") {
      const hatLast = (m.linien || []).some(l => l.Q > 0) || (m.streifen || []).some(s => s.q > 0 && s.b > 0) || m.verd > 0;
      if (hatLast) out.push({ typ: "ausgeschlossen", text: "Linien-/Streifenlasten und Verdichtungserddruck werden beim Erdwiderstand nicht angesetzt (nur aktiver bzw. erhöht aktiver Erddruck)." });
      const mob = Erddruck.istMob(m), pm = m.vogtP, gl = m.gleit || "auto";
      if (this.vogtOhneS) out.push({ typ: "warnung", text: "Vogt gewählt, aber keine Kopfverschiebung s<sub>h</sub> eingegeben: es wird der volle passive Erddruck gerechnet." });
      if (m.mobart === "parabel" && !mob) out.push({ typ: "warnung", text: "Parabelansatz gewählt, aber keine Verschiebung s eingegeben: es wird der volle passive Erddruck gerechnet." });
      // Gleitfläche
      const K = this.beiwerte(), gek = K.map((k, i) => k.kurv ? i + 1 : 0).filter(Boolean), ebn = K.map((k, i) => !k.kurv && m.schichten[i].phi > 0 ? i + 1 : 0).filter(Boolean);
      if (gl === "auto") out.push({ typ: "norm", text: `Gleitfläche automatisch nach DIN 4085:2017, Abschn. 5.1 (|δ<sub>p</sub>| ≥ φ′/2 → gekrümmt)${vogt ? " und RE-ING (Vogt, φ′ ≥ 30° → gekrümmt)" : ""}: ${gek.length ? `gekrümmt in Schicht ${gek.join(", ")}` : ""}${gek.length && ebn.length ? "; " : ""}${ebn.length ? `eben in Schicht ${ebn.join(", ")}` : ""}.` });
      if (vogt) {
        out.push({ typ: "erzwungen", text: "Vogt: Wandreibung δ<sub>p</sub> = −⅔·φ′ in allen Schichten (RE-ING Teil 2, Abschn. 5, Nr. 2.3)" + (this.vogtDeltaAlt ? " – die eingegebenen δ-Werte bzw. die δ-Auswahl werden überschrieben." : ".") });
        const hoch = m.schichten.map((s, i) => s.phi >= 30 ? i + 1 : 0).filter(Boolean);
        if (hoch.length && gl === "eben") out.push({ typ: "erzwungen", text: `Vogt mit φ′ ≥ 30° (Schicht ${hoch.join(", ")}): K<sub>ph</sub> mit gekrümmter Gleitfläche (Pregl/Sokolowski, DIN 4085:2017, Gl. 41–43, Tab. 3; RE-ING Teil 2, Abschn. 5, Nr. 2.3). Die gewählte ebene Gleitfläche ist für diese Schichten ausgeschlossen.` });
        out.push({ typ: "ausgeschlossen", text: "Vogt: Umlagerung nach Wandbewegungsart (DIN 4085, Tab. D.1) entfällt – die Verteilung folgt aus v(z) = s<sub>h</sub>·(1 − z/h)." });
        if (m.bahn) {
          out.push({ typ: "erzwungen", text: "Eisenbahnbrücke – Ril 804.4501, Abs. 5.3 (2): Vogt nur für Hinterfüllung nach Ril 836.4106 aus nicht-bindigen Materialien (836.4106A01 Bild 2 und 5); α = 0,02; K<sub>ph</sub> mit δ = −⅔φ′, bei φ′ ≥ 30° gekrümmte Gleitfläche nach DIN 4085 (oder Caquot/Kérisel); z ab OK Widerlager. Andere Ansätze nur in Abstimmung mit Sachverständigem für Geotechnik und PSV (KIB, GEO)." });
          out.push({ typ: "warnung", text: "Ril 804.4501, Abs. 5.3 (2): Im GZG ist die Kopfverschiebung s<sub>h</sub> auf 1 % der Wandhöhe h zu begrenzen. Flachgegründet/nachgiebig tiefgegründet: Fußpunktdrehung zulässig; AK 4: Einfluss einer Translationsbewegung prüfen." });
          if (m.hfq) out.push({ typ: "warnung", text: "Ril 804.4501, Abs. 5.3 (3): Hinterfüllung mit qualifizierter Bodenverbesserung/Magerbeton – Ansätze ab AK 2 durch Sachverständigen für Geotechnik festzulegen (Abstimmung PSV, FA). Vereinfacht: untere Grenze 0 (Spalt, Winterstellung); obere Grenze aus E<sub>ph,mob</sub> plus Gleitwiderstand R<sub>k</sub> = V<sub>k</sub>·tan δ nach DIN 1054. In der App: untere Grenze = 0, obere Grenze nur E<sub>ph,mob</sub> (Gleitanteil nicht enthalten)." });
          out.push({ typ: "annahme", text: "Ril 804.4501 regelt wie RE-ING den mobilisierten Erddruck nur für das Bodeneigengewicht (e<sub>ph,mob</sub> = K<sub>ph,mob</sub>(z)·γ·z). Für die großflächige Auflast gibt es auch dort keine Regel." });
        }
      }
      if (gl === "eben" && m.schichten.some(s => s.delta >= s.phi / 2 && s.phi > 0 && s.delta > 0))
        out.push({ typ: "warnung", text: "Ebene Gleitfläche mit |δ<sub>p</sub>| ≥ φ′/2: K<sub>p</sub> wird überschätzt (unsicher). DIN 4085:2017, Abschn. 5.1: gekrümmte Gleitflächen oder zusammengesetzte Bruchkörper verwenden (Auswahl „automatisch“)." });
      if (m.schichten.some(s => Number.isFinite(s.kp) && s.kp > 0)) out.push({ typ: "warnung", text: "Manuell vorgegebenes K<sub>p</sub> gilt für alle Anteile und überschreibt die Gleitflächenwahl" + (vogt ? " sowie die erzwungenen Ansätze (δ = −⅔φ′, gekrümmt) – Übereinstimmung mit RE-ING selbst sicherstellen." : ".") });
      if (mob && m.mobart === "parabel") out.push({ typ: "annahme", text: "Mobilisierung nach Parabelansatz: Näherung ohne Normbasis. Für integrale Bauwerke RE-ING Teil 2, Abschn. 5, Nr. 2.3 (Vogt) verwenden." });
      if (mob && ((m.p || 0) > 0 || m.schichten.some(s => s.c > 0))) {
        if (pm === "voll") out.push({ typ: "norm", text: "Großflächige Auflast p (und Kohäsion) mit vollem passivem Erddruck K<sub>pph</sub>·p bzw. K<sub>pch</sub>·c′ nach DIN 4085:2017 (Gl. 35–43); die Mobilisierung nach RE-ING Teil 2, Abschn. 5, Gl. (2) gilt nur für das Bodeneigengewicht. Für die obere Grenze (Sommer) liegt das auf der sicheren Seite." });
        else if (pm === "mob") out.push({ typ: "annahme", text: "Großflächige Auflast p mobilisiert wie das Eigengewicht: e<sub>p</sub> = [K<sub>0</sub> + r(z)·(K<sub>pph</sub> − K<sub>0</sub>)]·p, Kohäsion r(z)·c′·K<sub>pch</sub> – nicht in RE-ING/DIN 4085/Ril 804 geregelt; mit Prüfer abstimmen." });
        else out.push({ typ: "annahme", text: "Großflächige Auflast p mit Erdruhedruck K<sub>0</sub>·p, Kohäsion nicht angesetzt – nicht in RE-ING/DIN 4085/Ril 804 geregelt; mit Prüfer abstimmen." });
      }
    }
    return out;
  }

  /** Mobilisierungsgrad ρ des Erdwiderstands (0…1) aus Verschiebung s und Bruchverschiebung s_B = sbRel·H (Parabelansatz) */
  mobilisierung(H) {
    if (this.m.mobart !== "parabel") return 1;
    const s = this.m.mobS, sb = (this.m.mobSb || 0) / 100 * H * 100;   // s in cm, s_B in % von H (H in m → cm)
    if (!(s > 0) || !(sb > 0)) return 1;
    return s >= sb ? 1 : 1 - (1 - s / sb) ** 2;
  }

  /** Teilt ein Stück [z1, z2, v1, v2] in n gleiche Teile. */
  _teilen([z1, z2, v1, v2], n) {
    return Array.from({ length: n }, (_, q) => [z1 + (z2 - z1) * q / n, z1 + (z2 - z1) * (q + 1) / n, v1 + (v2 - v1) * q / n, v1 + (v2 - v1) * (q + 1) / n]);
  }

  _aktivZusatz() { return this.m.art === "aktiv" || this.m.art === "erhoeht"; }
  _linien() { return (this.m.linien || []).filter(l => l.Q > 0); }
  _streifen() { return (this.m.streifen || []).filter(s => s.q > 0 && s.b > 0); }
  _phimin() { return this.m.phimin > 0 ? this.m.phimin : 0; }

  /** Beiwerte je Schicht: automatisch oder vorgegeben (plus Mindesterddruck-Beiwert). */
  beiwerte() {
    const b = this.m.beta * GRAD, al = (this.m.alpha || 0) * GRAD, pm = this._phimin();
    return this.m.schichten.map(s => {
      const phi = s.phi * GRAD, del = s.delta * GRAD;
      // Gleitfläche je Schicht (DIN 4085:2017, Abschn. 5.1; RE-ING Teil 2, Abschn. 5, Nr. 2.3)
      const gl = this.m.gleit || "auto", vg = Erddruck.istVogt(this.m), gross = s.delta >= s.phi / 2 - 1e-9;
      let kurv, grund;
      if (s.phi <= 0) { kurv = false; grund = "φ′ = 0: K = 1"; }
      else if (gl === "gekruemmt") { kurv = true; grund = "gekrümmt (gewählt)"; }
      else if (vg && s.phi >= 30) { kurv = true; grund = "gekrümmt – erzwungen: Vogt mit φ′ ≥ 30° (RE-ING T. 2, Abschn. 5, Nr. 2.3)"; }
      else if (gl === "auto" && gross && s.delta > 0) { kurv = true; grund = "gekrümmt – automatisch: |δ<sub>p</sub>| ≥ φ′/2 (DIN 4085:2017, Abschn. 5.1)"; }
      else if (gl === "auto") { kurv = false; grund = "eben – automatisch: |δ<sub>p</sub>| &lt; φ′/2 (DIN 4085:2017, Abschn. 5.1)"; }
      else { kurv = false; grund = gross && s.delta > 0 ? "eben (gewählt) – Achtung: |δ<sub>p</sub>| ≥ φ′/2, K<sub>p</sub> überschätzt" : "eben (gewählt)"; }
      const pr = kurv ? Erddruckbeiwerte.passivPregl(phi, del, b, al) : null;
      const auto = {
        ka: phi === 0 ? 1 : Erddruckbeiwerte.aktiv(phi, del, b, al),
        k0: phi === 0 ? 1 : Erddruckbeiwerte.ruhe(phi, b),
        kp: phi === 0 ? 1 : (kurv ? pr.g : Erddruckbeiwerte.passiv(phi, del, b, al)),
      };
      // Auflast- und Kohäsionsbeiwert des Erdwiderstands: gekrümmt nach Pregl/Sokolowski, sonst Coulomb/Rankine-Form
      const kpp = kurv ? pr.p : null, kpc = kurv ? pr.c : null;
      const pick = (u, a) => (Number.isFinite(u) && u > 0 ? u : a);
      let kmin = 0;
      if (pm > 0) { const k = Erddruckbeiwerte.aktiv(pm * GRAD, Math.min(del, pm * GRAD), b, al); kmin = Number.isFinite(k) ? k : 0; }
      const kpv = pick(s.kp, auto.kp), eigen = !(Number.isFinite(s.kp) && s.kp > 0);     // manuell vorgegebenes K_p gilt für alle Anteile
      const kaV = pick(s.ka, auto.ka), kaMan = Number.isFinite(s.ka) && s.ka > 0;
      // Auflast- und Kohäsionsbeiwert aktiv (DIN 4085:2017, Gl. 9 und 10); bei manuellem K_agh wird K_aph aus Gl. 9 skaliert, K_ach = 2·√K_agh
      const kap = phi === 0 ? Erddruckbeiwerte.aktivAuflast(1, b, al) : Erddruckbeiwerte.aktivAuflast(kaV, b, al);
      const kac = kaMan ? 2 * Math.sqrt(kaV) : Erddruckbeiwerte.aktivKohaesion(phi, del, b, al);
      return { auto, kurv, grund, kpMan: !eigen, kap, kac, ka: pick(s.ka, auto.ka), k0: pick(s.k0, auto.k0), kp: kpv, kpp: kurv && eigen ? kpp : kpv, kpc: kurv && eigen ? kpc : 2 * Math.sqrt(kpv), kmin };
    });
  }

  /**
   * Ersetzt `stuecke` durch eine neue Erddruckfigur: e(z) = c·shape(z) + zusatz(Schicht), wobei c so gewählt wird, dass der Anteil
   * c·shape(z) die Kraft E ergibt (Trapezregel über die Teilstücke). Die Segmente `seg` (Schicht-/Wassergrenzen) bleiben als Teilung erhalten;
   * `knicke` sind zusätzliche Teilungsstellen, `n` die Zahl der Unterteilungen je Segment (für gekrümmte Figuren).
   */
  _neuFigur(stuecke, seg, shape, E, { knicke = [], n = 1, zusatz = () => 0 } = {}) {
    const roh = [];
    for (const sg of seg) {
      const kn = [sg.z1, ...knicke.filter(k => k > sg.z1 + 1e-9 && k < sg.z2 - 1e-9), sg.z2];
      const sv = z => sg.sv1 + (sg.sv2 - sg.sv1) * (z - sg.z1) / (sg.z2 - sg.z1);
      for (let j = 0; j < kn.length - 1; j++)
        for (let q = 0; q < n; q++) {
          const za = kn[j] + (kn[j + 1] - kn[j]) * q / n, zb = kn[j] + (kn[j + 1] - kn[j]) * (q + 1) / n;
          roh.push({ i: sg.i, z1: za, z2: zb, sv1: sv(za), sv2: sv(zb), e1: shape(za), e2: shape(zb), gam: sg.gam });
        }
    }
    const A = roh.reduce((a, t) => a + (t.e1 + t.e2) / 2 * (t.z2 - t.z1), 0), c = A > 1e-12 ? E / A : 0;
    for (const t of roh) { t.e1 = c * t.e1 + zusatz(t.i); t.e2 = c * t.e2 + zusatz(t.i); }
    stuecke.splice(0, stuecke.length, ...roh);
    return c;
  }

  /**
   * Erddruckumlagerung des aktiven Erddrucks aus Bodeneigengewicht (DIN 4085:2017, Tab. C.1); die Kraft E_agh bleibt erhalten:
   *   b) Parallelverschiebung: oben Dreieck bis 0,5·H, darunter Rechteck (e = 0,67·e^a bei Dreiecksausgangsfigur)
   *   c) Drehung um den Wandkopf bzw. d) Durchbiegung: Rechteck (e = 0,5·e^a bei Dreiecksausgangsfigur)
   * Gleichmäßige Auflast p bleibt unverändert (e = K_aph·p) und wird nicht umgelagert.
   */
  _umlagern(stuecke, seg, K, H, wand, hinweise) {
    const m = this.m, f = m.faktor, p = m.p || 0, eP = i => f * K[i].kap * p;
    let Eg = 0;
    for (const t of stuecke) Eg += ((t.e1 + t.e2) / 2 - eP(t.i)) * (t.z2 - t.z1);
    Eg = Math.max(Eg, 0);
    const trap = wand === "b";
    const c = this._neuFigur(stuecke, seg, trap ? z => Math.min(1, z / (0.5 * H)) : () => 1, Eg, { knicke: trap ? [0.5 * H] : [], zusatz: eP });
    const text = { b: "b) Parallele Wandbewegung: Dreieck über die obere Hälfte, darunter konstant (E<sub>agh</sub><sup>b</sup> = E<sub>agh</sub><sup>a</sup>)", c: "c) Drehung um den Wandkopf: konstante Verteilung über die Wandhöhe (E<sub>agh</sub><sup>c</sup> = E<sub>agh</sub><sup>a</sup>)", d: "d) Durchbiegung: konstante Verteilung über die Wandhöhe (E<sub>agh</sub><sup>d</sup> ≈ E<sub>agh</sub><sup>a</sup>, Resultierende bei 0,5·h)" }[wand];
    hinweise.push(`Erddruckumlagerung nach DIN 4085:2017, Tab. C.1 – ${text}; die Kraft aus Bodeneigengewicht bleibt gleich, e<sub>max</sub> = ${fmt(c, 1)} kN/m². Auflast p nicht umgelagert.`);
  }

  /**
   * Erdwiderstand bei Wandbewegung a) oder c) (DIN 4085:2017, Tab. D.1, Bezug: Parallelverschiebung b) mit der Dreieckskraft E^b):
   *   a) Drehung um den Fuß: E^a = k·E^b mit ½ ≤ k ≤ ⅔ (Eingabe), Resultierende bei 0,5·h über dem Fuß → symmetrisches Dreieck (null an Kopf und Fuß, Spitze bei 0,5·h, Bild D.1 a)
   *   c) Drehung um den Kopf: E^c = ⅔·E^b, Resultierende bei 0,2·h über dem Fuß → Verteilung e ∝ z³ (Schwerpunkt 0,2·h über dem Fuß)
   */
  _umlagernPassiv(stuecke, seg, H, wand, hinweise) {
    const m = this.m;
    const Eb = stuecke.reduce((a, t) => a + (t.e1 + t.e2) / 2 * (t.z2 - t.z1), 0);
    const k = wand === "c" ? 2 / 3 : Math.min(2 / 3, Math.max(0.5, Number.isFinite(m.paf) ? m.paf : 0.5));
    const shape = wand === "c" ? z => (z / H) ** 3 : z => 1 - Math.abs(1 - 2 * z / H);   // c) e ∝ z³; a) symmetrisches Dreieck
    this._neuFigur(stuecke, seg, shape, k * Eb, { n: wand === "c" ? 10 : 1, knicke: wand === "c" ? [] : [0.5 * H] });
    hinweise.push(wand === "c"
      ? "Wandbewegung c) Drehung um den Wandkopf (Tab. D.1): E<sub>pgh</sub><sup>c</sup> ≈ ⅔·E<sub>pgh</sub><sup>b</sup>, Resultierende 0,2·h über dem Fuß (hier e ∝ z³ angesetzt)."
      : `Wandbewegung a) Drehung um den Wandfuß (Tab. D.1): E<sub>pgh</sub><sup>a</sup> = ${fmt(k, 3)}·E<sub>pgh</sub><sup>b</sup> (zulässig ½ bis ⅔), Resultierende 0,5·h über dem Fuß (Dreieck mit Spitze bei 0,5·h, null an Kopf und Fuß nach Bild D.1 a); δ<sub>p,mittel</sub> = ¾·δ<sub>p,min</sub> für E<sub>pgv</sub>.`);
    hinweise.push("Verteilung nach Tab. D.1: Kraft und Angriffshöhe stimmen, bei c) ist die Kurvenform (e ∝ z³) eine Näherung. Abminderung gilt für den gesamten Erdwiderstand.");
    if (m.dichte > 0 && m.dichte <= 1) {
      const sh = wand === "c" ? -0.05 * m.dichte + 0.09 : -0.08 * m.dichte + 0.12;
      hinweise.push(`Erforderliche Wandbewegung (Tab. D.1, D = ${fmt(m.dichte, 2)}): s<sub>p</sub>/h = ${fmt(sh, 3)} → s<sub>p</sub> = ${fmt(sh * H * 100, 1)} cm (Streuung ± 20 %); als Bruchverschiebung s<sub>B</sub> ≈ ${fmt(sh * 100, 1)} % von H eintragbar.`);
    }
  }

  /** Prüfung der Eingaben; liefert einen Fehlertext oder null. */
  pruefe() {
    const m = this.m;
    if (!m.schichten.length) return "Bitte mindestens eine Schicht eingeben.";
    if (!(m.beta >= 0 && m.beta < 90) || !(m.p >= 0)) return "Geländeneigung (0…90°) und Auflast (≥ 0) prüfen.";
    if (!(m.alpha === undefined || (m.alpha > -45 && m.alpha < 60))) return "Wandneigung α zwischen −45° und 60° eingeben.";
    if (!(m.faktor > 0)) return "Der Faktor muss größer 0 sein.";
    if (m.phimin > 0 && !(m.phimin < 60)) return "Mindest-φ′ zwischen 0° und 60° eingeben (leer = ohne Mindesterddruck).";
    if (!(!m.verd || m.verd >= 0)) return "Walzenlast P′ ≥ 0 eingeben.";
    for (const [n, l] of (m.linien || []).entries()) if (!(l.Q >= 0 && l.a > 0)) return `Linienlast ${n + 1}: Q ≥ 0 und Abstand a > 0 eingeben.`;
    for (const [n, s] of (m.streifen || []).entries()) if (!(s.q >= 0 && s.a >= 0 && s.b > 0)) return `Streifenlast ${n + 1}: q ≥ 0, Abstand a ≥ 0 und Breite b > 0 eingeben.`;
    for (const [n, s] of m.schichten.entries()) {
      const nr = `Schicht ${n + 1}`;
      if (!(s.d > 0)) return `${nr}: Die Dicke muss größer 0 sein.`;
      if (!(s.g > 0)) return `${nr}: Die Wichte γ muss größer 0 sein.`;
      if (!(s.phi >= 0 && s.phi < 60)) return `${nr}: Reibungswinkel φ′ zwischen 0° und 60° eingeben.`;
      if (!(s.c >= 0)) return `${nr}: Kohäsion c′ ≥ 0 eingeben.`;
      if (!(s.delta >= 0 && s.delta <= s.phi)) return `${nr}: Wandreibungswinkel δ muss zwischen 0° und φ′ liegen.`;
    }
    const k = this.beiwerte();
    for (const [n, s] of m.schichten.entries()) {
      if (m.art !== "ruhe" && m.art !== "passiv" && !Number.isFinite(k[n].ka)) return `Schicht ${n + 1}: K<sub>agh</sub> nicht berechenbar (β größer als φ′ oder Wandneigung zu groß?). Beiwert manuell eingeben.`;
      if (m.art === "passiv" && !Number.isFinite(k[n].kp)) return `Schicht ${n + 1}: K<sub>pgh</sub> nicht berechenbar. Beiwert manuell eingeben.`;
    }
    return null;
  }

  /** Berechnung: Spannungsverlauf, Stücke (lineare Abschnitte), Zusätze, Resultierende. */
  berechne() {
    const fehler = this.pruefe(); if (fehler) return { fehler };
    const m = this.m, K = this.beiwerte(), gw = Number.isFinite(m.gw) && m.gw >= 0 ? m.gw : Infinity;
    const H = m.schichten.reduce((a, s) => a + s.d, 0), hinweise = [], al = (m.alpha || 0) * GRAD;

    // Segmente (an Schichtgrenzen und Grundwasserspiegel geteilt) mit effektiver vertikaler Spannung σ'v
    const seg = [];
    let z = 0, sv = m.p;
    m.schichten.forEach((s, i) => {
      const grenzen = [z, ...(gw > z + 1e-9 && gw < z + s.d - 1e-9 ? [gw] : []), z + s.d];
      const gs = s.gs > 0 ? s.gs : Math.max(s.g - GAMMA_W, 1);
      for (let j = 0; j < grenzen.length - 1; j++) {
        const z1 = grenzen[j], z2 = grenzen[j + 1], gam = (z1 + z2) / 2 >= gw ? gs : s.g;
        seg.push({ i, z1, z2, gam, sv1: sv, sv2: sv + gam * (z2 - z1) });
        sv += gam * (z2 - z1);
      }
      z += s.d;
    });

    // Erddruckspannungen je Segment; bei aktivem Druck Nulldurchgang (Zugzone) bzw. Mindesterddruck berücksichtigen
    const f = m.faktor, art = m.art, stuecke = [], mitMin = this._phimin() > 0, rho = art === "passiv" ? this.mobilisierung(H) : 1;
    // Mobilisierter Erdwiderstand nach Vogt (RE-ING Teil 2, Abschn. 5, 2.3): K_mob(z) = K0 + (Kp − K0)·(v/z)/(α + v/z), v(z) = s_h·(1 − z/H)
    const vogt = Erddruck.istVogt(m), mob = Erddruck.istMob(m), sh = (m.mobS || 0) / 100, aV = m.vogtA > 0 ? m.vogtA : 0.02;
    const pmod = mob ? m.vogtP : "voll";                 // großflächige Auflast (und c′): voll | mob | k0
    const vz = z => sh * Math.max(0, 1 - z / H);          // Verschiebung v(z) [m]
    const rG = z => {                                     // Mobilisierungsgrad des Eigengewichtsanteils
      if (art !== "passiv") return 1;
      if (vogt) { if (z <= 1e-9) return 1; const q = vz(z) / z; return q / (aV + q); }
      return rho;
    };
    const rP = z => pmod === "voll" ? 1 : pmod === "k0" ? 0 : rG(z);
    const rC = z => pmod === "voll" ? 1 : pmod === "k0" ? 0 : rG(z);
    let zug = false, minMass = false;
    seg.forEach(sg => {
      const s = m.schichten[sg.i], k = K[sg.i], c = s.c;
      const fa = v => k.ka * (v - m.p) + k.kap * m.p - c * k.kac, fm = v => k.kmin * v, f0 = v => k.k0 * v;
      const ea = v => Math.max(fa(v), fm(v), 0);          // aktiv: nie kleiner als Mindesterddruck bzw. null
      // Anteile je Tiefe: Bodeneigengewicht g, großflächige Auflast p, Kohäsion c (+ Zwischenwerte)
      const anteile = (v, z) => {
        const vg = Math.max(v - m.p, 0), pp = m.p || 0;
        if (art === "passiv") {
          const rg = rG(z), rp = rP(z), rc = rC(z), kg = k.k0 + rg * (k.kp - k.k0), kq = k.k0 + rp * (k.kpp - k.k0);
          return { g: f * kg * vg, p: f * kq * pp, c: f * rc * c * k.kpc, rg, rp, kg, kq, kc: rc * k.kpc, v: vogt ? vz(z) : NaN, sg: vg };
        }
        const et = f * (art === "aktiv" ? ea(v) : art === "ruhe" ? f0(v) : 0.5 * (ea(v) + f0(v)));
        const kq = art === "aktiv" ? k.kap : art === "ruhe" ? k.k0 : 0.5 * (k.kap + k.k0), kg = art === "aktiv" ? k.ka : art === "ruhe" ? k.k0 : 0.5 * (k.ka + k.k0);
        const ep = Math.min(f * kq * pp, et);              // Auflastanteil (in der Zugzone durch Kohäsion aufgezehrt)
        return { g: et - ep, p: ep, c: 0, kg, kq, sg: vg };
      };
      const e = (v, z) => { const a = anteile(v, z); return a.g + a.p + a.c; };
      let teile = [[sg.z1, sg.z2, sg.sv1, sg.sv2]];
      if (art === "aktiv" || art === "erhoeht") {
        if (fa(sg.sv1) < fm(sg.sv1) - 1e-9) { if (k.kmin > 0 && fm(sg.sv1) > fa(sg.sv1)) minMass = true; if (fa(sg.sv1) < -1e-9 && !(k.kmin > 0)) zug = true; }
        const d1 = fa(sg.sv1) - fm(sg.sv1), d2 = fa(sg.sv2) - fm(sg.sv2);
        if (c > 0 && (d1 < 0) !== (d2 < 0) && k.ka > k.kmin) {
          const svN = (c * k.kac + (k.ka - k.kap) * m.p) / (k.ka - k.kmin), zN = sg.z1 + (svN - sg.sv1) / sg.gam;
          teile = [[sg.z1, zN, sg.sv1, svN], [zN, sg.z2, svN, sg.sv2]];
        }
      }
      if (vogt) teile = this._teilen(teile[0], 16);     // z-abhängige Mobilisierung: Segment fein unterteilen
      for (const [z1, z2, v1, v2] of teile) stuecke.push({ i: sg.i, z1, z2, sv1: v1, sv2: v2, e1: e(v1, z1), e2: e(v2, z2), gam: sg.gam, a1: anteile(v1, z1), a2: anteile(v2, z2) });
    });
    if (zug)
      hinweise.push("Bei Kohäsion entsteht oben eine Zugzone: der aktive Erddruck wird dort zu null gesetzt (kein Zug an der Wand).");
    if (minMass)
      hinweise.push(`Mindesterddruck maßgebend (Vergleichsrechnung mit φ′ = ${fmt(this._phimin(), 1)}°, c′ = 0): in Bereichen mit Kohäsion wird der Erddruck nach unten begrenzt.`);

    // Art der Wandbewegung (DIN 4085:2017, Tab. C.1 aktiv / D.1 passiv): Erddruckumlagerung
    const wand = m.wand;
    let anteileOk = true;
    if (art === "aktiv" && ["b", "c", "d"].includes(wand)) {
      this._umlagern(stuecke, seg, K, H, wand, hinweise);
      for (const t of stuecke) {                          // Auflast bleibt e = K_aph·p, Rest = umgelagertes Eigengewicht
        const ep = f * K[t.i].kap * (m.p || 0), mk = (e, sv) => ({ g: e - Math.min(ep, e), p: Math.min(ep, e), c: 0, kg: NaN, kq: K[t.i].kap, sg: sv - (m.p || 0), uml: true });
        t.a1 = mk(t.e1, t.sv1); t.a2 = mk(t.e2, t.sv2);
      }
    }
    if (art === "passiv" && !vogt && (wand === "a" || wand === "c")) {
      this._umlagernPassiv(stuecke, seg, H, wand, hinweise);
      anteileOk = false; for (const t of stuecke) { delete t.a1; delete t.a2; }
      hinweise.push("Nach der Umlagerung (Tab. D.1) wird der Erdwiderstand nur als Summe dargestellt; die Anteile aus Eigengewicht und Auflast werden nicht getrennt umgelagert.");
    }

    // Resultierende (Boden + Auflast): Eh = Σ Trapezflächen, Angriffshöhe über Wandfuß aus dem Moment
    let Eh = 0, Mfuss = 0, Ev = 0;
    for (const t of stuecke) {
      const dz = t.z2 - t.z1, E = (t.e1 + t.e2) / 2 * dz;
      const zc = (t.e1 + t.e2) > 1e-12 ? t.z1 + dz * (t.e1 + 2 * t.e2) / (3 * (t.e1 + t.e2)) : t.z1 + dz / 2;
      t.E = E; t.zc = zc; Eh += E; Mfuss += E * (H - zc);
      const dl = m.schichten[t.i].delta * GRAD;
      if (art === "aktiv") Ev += E * Math.tan(al + dl);               // + = abwärts auf die Wand
      if (art === "passiv") Ev += E * Math.tan(al - (m.wand === "a" ? 0.75 : 1) * dl);   // Wandbewegung a): δp,mittel = ¾·δp,min
    }
    // Vogt: Resultierende je Anteil (Eigengewicht, großflächige Auflast, Kohäsion)
    let vogtAnt = null;
    if (anteileOk) {
      vogtAnt = { g: { E: 0, M: 0, eMax: 0 }, p: { E: 0, M: 0, eMax: 0 }, c: { E: 0, M: 0, eMax: 0 } };
      for (const t of stuecke) for (const key of ["g", "p", "c"]) {
        const a = t.a1[key], b = t.a2[key], dz = t.z2 - t.z1, E = (a + b) / 2 * dz;
        const zc = (a + b) > 1e-12 ? t.z1 + dz * (a + 2 * b) / (3 * (a + b)) : t.z1 + dz / 2;
        vogtAnt[key].E += E; vogtAnt[key].M += E * (H - zc); vogtAnt[key].eMax = Math.max(vogtAnt[key].eMax, a, b);
      }
      for (const key of ["g", "p", "c"]) vogtAnt[key].ez = vogtAnt[key].E > 1e-12 ? vogtAnt[key].M / vogtAnt[key].E : 0;
    }
    // Wasserdruck (hydrostatisch, getrennt ausgewiesen)
    const hw = Math.max(0, H - gw), W = 0.5 * GAMMA_W * hw * hw, ezW = hw / 3;

    // RE-ING Teil 2, Abschn. 5, Nr. 3.2 / Anhang A: Grenzen 0,5·E_a (unten) und E_ph,mob (oben); L ≤ 20 m: auch E_0
    let huelle = null;
    if (vogt) {
      const basis = { ...this.m0, mobart: "voll", mobS: NaN, linien: [], streifen: [], verd: 0, wand: "a", faktor: 1 };
      const ea = new Erddruck({ ...basis, art: "aktiv" }).berechne(), e0 = new Erddruck({ ...basis, art: "ruhe" }).berechne();
      if (!ea.fehler && !e0.fehler) {
        const kurz = m.laenge > 0 && m.laenge <= 20, Ep = Eh / f;   // ohne Faktor vergleichen
        const bahn = !!m.bahn, null0 = bahn && !!m.hfq;
        let unten, sommer, winter, quelle;
        if (bahn) {   // Ril 804.4501, Abs. 6.3 (1), (2)
          quelle = "Ril 804.4501, Abs. 6.3";
          if (kurz) { unten = ["E<sub>a</sub>", ea.Eh]; sommer = ["E<sub>0</sub>", "E<sub>a</sub>"]; winter = ["E<sub>0</sub>", "E<sub>a</sub>"]; }
          else { unten = null0 ? ["0 (Abs. 5.3 (3))", 0] : ["0,5·E<sub>a</sub>", 0.5 * ea.Eh]; sommer = ["E<sub>ph,mob</sub>", "E<sub>0</sub>"]; winter = ["E<sub>0</sub>", null0 ? "0" : "0,5·E<sub>a</sub>"]; }
        } else {
          quelle = "RE-ING Teil 2, Abschn. 5, Nr. 3.2 / Anhang A";
          unten = ["0,5·E<sub>a</sub>", 0.5 * ea.Eh];
          sommer = kurz ? ["E<sub>ph,mob</sub>", "E<sub>0</sub>"] : ["E<sub>ph,mob</sub>"]; winter = kurz ? ["0,5·E<sub>a</sub>", "E<sub>0</sub>"] : ["0,5·E<sub>a</sub>"];
        }
        huelle = { kurz, bahn, quelle, laenge: m.laenge, unten: unten[0], Eu: unten[1], Ea: ea.Eh, Ea05: 0.5 * ea.Eh, ezA: ea.ez, E0: e0.Eh, ez0: e0.ez, Ep, ezP: Mfuss / Math.max(Eh, 1e-12),
          oben: bahn && kurz ? "E<sub>0</sub>" : "E<sub>ph,mob</sub>", sommer, winter };
        if (!(m.laenge > 0)) hinweise.push("Bauwerkslänge L nicht angegeben: Die Vereinfachung für L ≤ 20 m (RE-ING Teil 2, Abschn. 5 bzw. Ril 804.4501, Abs. 6.3) wird nicht angewendet.");
      }
    }
    const erg = { fehler: null, H, K, stuecke, huelle, normHinweise: this.normHinweise(), Eh, Ev, ez: Eh > 1e-12 ? Mfuss / Eh : 0, W, ezW, hw, gw, hinweise, zusaetze: [], anteile: vogtAnt, vogt: vogt ? vogtAnt : null, mob, pmod };
    this._zusaetze(erg);

    const pTxt = { voll: "voller passiver Erddruck: e<sub>p</sub> = K<sub>pph</sub>·p, e<sub>c</sub> = c′·K<sub>pch</sub> (DIN 4085:2017; RE-ING mobilisiert nur das Eigengewicht)", mob: "mobilisiert wie das Eigengewicht: e<sub>p</sub> = [K<sub>0</sub> + r·(K<sub>pph</sub> − K<sub>0</sub>)]·p, e<sub>c</sub> = r·c′·K<sub>pch</sub> (nicht normativ)", k0: "Erdruhedruck: e<sub>p</sub> = K<sub>0</sub>·p, Kohäsion nicht angesetzt (nicht normativ)" }[pmod];
    if (vogt) hinweise.push(`Mobilisierter Erdwiderstand nach Vogt (RE-ING Teil 2, Abschn. 5, Nr. 2.3, Gl. 1 und 2): Bodeneigengewicht e<sub>g</sub> = K<sub>ph,mob</sub>(z)·(σ′<sub>v</sub> − p) mit K<sub>ph,mob</sub>(z) = K<sub>0</sub> + (K<sub>pgh</sub> − K<sub>0</sub>)·r(z), r(z) = (v/z)/(α + v/z), v(z) = s<sub>h</sub>·(1 − z/H); s<sub>h</sub> = ${fmt(m.mobS, 2)} cm (s<sub>h</sub>/h = ${fmt(sh / H, 4)}), α = ${fmt(aV, 3)}. Großflächige Auflast: ${pTxt}. Die Umlagerung nach Wandbewegungsart entfällt.`);
    if (art === "passiv" && m.mobart === "parabel" && mob) hinweise.push(`Mobilisierter Erdwiderstand (Parabelansatz, Näherung ohne Normbasis): ρ = ${fmt(rho, 3)} (s = ${fmt(m.mobS, 1)} cm, s<sub>B</sub> = ${fmt(m.mobSb, 1)} % von H); Eigengewicht e<sub>g</sub> = [K<sub>0</sub> + ρ·(K<sub>pgh</sub> − K<sub>0</sub>)]·(σ′<sub>v</sub> − p). Großflächige Auflast: ${pTxt.replace(/r·/g, "ρ·")}.`);
    if (art === "passiv" && !mob) hinweise.push("Voller passiver Erddruck (DIN 4085:2017): e<sub>ph</sub> = K<sub>pgh</sub>·(σ′<sub>v</sub> − p) + K<sub>pph</sub>·p + K<sub>pch</sub>·c′. Die dafür nötige Wandverschiebung ist zu beachten (Tab. D.1).");
    if (art === "passiv") hinweise.push("Gleitfläche je Schicht: " + K.map((k, i) => `${i + 1}: ${k.grund}`).join("; ") + ". Gekrümmt: Pregl/Sokolowski (DIN 4085:2017, Gl. 41–43, Tab. 3, Grundwerte Gl. 35–37); eben: Coulomb, K<sub>pph</sub> ≈ K<sub>pgh</sub> (Gl. 39), K<sub>pch</sub> ≈ 2·√K<sub>pgh</sub> (Gl. 40).");
    if (art === "erhoeht") hinweise.push("Erhöhter aktiver Erddruck: e = 0,5·(e<sub>a</sub> + e<sub>0</sub>); Wandreibung wird nicht angesetzt (E<sub>v</sub> = 0).");
    if (art === "ruhe") hinweise.push("Ruhedruck: Wandreibung und Wandneigung werden nicht angesetzt (E<sub>v</sub> = 0); Kohäsion bleibt unberücksichtigt.");
    if (m.beta > 0) hinweise.push("Geländeneigung β wirkt nur über die Beiwerte; die Auflast p wird als gleichmäßig verteilt auf der Geländeoberfläche angesetzt.");
    if ((m.alpha || 0) !== 0) hinweise.push(`Wandneigung α = ${fmt(m.alpha, 1)}° (${m.alpha > 0 ? "Wandkopf vom Boden weg" : "Wandkopf zum Boden hin"} geneigt): Tiefen z und Wandhöhe H sind lotrecht gemessen, e<sub>h</sub> ist die horizontale Komponente je m lotrechter Tiefe, E<sub>v</sub> = E<sub>h</sub>·tan(α ± δ).`);
    if (!this._aktivZusatz() && (m.verd > 0 || this._linien().length || this._streifen().length))
      hinweise.push("Verdichtungserddruck, Linien- und Streifenlasten werden nur bei aktivem bzw. erhöht aktivem Erddruck angesetzt.");
    return erg;
  }

  /** Zusatzfiguren (Verdichtung, Linien-, Streifenlasten), Profil auf feinem Raster und Gesamtresultierende. */
  _zusaetze(erg) {
    const m = this.m, H = erg.H, al = (m.alpha || 0) * GRAD, st = erg.stuecke;
    const e0 = z => { const t = st.find(s => z >= s.z1 - 1e-9 && z <= s.z2 + 1e-9); if (!t) return 0; const r = t.z2 > t.z1 ? (z - t.z1) / (t.z2 - t.z1) : 0; return t.e1 + (t.e2 - t.e1) * r; };
    const defs = [];                       // {name, typ, f(z, e0), knicke:[z]}
    if (this._aktivZusatz()) {
      const s1 = m.schichten[0], phi = s1.phi * GRAD, del = s1.delta * GRAD, be = m.beta * GRAD;
      if (m.verd > 0) {
        // Ingold: σ_hc = √(2·P′·γ/π); z_c = σ_hc/(K_a·γ); z_e = σ_hc/(K_p·γ) (Rankine, Schicht 1)
        const g = s1.g, kaR = Math.tan(Math.PI / 4 - phi / 2) ** 2, kpR = Math.tan(Math.PI / 4 + phi / 2) ** 2;
        const shc = Math.sqrt(2 * m.verd * g / Math.PI), zc = shc / (kaR * g), ze = shc / (kpR * g);
        const ec = z => z < ze ? kpR * g * z : z < zc ? shc : kaR * g * z;
        defs.push({ name: "Verdichtung (Ingold)", typ: "verd", knicke: [ze, zc], f: (z, b) => Math.max(0, ec(z) - b), info: { shc, zc, ze } });
        if (zc > H) erg.hinweise.push(`Verdichtungserddruck: Einflusstiefe z<sub>c</sub> = ${fmt(zc, 2)} m reicht bis unter den Wandfuß; es wird nur der Anteil bis H angesetzt.`);
      }
      const lin = this._linien(), str = this._streifen();
      if (lin.length || str.length) {
        const th = Erddruckbeiwerte.gleitwinkel(phi, del, al, be), kq = Erddruckbeiwerte.lastbeiwert(phi, del, al, th);
        const tF = Math.tan(phi), tT = Math.tan(th);
        erg.last = { th, kq, phi: s1.phi, delta: s1.delta };
        lin.forEach((l, n) => {
          const zo = l.a * tF, zu = l.a * tT, e = l.Q * kq / (l.a * (tT - tF));
          defs.push({ name: `Linienlast ${n + 1}`, typ: "linie", knicke: [zo, zu], f: z => z >= zo && z <= zu ? e : 0, info: { E: l.Q * kq, zo, zu } });
          if (zu > H) erg.hinweise.push(`Linienlast ${n + 1}: Die Lastausbreitung reicht bis ${fmt(zu, 2)} m, unter den Wandfuß (H = ${fmt(H, 2)} m); nur der Anteil bis H wird angesetzt.`);
        });
        str.forEach((s, n) => {
          const c0 = s.q * kq / (tT - tF), a1 = Math.max(s.a, 1e-6), a2 = s.a + s.b;
          defs.push({ name: `Streifenlast ${n + 1}`, typ: "streifen", knicke: [a1 * tF, a1 * tT, a2 * tF, a2 * tT], info: { E: s.q * s.b * kq },
            f: z => { const ob = tF > 0 ? Math.min(a2, z / tF) : a2, un = Math.max(a1, z / tT); return ob > un ? c0 * Math.log(ob / un) : 0; } });
          if (a2 * tT > H) erg.hinweise.push(`Streifenlast ${n + 1}: Die Lastausbreitung reicht bis ${fmt(a2 * tT, 2)} m, unter den Wandfuß; nur der Anteil bis H wird angesetzt.`);
        });
      }
    }

    // Raster: feine Teilung plus Knickpunkte (doppelt, um Sprünge abzubilden)
    const zs = new Set([0, H]), n = 300;
    for (let i = 1; i < n; i++) zs.add(H * i / n);
    const knick = [...st.flatMap(t => [t.z1, t.z2]), ...defs.flatMap(d => d.knicke)];
    for (const k of knick) if (k > 1e-6 && k < H - 1e-6) { zs.add(k - 1e-6); zs.add(k + 1e-6); }
    const zl = [...zs].filter(v => v >= 0 && v <= H).sort((a, b) => a - b);
    erg.profil = zl.map(zz => {
      const b = e0(zz); let cum = b; const zus = defs.map(d => { const v = d.f(zz, b); cum += v; return v; });
      return { z: zz, e0: b, zus, tot: cum };
    });
    // Resultierende je Zusatz (Trapezregel auf dem Raster)
    let E = erg.Eh, M = erg.Eh * erg.ez, Ev = erg.Ev;
    const del1 = m.schichten[0].delta * GRAD;
    defs.forEach((d, k) => {
      let Ek = 0, Mk = 0, emax = 0;
      for (let i = 0; i + 1 < erg.profil.length; i++) {
        const p = erg.profil[i], q = erg.profil[i + 1], dz = q.z - p.z, a = p.zus[k], b = q.zus[k];
        Ek += (a + b) / 2 * dz; Mk += (a * (H - p.z) + b * (H - q.z)) / 2 * dz; emax = Math.max(emax, a, b);
      }
      erg.zusaetze.push({ name: d.name, typ: d.typ, E: Ek, ez: Ek > 1e-12 ? Mk / Ek : 0, eMax: emax, info: d.info });
      E += Ek; M += Mk; if (m.art === "aktiv") Ev += Ek * Math.tan(al + del1);
    });
    erg.EhGes = E; erg.ezGes = E > 1e-12 ? M / E : 0; erg.EvGes = Ev;
    erg.eMax = Math.max(1e-9, ...erg.profil.map(p => p.tot));
    erg.uMax = GAMMA_W * erg.hw;
  }

  /** Werte in der Tiefe z (für die Mausabfrage): σ'v, e_h (Boden), Zusätze, Summe, Wasserdruck und Schicht. */
  static werteBei(erg, z) {
    const t = erg.stuecke.find(s => z >= s.z1 - 1e-9 && z <= s.z2 + 1e-9);
    if (!t) return null;
    const r = t.z2 > t.z1 ? (z - t.z1) / (t.z2 - t.z1) : 0, e = t.e1 + (t.e2 - t.e1) * r;
    const P = erg.profil || []; let zus = (erg.zusaetze || []).map(() => 0);
    for (let i = 0; i + 1 < P.length; i++) if (z >= P[i].z && z <= P[i + 1].z && P[i + 1].z > P[i].z) {
      const q = (z - P[i].z) / (P[i + 1].z - P[i].z); zus = P[i].zus.map((v, k) => v + (P[i + 1].zus[k] - v) * q); break;
    }
    const an = t.a1 && t.a2 ? ["g", "p", "c"].reduce((o, k) => (o[k] = t.a1[k] + (t.a2[k] - t.a1[k]) * r, o), {}) : null;
    return { z, i: t.i, sv: t.sv1 + (t.sv2 - t.sv1) * r, e, an, zus, etot: e + zus.reduce((a, b) => a + b, 0), u: GAMMA_W * Math.max(0, z - erg.gw) };
  }
}
