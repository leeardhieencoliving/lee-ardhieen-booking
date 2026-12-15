
const WA_NUMBER = '6289526176668';

const SUPABASE_URL =
  'https://gwhqlrspoeiqcchoircr.supabase.co';

const PUBLIC_KEY =
  'sb_publishable_47HJSzXr9szUYnj1fOepLw_QuRYlYyV';

const PROPERTY_ID =
  'ea025b07-3689-4c3f-99f2-3e93d45c0b2a';

const SITE_KEY =
  '0x4AAAAAAGtr0N-W-Ctm6VzS';

const bookingClient = window.supabase.createClient(
  SUPABASE_URL,
  PUBLIC_KEY
);

const $ = id => document.getElementById(id);

let packages = {};
let captchaToken = '';
let widgetId = null;
let submitting = false;
let submitted = false;
let currentQuote = null;
let quoteRequestId = 0;
let quoteLoading = false;

const form = $('bookingForm');
const submitButton = form.querySelector(
  'button[type="submit"]'
);

const money = value =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(value);

const dateFmt = date =>
  new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  }).format(date) + ' WIB';

const localDate = new Date(
  Date.now() + 7 * 3600000
).toISOString().slice(0, 10);

$('checkinDate').min = localDate;
$('quickDate').min = localDate;

const priceBox = document.createElement('div');

priceBox.style.padding = '16px';
priceBox.style.margin = '12px 0';
priceBox.style.border = '1px solid #C6A76B';
priceBox.style.borderRadius = '10px';

const priceLabel = document.createElement('small');
priceLabel.textContent = 'TOTAL HARGA';

const priceValue = document.createElement('h2');
priceValue.style.color = '#C6A76B';
priceValue.style.margin = '8px 0';
priceValue.textContent = '—';

priceBox.append(priceLabel, priceValue);

$('sumNotice').before(priceBox);

const captchaBox = document.createElement('div');
captchaBox.id = 'bookingCaptcha';
captchaBox.style.margin = '16px 0';

submitButton.before(captchaBox);

const notice = document.createElement('p');
notice.style.whiteSpace = 'pre-line';
notice.style.marginTop = '12px';
notice.setAttribute('role', 'status');

submitButton.after(notice);

submitButton.textContent = 'Ajukan Reservasi';
submitButton.disabled = true;

function showNotice(message, success = false) {
  notice.textContent = message;
  notice.style.color = success
    ? '#249B65'
    : '#B45309';
}

async function loadPricing() {
  const { data, error } = await bookingClient
    .from('pricing')
    .select('id,code,name,price,duration_hours,booking_mode')
    .eq('property_id', PROPERTY_ID)
    .eq('is_active', true)
    .order('sort_order');

  if (error) {
    showNotice(
      'Harga gagal dimuat. Silakan muat ulang halaman.'
    );
    return;
  }

  packages = Object.fromEntries(
    data.map(item => [item.code, item])
  );

  ['bookingPackage', 'quickPackage'].forEach(id => {
    Array.from($(id).options).forEach(option => {
      if (!option.value) return;

      const item = packages[option.value];

      option.disabled = !item;

      if (item) {
        option.textContent = item.name;
      }
    });
  });

  updateSummary();
}

