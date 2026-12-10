import { t, lang } from "../i18n.js";
import { el, useBox } from "../ui.js";

const A = (href, text) => el("a", { href, rel: "noopener" }, text || href);

export default async function (root) {
  root.append(useBox("credits"));
  const ro = lang() === "ro";
  const items = [
    [ro ? "Limite UAT" : "UAT boundaries", "ANCPI (Agenția Națională de Cadastru și Publicitate Imobiliară), " + (ro ? "ediția" : "edition") + " 2026-07-09", "CC BY 4.0", "https://data.gov.ro/dataset/unitati-administrativ-teritoriale-api"],
    ["SIRUTA", "INS (Institutul Național de Statistică), S1 2026", "CC BY 4.0", "https://data.gov.ro/dataset/siruta_s1-2026"],
    [ro ? "Populație" : "Population", ro ? "INS, TEMPO-Online, tabelul POP107D, populația după domiciliu la 1 ianuarie 2026" : "INS, TEMPO-Online, table POP107D, population by domicile on 1 January 2026", "CC BY 4.0", "https://data.gov.ro/dataset/baza-de-date-statistice-tempo"],
    [ro ? "Populația sectoarelor Bucureștiului" : "Population of the Bucharest sectors", ro ? "INS, Direcția Regională de Statistică a Municipiului București (DRSMB), populația după domiciliu la 1 ianuarie 2026 pe sectoare, date definitive, www.bucuresti.insse.ro; tabel furnizat la cerere pe 2026-12-08" : "INS, Direcția Regională de Statistică a Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, final data, www.bucuresti.insse.ro; table provided on request on 2026-12-08", ro ? "reutilizare autorizată de DRSMB cu indicarea clară și precisă a sursei" : "reuse authorized by DRSMB with a clear and precise indication of the source", "https://www.bucuresti.insse.ro/"],
    [ro ? "Gradul de urbanizare și zonele urbane funcționale" : "Degree of urbanisation and functional urban areas", ro ? "Eurostat, Local Administrative Units (LAU) 2024, foaia RO; coloanele DEGURBA, CITY și FUA, legate prin codul SIRUTA" : "Eurostat, Local Administrative Units (LAU) 2024, sheet RO; the DEGURBA, CITY and FUA columns, joined on the SIRUTA code", "CC BY 4.0", "https://ec.europa.eu/eurostat/web/nuts/local-administrative-units"],
    [ro ? "Statutul limitelor" : "Border status", ro ? "geo-spatial.org, linia de limite UAT (topologia ANCPI 2025-03-24). Setul nu are licență proprie; se aplică licența site-ului." : "geo-spatial.org, UAT boundary line (ANCPI 2025-03-24 topology). The dataset has no license of its own; the site license is applied.", "CC BY-SA 4.0", "https://geo-spatial.org/ghiduri/procesari-etl/administrative-boundaries/ro-admin-lau-line"],
    [ro ? "Reședințe, drumuri, timpi" : "Seats, roads, travel times", "© OpenStreetMap contributors; OSRM", "ODbL 1.0", "https://www.openstreetmap.org/copyright"],
    [ro ? "Lista orașelor (doar control)" : "Town list (QA only)", "en.wikipedia.org, List of cities and towns in Romania", "CC BY-SA 4.0", "https://en.wikipedia.org/wiki/List_of_cities_and_towns_in_Romania"],
    ["MapLibre GL JS 5.24.1", "MapLibre contributors", "BSD-3-Clause", "vendor/maplibre-gl-5.24.1/LICENSE.txt"],
    ["D3 7.9.0", "Mike Bostock and contributors", "ISC", "vendor/d3-7.9.0/LICENSE.txt"],
    [ro ? "Aplicație și cod" : "App and code", "Cristina Alexa / MapTheClouds", "Apache-2.0", "https://maptheclouds.com"],
  ];
  root.append(el("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": t("credits.title") },
    el("table", {}, el("caption", {}, t("credits.title")),
      el("thead", {}, el("tr", {}, [t("col.source"), t("col.author"), t("col.license"), t("col.link")].map((h) => el("th", { scope: "col" }, h)))),
      el("tbody", {}, items.map(([w, who, lic, href]) => el("tr", {}, el("th", { scope: "row" }, w), el("td", {}, who), el("td", {}, lic), el("td", {}, A(href))))))));
  root.append(el("h2", {}, t("credits.attr")),
    el("ul", { class: "cols" },
      el("li", {}, "CC BY 4.0: \"UAT boundaries: ANCPI (2026-07-09), CC BY 4.0; SIRUTA: INS, CC BY 4.0.\""),
      el("li", {}, `${t("credits.plus")} population.csv: `, "\"Population by domicile on 1 January 2026: INS, TEMPO-Online, table POP107D, CC BY 4.0.\""),
      el("li", {}, ro ? "În plus, pentru rândurile celor șase sectoare din population.csv: " : "Plus, for the six Bucharest sector rows of population.csv: ", "\"INS, Direcția Regională de Statistică a Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, final data, www.bucuresti.insse.ro; table provided on request on 2026-12-08.\""),
      el("li", {}, `${t("credits.plus")} urbanisation.csv: `, "\"Source: Eurostat, Local Administrative Units (LAU) 2024, https://ec.europa.eu/eurostat/web/nuts/local-administrative-units, accessed 2026-12-09.\""),
      el("li", {}, `${t("credits.plus")} ${ro ? "fișierele" : "the"} CC BY-SA 4.0${ro ? "" : " files"}: `, "\"Border status: geo-spatial.org, ro_admin_lau_line (ANCPI topology 2025-03-24), CC BY-SA 4.0.\""),
      el("li", {}, ro ? "În plus, pentru fișierele ODbL: " : "Plus, for the ODbL files: ", "\"© OpenStreetMap contributors, ODbL.\"")),
    el("p", {}, ro ? "Cine combină adjacency.csv cu border_status.csv preia obligațiile CC BY-SA 4.0. Hărțile acestei aplicații folosesc doar poligoane ANCPI simplificate (CC BY 4.0), fără hartă de bază externă."
      : "Joining adjacency.csv with border_status.csv brings in the CC BY-SA 4.0 terms. The maps in this app use only simplified ANCPI polygons (CC BY 4.0), with no external basemap."),
    el("p", {}, ro ? "Logo: MapTheClouds. Rezultatele alegerilor nu sunt republicate aici." : "Logo: MapTheClouds. Election results are not republished here."));
}
