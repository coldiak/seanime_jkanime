import * as cheerio from "cheerio";

const BASE = "https://jkanime.net";

function cleanIdFromUrl(url) {
    return url
        .replace(BASE, "")
        .replace(/^\/+/, "")
        .replace(/\/+$/, "");
}

export default {
    id: "jkanime",
    name: "JKAnime",
    enabled: true,

    // -------------------------
    // 1) BUSCAR ANIME
    // -------------------------
    /**
     * @param {string} query
     * @returns {Promise<Array<{id:string,title:string,image?:string}>>}
     */
    search: async (query) => {
        const url = `${BASE}/buscar/${encodeURIComponent(query)}/`;
        const res = await fetch(url);
        if (!res.ok) {
            console.error(`[JKAnime] Error en búsqueda: ${res.status} ${res.statusText}`);
            return [];
        }

        const html = await res.text();
        const $ = cheerio.load(html);

        const results = [];

        $(".anime__item").each((i, el) => {
            const $el = $(el);
            const anchor = $el.find(".anime__item__text a");
            const title = anchor.text().trim();
            const link = anchor.attr("href");
            const image = $el.find("img").attr("src");

            if (!link || !title) return;

            const id = cleanIdFromUrl(link);

            results.push({
                id,
                title,
                image
            });
        });

        return results;
    },

    // -------------------------
    // 2) INFO DEL ANIME
    // -------------------------
    /**
     * @param {string} id
     * @returns {Promise<{id:string,title:string,description?:string,image?:string}>}
     */
    getAnimeInfo: async (id) => {
        const url = `${BASE}/${id}/`;
        const res = await fetch(url);
        if (!res.ok) {
            console.error(`[JKAnime] Error obteniendo info de anime ${id}: ${res.status} ${res.statusText}`);
            return { id, title: id };
        }

        const html = await res.text();
        const $ = cheerio.load(html);

        const title = $(".anime__details__title").text().trim() || id;
        const description = $(".anime__details__text p").first().text().trim();
        const image = $(".anime__details__pic img").attr("src");

        return { id, title, description, image };
    },

    // -------------------------
    // 3) LISTA DE EPISODIOS
    // -------------------------
    /**
     * @param {string} id
     * @returns {Promise<Array<{id:string,number:number,title:string}>>}
     */
    getEpisodes: async (id) => {
        const url = `${BASE}/${id}/`;
        const res = await fetch(url);
        if (!res.ok) {
            console.error(`[JKAnime] Error obteniendo episodios de ${id}: ${res.status} ${res.statusText}`);
            return [];
        }

        const html = await res.text();
        const $ = cheerio.load(html);

        const episodes = [];

        // Selector aproximado; puede ajustarse según el HTML real
        $(".episode_list a, .episodios a").each((i, el) => {
            const $el = $(el);
            const link = $el.attr("href");
            const text = $el.text().trim();

            if (!link) return;

            const epId = cleanIdFromUrl(link);

            // Intentar extraer número de episodio
            const numMatch = text.match(/\d+/);
            const number = numMatch ? parseInt(numMatch[0], 10) : i + 1;

            episodes.push({
                id: epId,
                number,
                title: `Episodio ${number}`
            });
        });

        // Ordenar por número por seguridad
        episodes.sort((a, b) => a.number - b.number);

        return episodes;
    },

    // -------------------------
    // 4) FUENTES (STREAM + DESCARGA)
    // -------------------------
    /**
     * @param {string} episodeId
     * @returns {Promise<Array<any>>}
     */
    getSources: async (episodeId) => {
        const url = `${BASE}/${episodeId}/`;
        const res = await fetch(url);
        if (!res.ok) {
            console.error(`[JKAnime] Error obteniendo fuentes de ${episodeId}: ${res.status} ${res.statusText}`);
            return [];
        }

        const html = await res.text();
        const $ = cheerio.load(html);

        const sources = [];

        // 1) Intentar obtener el iframe del reproductor
        const iframe = $("iframe").first().attr("src");
        if (iframe) {
            sources.push({
                url: iframe,
                type: "iframe",
                quality: "default",
                note: "Reproductor embebido desde JKanime"
            });
        }

        // 2) Buscar enlaces de descarga (MediaFire, Mega, otros mirrors)
        const downloadLinks = [];

        $("a").each((i, el) => {
            const href = $(el).attr("href");
            if (!href) return;

            const lower = href.toLowerCase();

            if (lower.includes("mediafire.com")) {
                downloadLinks.push({
                    url: href,
                    host: "mediafire",
                    quality: "unknown"
                });
            } else if (lower.includes("mega.nz")) {
                downloadLinks.push({
                    url: href,
                    host: "mega",
                    quality: "unknown"
                });
            } else if (
                lower.includes("zippyshare") ||
                lower.includes("gofile") ||
                lower.includes("1fichier") ||
                lower.includes("anonfiles")
            ) {
                downloadLinks.push({
                    url: href,
                    host: "mirror",
                    quality: "unknown"
                });
            }
        });

        for (const dl of downloadLinks) {
            sources.push({
                url: dl.url,
                type: "download",
                host: dl.host,
                quality: dl.quality,
                note: "Enlace externo de descarga (no resuelto por la extensión)"
            });
        }

        // Si no hay nada, devolvemos array vacío
        return sources;
    }
};