function getTimes() {
  const key = $('bookingPackage').value;
  const date = $('checkinDate').value;
  const time = $('checkinTime').value;

  const p = packages[key];

  if (!p || !date || !time) return null;

  const start = new Date(
    `${date}T${time}:00+07:00`
  );

  if (!Number.isFinite(start.getTime())) {
    return { error: 'Tanggal tidak valid.' };
  }

  if (start.getTime() <= Date.now()) {
    return {
      error: 'Waktu check-in harus setelah waktu sekarang.'
    };
  }

  let end;

  if (key === 'overnight') {

    if (time > '02:00' && time < '14:00') {
      return {
        error: 'Check-in per malam hanya pukul 14.00–02.00 WIB.'
      };
    }

    end = new Date(
      `${date}T12:00:00+07:00`
    );

    if (time >= '14:00') {
      end = new Date(
        end.getTime() + 86400000
      );
    }

  } else {

    const hours = Number(p.duration_hours);

    if (!Number.isFinite(hours) || hours <= 0) {
      return {
        error: 'Durasi paket tidak valid.'
      };
    }

    end = new Date(
      start.getTime() + hours * 3600000
    );
  }

  return { start, end, p };
}

 async function updateSummary() {

  const requestId = ++quoteRequestId;
  const result = getTimes();
  const key = $('bookingPackage').value;
  const p = packages[key];

  currentQuote = null;
  quoteLoading = false;
  submitButton.disabled = true;

  $('sumPackage').textContent =
    p?.name || 'Belum dipilih';

  priceValue.textContent = '—';

  $('sumCheckin').textContent =
    result && !result.error
      ? dateFmt(result.start)
      : 'Belum valid';

  $('sumCheckout').textContent =
    result && !result.error
      ? dateFmt(result.end)
      : 'Menunggu jadwal valid';

  if (submitted || submitting) return;

  if (!result || result.error) {

    $('sumNotice').textContent =
      result?.error ||
      'Pilih paket, tanggal dan jam check-in.';

    return;
  }

  quoteLoading = true;

  priceValue.textContent = 'Memeriksa...';

  $('sumNotice').textContent =
    'Memeriksa harga dan jadwal pemesanan...';

  try {

    const { data, error } =
      await bookingClient.rpc(
        'get_website_quote',
        {
          p_pricing_id: result.p.id,
          p_check_in: result.start.toISOString()
        }
      );

    if (requestId !== quoteRequestId) return;

    if (error) throw error;

    if (!data || data.available !== true) {

      priceValue.textContent = 'Tidak tersedia';

      $('sumNotice').textContent =
        data?.message ||
        'Paket tidak tersedia pada jadwal ini.';

      return;
    }

    const total = Number(data.total_price);

    if (!Number.isFinite(total) || total <= 0) {
      throw new Error('Harga tidak valid');
    }

    currentQuote = data;

    priceValue.textContent = money(total);

    $('sumCheckin').textContent =
      dateFmt(new Date(data.check_in));

    $('sumCheckout').textContent =
      dateFmt(new Date(data.check_out));

    $('sumNotice').textContent =
      'Tarif sesuai jadwal pilihan Anda. ' +
      'Ketersediaan kamar diperiksa saat reservasi diajukan.';

  } catch (error) {

    if (requestId !== quoteRequestId) return;

    currentQuote = null;

    priceValue.textContent = '—';

    $('sumNotice').textContent =
      'Harga gagal dimuat. Silakan pilih ulang jadwal.';

  } finally {

    if (requestId === quoteRequestId) {

      quoteLoading = false;

      submitButton.disabled =
        submitting ||
        submitted ||
        !currentQuote ||
        !captchaToken;

    }
  }
} 

function initCaptcha(attempt = 0) {

  if (!window.turnstile) {

    if (attempt >= 60) {
      showNotice(
        'Verifikasi keamanan gagal dimuat. Muat ulang halaman.'
      );
      return;
    }

    setTimeout(
      () => initCaptcha(attempt + 1),
      500
    );

    return;
  }

  if (widgetId !== null) return;

  widgetId = window.turnstile.render(
    captchaBox,
    {
      sitekey: SITE_KEY,
      action: 'booking',
      theme: 'auto',

      callback: token => {
        captchaToken = token;
        updateSummary();
      },

      'expired-callback': () => {
        captchaToken = '';
        updateSummary();
      },

      'error-callback': () => {
        captchaToken = '';
        showNotice(
          'Verifikasi keamanan gagal. Silakan ulangi.'
        );
        updateSummary();
      }
    }
  );
}

[
  'bookingPackage',
  'checkinDate',
  'checkinTime'
].forEach(id => {
  $(id).addEventListener(
    'change',
    updateSummary
  );
});

