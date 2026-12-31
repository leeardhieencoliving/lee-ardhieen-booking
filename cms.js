const CMS_URL = "https://gwhqlrspoeiqcchoircr.supabase.co";

const CMS_KEY = "sb_publishable_47HJSzXr9szUYnj1fOepLw_QuRYlYyV";

const CMS_PROPERTY = "ea025b07-3689-4c3f-99f2-3e93d45c0b2a";

const cmsClient = window.supabase.createClient(
    CMS_URL,
    CMS_KEY
);

function setCmsText(selector, value) {
    if (!value) return;

    document.querySelectorAll(selector).forEach(el => {
        el.textContent = value;
    });
}

function safeImageUrl(value) {
    try {
        const url = new URL(value);

        if (url.protocol !== "https:") return null;

        return url.href;
    } catch {
        return null;
    }
}

// Keep the existing hero visible until a valid replacement has actually loaded.
function preloadHeroImage(url) {
    if (!url) return Promise.resolve(false);
    return new Promise(resolve => {
        const image = new Image();
        let finished = false;
        let timeout;
        const finish = ok => {
            if (finished) return;
            finished = true;
            clearTimeout(timeout);
            image.onload = image.onerror = null;
            resolve(ok);
        };
        image.onload = () => finish(image.naturalWidth > 0);
        image.onerror = () => finish(false);
        timeout = setTimeout(() => finish(false), 20000);
        image.src = url;
    });
}

function showHeroImage(hero, url) {
    hero.style.backgroundImage = `url(${JSON.stringify(url)})`;
}

async function setupHeroSlides(hero, heroUrl, heroReady, gallery) {
    if (!hero) return;
    const urls = [];
    if (await heroReady) urls.push(heroUrl);
    // Only use images explicitly published in this property's CMS.
    const candidates = [...new Set((gallery || []).map(photo => safeImageUrl(photo.image_url)).filter(url => url && url !== heroUrl))].slice(0, 3);
    for (const url of candidates) {
        if (urls.length >= 3) break;
        if (await preloadHeroImage(url)) {
            urls.push(url);
            if (urls.length === 1) showHeroImage(hero, url);
        }
    }
    if (!urls.length) return;
    const note = hero.querySelector(".hero-note");
    const count = hero.querySelector(".hero-count");
    const next = hero.querySelector(".hero-next");
    const pause = hero.querySelector(".hero-pause");
    if (!note || !count || !next || !pause) return;
    let index = 0;
    let timer;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let paused = prefersReducedMotion.matches;
    const pad = value => String(value).padStart(2, "0");
    function render() {
        showHeroImage(hero, urls[index]);
        count.textContent = pad(index + 1) + " / " + pad(urls.length);
    }
    function advance() {
        index = (index + 1) % urls.length;
        render();
    }
    function schedule() {
        clearInterval(timer);
        if (!paused && !document.hidden && urls.length > 1) timer = setInterval(advance, 8000);
    }
    function syncPause() {
        pause.textContent = paused ? "Putar" : "Jeda";
        schedule();
    }
    note.hidden = false;
    next.hidden = pause.hidden = urls.length < 2;
    render();
    if (urls.length > 1) {
        next.addEventListener("click", () => { advance(); schedule(); });
        pause.addEventListener("click", () => { paused = !paused; syncPause(); });
        document.addEventListener("visibilitychange", schedule);
        const onMotionChange = event => { if (event.matches) { paused = true; syncPause(); } };
        if (prefersReducedMotion.addEventListener) prefersReducedMotion.addEventListener("change", onMotionChange);
        else if (prefersReducedMotion.addListener) prefersReducedMotion.addListener(onMotionChange);
        syncPause();
    }
}

async function loadWebsiteCMS() {
    try {
        const { data, error } = await cmsClient
            .from("website_settings")
            .select("*")
            .eq("property_id", CMS_PROPERTY)
            .single();

        if (error) throw error;

        // Nama brand
        setCmsText(".brand b", data.brand_name);
        setCmsText(".brand small", data.brand_subtitle);

        // Judul dan deskripsi
        setCmsText(".hero h1", data.hero_title);
        setCmsText(".hero-desc", data.hero_description);

        // Tombol booking
        setCmsText(".nav-cta", data.booking_button_text);

        // Footer
        setCmsText(
            "footer > span:last-child",
            data.footer_text
        );

        // WhatsApp
        setCmsText(
            ".contact-line b",
            data.whatsapp_number
        );

        // Judul browser
        document.title =
            data.brand_name + " | " +
            (data.brand_subtitle || "");

        // Logo website
        const logoUrl = safeImageUrl(data.logo_url);

        if (logoUrl) {
            document.querySelectorAll(".brand-mark")
                .forEach(el => {
                    const img = document.createElement("img");

                    img.src = logoUrl;
                    img.alt = data.brand_name || "Logo";
                    img.style.width = "100%";
                    img.style.height = "100%";
                    img.style.objectFit = "contain";

                    el.replaceChildren(img);
                });
        }

        // Foto banner
        const heroUrl = safeImageUrl(data.hero_image_url);

        const hero = document.querySelector(".hero");
        const heroReady = preloadHeroImage(heroUrl).then(loaded => {
            if (loaded && hero) showHeroImage(hero, heroUrl);
            return loaded;
        });

        // Foto katalog
        const { data: gallery, error: galleryError } =
            await cmsClient
                .from("website_gallery")
                .select("*")
                .eq("property_id", CMS_PROPERTY)
                .eq("is_active", true)
                .order("sort_order", { ascending: true });

        // A gallery failure must never prevent the primary hero photo from rendering.
        if (galleryError) console.warn("Gallery unavailable:", galleryError.message);
        setupHeroSlides(hero, heroUrl, heroReady, galleryError ? [] : gallery).catch(error => console.warn("Hero slideshow unavailable:", error.message));

        if (gallery && gallery.length > 0) {
            const section = document.createElement("section");

            section.id = "cms-gallery";
            section.style.padding = "48px 6%";

            const title = document.createElement("h2");
            title.textContent = "The Gallery";
            title.style.marginBottom = "24px";

            const grid = document.createElement("div");

            grid.style.display = "grid";
            grid.style.gridTemplateColumns =
                "repeat(auto-fit, minmax(220px, 1fr))";
            grid.style.gap = "16px";

            gallery.forEach(photo => {
                const url = safeImageUrl(photo.image_url);

                if (!url) return;

                const img = document.createElement("img");

                img.src = url;
                img.alt = photo.title || "Room Gallery";
                img.loading = "lazy";
                img.style.width = "100%";
                img.style.height = "240px";
                img.style.objectFit = "cover";
                img.style.borderRadius = "8px";

                grid.appendChild(img);
            });

            section.append(title, grid);

            const packages =
                document.getElementById("packages");

            if (packages) {
                packages.before(section);
            }
        }

        console.log("Website CMS connected");

    } catch (error) {
        console.error("CMS error:", error.message);
    }
}

document.addEventListener(
    "DOMContentLoaded",
    loadWebsiteCMS
);
