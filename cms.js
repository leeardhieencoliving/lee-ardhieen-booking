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

        if (heroUrl) {
            const hero = document.querySelector(".hero");

            if (hero) {
                hero.style.backgroundImage =
                    `url(${JSON.stringify(heroUrl)})`;
            }
        }

        // Foto katalog
        const { data: gallery, error: galleryError } =
            await cmsClient
                .from("website_gallery")
                .select("*")
                .eq("property_id", CMS_PROPERTY)
                .eq("is_active", true)
                .order("sort_order", { ascending: true });

        if (galleryError) throw galleryError;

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