$('quickSearch').addEventListener('click', () => {

  $('bookingPackage').value =
    $('quickPackage').value;

  $('checkinDate').value =
    $('quickDate').value;

  $('checkinTime').value =
    $('quickTime').value;

  $('guestCount').value =
    $('quickGuests').value;

  updateSummary();

  $('reservasi').scrollIntoView({
    behavior: 'smooth'
  });
});

form.addEventListener('submit', async e => {

  e.preventDefault();

  if (submitting || submitted) return;

  const result = getTimes();

  if (!result || result.error) {
    showNotice(
      result?.error ||
      'Lengkapi jadwal reservasi.'
    );
    return;
  }

  if (!captchaToken) {
    showNotice(
      'Selesaikan verifikasi keamanan.'
    );
    return;
  }
  if (
    quoteLoading ||
    !currentQuote ||
    currentQuote.pricing_id !== result.p.id ||
    Date.parse(currentQuote.check_in) !==
      result.start.getTime()
  ) {
    showNotice(
      'Harga belum terverifikasi. Silakan periksa kembali jadwal.'
    );
    updateSummary();
    return;
  }

  const expectedPrice =
    Number(currentQuote.total_price);
  const name = $('guestName').value.trim();

  const phone = $('guestPhone').value
    .trim()
    .replace(/[\s()-]/g, '');

  const guests = parseInt(
    $('guestCount').value,
    10
  );

  const room = $('roomPreference').value;
  const guestNotes = $('guestNotes').value.trim();

  const notes = [
    room ? `Preferensi kamar: ${room}` : '',
    guestNotes
  ].filter(Boolean).join('\n');

  if (
    name.length < 2 ||
    name.length > 100 ||
    !/^\+?[0-9]{8,15}$/.test(phone) ||
    !Number.isInteger(guests) ||
    guests < 1 ||
    guests > 3 ||
    notes.length > 500
  ) {
    showNotice(
      'Periksa kembali nama, nomor WhatsApp, jumlah tamu maksimal 3 orang, dan catatan.'
    );
    return;
  }

  submitting = true;
  submitButton.disabled = true;
  submitButton.textContent = 'Memproses...';

  try {
    const { data: sessionData } =
  await bookingClient.auth.getSession();

const accessToken =
  sessionData.session?.access_token;

    const response = await fetch(
      `${SUPABASE_URL}/functions/v1/public-booking`,
      {
        method: 'POST',
headers: {
  'Content-Type': 'application/json',
  apikey: PUBLIC_KEY,
  ...(accessToken
    ? { Authorization: `Bearer ${accessToken}` }
    : {})
},

        body: JSON.stringify({
          guest_name: name,
          guest_phone: phone,
          guest_count: guests,
          pricing_id: result.p.id,
          check_in: result.start.toISOString(),
          expected_price: expectedPrice,
          notes: notes,
          turnstile_token: captchaToken
        })
      }
    );

    const data = await response.json();

    if (response.status >= 500) {
      throw new Error('Status belum pasti');
    }

    if (!response.ok || !data.success) {
      showNotice(
        data.message ||
        'Reservasi gagal diproses.'
      );
      return;
    }

    submitted = true;

    showNotice(
      'RESERVASI BERHASIL DIAJUKAN\n\n' +
      'Kode Booking: ' + data.booking_code + '\n' +
      'Status: Menunggu persetujuan admin.\n' +
      'Simpan kode booking Anda.',
      true
    );

    submitButton.textContent =
      'Reservasi Diajukan';

    const contact = document.createElement('a');

    contact.href =
      `https://wa.me/${WA_NUMBER}?text=` +
      encodeURIComponent(
        'Halo, saya ingin mengonfirmasi reservasi ' +
        data.booking_code
      );

    contact.target = '_blank';
    contact.rel = 'noopener noreferrer';
    contact.textContent = 'Hubungi Admin via WhatsApp';
    contact.style.display = 'block';
    contact.style.marginTop = '12px';

    notice.after(contact);

  } catch {

    submitted = true;

    showNotice(
      'Status reservasi belum dapat dipastikan. ' +
      'Hubungi admin sebelum mengajukan ulang.'
    );

    submitButton.textContent =
      'Periksa Status Reservasi';

  } finally {

    submitting = false;
    captchaToken = '';

    if (!submitted) {

      submitButton.textContent =
        'Ajukan Reservasi';

      if (widgetId !== null) {
        window.turnstile.reset(widgetId);
      }
    }

    updateSummary();
  }
});

$('navToggle').addEventListener('click', () => {

  const open = $('mainNav')
    .classList.toggle('open');

  $('navToggle').setAttribute(
    'aria-expanded',
    String(open)
  );
});

document.querySelectorAll('#mainNav a')
  .forEach(a => {

    a.addEventListener('click', () => {

      $('mainNav').classList.remove('open');

      $('navToggle').setAttribute(
        'aria-expanded',
        'false'
      );
    });
  });
async function initOwnerTest() {

  const params = new URLSearchParams(
    window.location.search
  );

  if (params.get('owner_test') !== '1') return;

  const email = prompt('Email akun Owner:');
  if (!email) return;

  const password = prompt('Password akun Owner:');
  if (!password) return;

  const { error } =
    await bookingClient.auth.signInWithPassword({
      email: email.trim(),
      password: password
    });

  if (error) {
    alert('Login Owner gagal.');
    return;
  }

  const { data, error: roleError } =
    await bookingClient.rpc('is_website_owner');

  if (roleError || data !== true) {
    await bookingClient.auth.signOut({
      scope: 'local'
    });
    alert('Akses khusus Owner.');
    return;
  }

  alert('Login Owner berhasil.');

  updateSummary();

}
bookingClient.auth.onAuthStateChange(() => {
  setTimeout(() => {
    updateSummary();
  }, 0);
});
loadPricing();
initCaptcha();
updateSummary();
initOwnerTest();
/* WEBSITE GALLERY INTEGRATION */

async function loadPublicWebsiteGallery() {
  const firstTile = document.querySelector(
    ".gallery-tile"
  );

  if (!firstTile) return;

  const gallery = firstTile.parentElement;

  try {
    const { data, error } = await bookingClient
      .from("website_gallery")
      .select("id,title,image_url,category,room_id,is_cover")
      .eq("property_id", PROPERTY_ID)
      .eq("is_active", true)
      .order("is_cover", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) throw error;

    if (!data || data.length === 0) return;

    const fragment = document.createDocumentFragment();

    data.forEach(photo => {
      const tile = document.createElement("div");
      tile.className = "gallery-tile";

      const image = document.createElement("img");
      image.src = photo.image_url;
      image.alt = photo.title || "Lee Ardhieen";
      image.loading = "lazy";

      Object.assign(image.style, {
        width: "100%",
        height: "100%",
        objectFit: "cover",
        position: "absolute",
        inset: "0"
      });

      tile.style.position = "relative";
      tile.style.overflow = "hidden";
      tile.style.minHeight = "220px";
      tile.style.backgroundImage = "none";
      tile.style.cursor = "pointer";

      const caption = document.createElement("span");
      caption.textContent = photo.title || "Room Gallery";
      caption.style.zIndex = "2";
      caption.style.position = "absolute";
      caption.style.bottom = "0";
      caption.style.left = "0";
      caption.style.right = "0";
      caption.style.padding = "16px";
      caption.style.background =
        "linear-gradient(transparent,rgba(0,0,0,.75))";

      tile.appendChild(image);
      tile.appendChild(caption);

      tile.addEventListener("click", () => {
        window.open(
          photo.image_url,
          "_blank",
          "noopener,noreferrer"
        );
      });

      fragment.appendChild(tile);
    });

    gallery.replaceChildren(fragment);

    document.querySelectorAll("p, small").forEach(el => {
      if (el.textContent.trim().startsWith(
        "Foto galeri saat ini bersifat ilustratif"
      )) {
        el.textContent =
          "Galeri foto Lee Ardhieen Urban Residence.";
      }
    });

  } catch (error) {
    console.error("Gallery error:", error);
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    loadPublicWebsiteGallery
  );
} else {
  loadPublicWebsiteGallery();
}
