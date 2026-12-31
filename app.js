
const SUPABASE_URL =
  'https://gwhqlrspoeiqcchoircr.supabase.co';

const PUBLIC_KEY =
  'sb_publishable_47HJSzXr9szUYnj1fOepLw_QuRYlYyV';

const PROPERTY_ID =
  'ea025b07-3689-4c3f-99f2-3e93d45c0b2a';

const TURNSTILE_SITE_KEY =
  '0x4AAAAAAGtr0N-W-Ctm6VzS';

const bookingClient = window.supabase.createClient(
  SUPABASE_URL,
  PUBLIC_KEY
);

const $ = id => document.getElementById(id);

const packageSelect = $('package');
const dateInput = $('date');
const timeInput = $('time');
const bookingForm = $('bookingForm');
const submitButton = bookingForm.querySelector(
  'button[type="submit"]'
);

const packageNames = {
  transit_3h: 'Transit 3 Jam',
  transit_4h: 'Transit 4 Jam',
  transit_6h: 'Transit 6 Jam',
  transit_8h: 'Transit 8 Jam',
  transit_10h: 'Transit 10 Jam',
  overnight: 'Per Malam',
  '24h': 'Paket 24 Jam'
};

const labels = {
  '3 Jam': 'transit_3h',
  '4 Jam': 'transit_4h',
  '6 Jam': 'transit_6h',
  '8 Jam': 'transit_8h',
  '10 Jam': 'transit_10h',
  'Per Malam': 'overnight',
  '24 Jam': '24h'
};

let pricingData = {};
let captchaToken = '';
let widgetId = null;
let submitting = false;
let submitted = false;

const money = amount =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(amount);

const fmt = date =>
  new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  }).format(date) + ' WIB';

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date());

dateInput.min = today;

const priceRow = document.createElement('div');
const priceLabel = document.createElement('span');
priceLabel.textContent = 'Total Harga';

const priceValue = document.createElement('b');
priceValue.textContent = '—';

priceRow.append(priceLabel, priceValue);

$('bookingSummary').insertBefore(
  priceRow,
  $('summaryNote')
);

const captchaBox = document.createElement('div');
captchaBox.id = 'bookingCaptcha';
captchaBox.style.margin = '16px 0';

submitButton.before(captchaBox);

const notice = document.createElement('p');
notice.setAttribute('role', 'status');
notice.style.marginTop = '12px';
notice.style.whiteSpace = 'pre-line';

submitButton.after(notice);

submitButton.textContent = 'Ajukan & Lanjut ke WhatsApp';
submitButton.disabled = true;

function setNotice(message, success = false) {
  notice.textContent = message;
  notice.style.color = success ? '#249B65' : '#B45309';
}

function getSchedule() {
  const pkg = packageSelect.value;
  const date = dateInput.value;
  const time = timeInput.value;
  const pricing = pricingData[pkg];

  if (!pricing || !date || !time) return null;

  const start = new Date(`${date}T${time}:00+07:00`);

  if (!Number.isFinite(start.getTime())) return null;

  let end;

  if (pkg === 'overnight') {
    if (time < '14:00' && time > '02:00') {
      return null;
    }

    end = new Date(`${date}T12:00:00+07:00`);

    if (time >= '14:00') {
      end = new Date(end.getTime() + 86400000);
    }

  } else {
    const hours = Number(pricing.duration_hours);

    if (!Number.isFinite(hours) || hours <= 0) {
      return null;
    }

    end = new Date(start.getTime() + hours * 3600000);
  }

  return { start, end, pricing };
}

function updateSummary() {
  const pkg = packageSelect.value;
  const pricing = pricingData[pkg];
  const schedule = getSchedule();

  $('summaryPackage').textContent =
    packageNames[pkg] || 'Belum dipilih';

  priceValue.textContent = pricing
    ? money(pricing.price)
    : '—';

  $('summaryCheckin').textContent = schedule
    ? fmt(schedule.start)
    : 'Belum valid';

  $('summaryCheckout').textContent = schedule
    ? fmt(schedule.end)
    : 'Menunggu jadwal valid';

  if (
    pkg === 'overnight' &&
    timeInput.value > '02:00' &&
    timeInput.value < '14:00'
  ) {
    $('summaryNote').textContent =
      'Check-in per malam hanya pukul 14.00–02.00 WIB.';
  } else {
    $('summaryNote').textContent =
      'Ketersediaan unit dan harga final diperiksa saat reservasi diajukan.';
  }

  submitButton.disabled =
    submitting ||
    submitted ||
    !schedule ||
    schedule.start.getTime() <= Date.now() ||
    !captchaToken;
}

async function loadPricing() {
  const { data, error } = await bookingClient
    .from('pricing')
    .select('id,code,name,price,duration_hours')
    .eq('property_id', PROPERTY_ID)
    .eq('is_active', true)
    .order('sort_order');

  if (error) {
    setNotice('Harga gagal dimuat. Silakan muat ulang halaman.');
    return;
  }

  pricingData = Object.fromEntries(
    data.map(item => [item.code, item])
  );

  Array.from(packageSelect.options).forEach(option => {
    if (!option.value) return;

    const item = pricingData[option.value];

    option.disabled = !item;

    option.textContent = item
      ? `${item.name} — ${money(item.price)}`
      : `${packageNames[option.value]} — Tidak tersedia`;
  });

  document.querySelectorAll('.package').forEach(card => {
    const code = labels[card.dataset.package];
    const item = pricingData[code];

    let price = card.querySelector('.live-price');

    if (!price) {
      price = document.createElement('span');
      price.className = 'live-price';
      price.style.display = 'block';
      price.style.marginTop = '8px';
      card.appendChild(price);
    }

    price.textContent = item
      ? money(item.price)
      : 'Tidak tersedia';

    card.disabled = !item;
  });

  updateSummary();
}

function initTurnstile() {
  if (!window.turnstile) {
    setTimeout(initTurnstile, 500);
    return;
  }

  if (widgetId !== null) return;

  widgetId = window.turnstile.render(captchaBox, {
    sitekey: TURNSTILE_SITE_KEY,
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
      setNotice('Verifikasi keamanan gagal. Muat ulang halaman.');
      updateSummary();
    }
  });
}

document.querySelectorAll('.package').forEach(card => {
  card.addEventListener('click', () => {
    const code = labels[card.dataset.package];

    if (!pricingData[code]) return;

    document.querySelectorAll('.package').forEach(item => {
      item.classList.remove('selected');
    });

    card.classList.add('selected');
    packageSelect.value = code;

    updateSummary();

    $('booking').scrollIntoView({
      behavior: 'smooth'
    });
  });
});

[packageSelect, dateInput, timeInput].forEach(element => {
  element.addEventListener('change', updateSummary);
});

document.querySelector('.menu')?.addEventListener(
  'click',
  () => {
    document.querySelector('nav')
      ?.classList.toggle('mobile-open');
  }
);

bookingForm.addEventListener('submit', async event => {
  event.preventDefault();

  if (submitting || submitted) return;

  const schedule = getSchedule();

  if (!schedule || schedule.start.getTime() <= Date.now()) {
    setNotice('Periksa kembali tanggal dan jam check-in.');
    return;
  }

  if (!captchaToken) {
    setNotice('Selesaikan verifikasi keamanan terlebih dahulu.');
    return;
  }

  const name = $('name').value.trim();
  const phone = $('phone').value
    .trim()
    .replace(/[\s()-]/g, '');

  const guestCount = parseInt($('guests').value, 10);
  const notes = $('notes').value.trim();

  if (
    name.length < 2 ||
    name.length > 100 ||
    !/^\+?[0-9]{8,15}$/.test(phone) ||
    !Number.isInteger(guestCount) ||
    guestCount < 1 ||
    guestCount > 3 ||
    notes.length > 500
  ) {
    setNotice('Periksa kembali data nama, WhatsApp, jumlah tamu, dan catatan.');
    return;
  }

  submitting = true;
  submitButton.disabled = true;
  submitButton.textContent = 'Memproses reservasi...';

  try {
    const response = await fetch(
      `${SUPABASE_URL}/functions/v1/public-booking`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: PUBLIC_KEY
        },
        body: JSON.stringify({
          guest_name: name,
          guest_phone: phone,
          guest_count: guestCount,
          pricing_id: schedule.pricing.id,
          check_in: schedule.start.toISOString(),
          notes,
          turnstile_token: captchaToken
        })
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      setNotice(
        result.message || 'Reservasi gagal diproses.'
      );
      return;
    }

    submitted = true;

    setNotice(
      'FORM RESERVASI TERCATAT\n\n' +
      'Kode booking: ' + result.booking_code + '\n' +
      'Reservasi belum sah sebelum dikonfirmasi admin melalui WhatsApp.\n' +
      'Anda akan diarahkan ke WhatsApp. Tekan Kirim untuk menghubungi admin. Jika tidak terbuka, klik tombol di bawah.',
      true
    );

    submitButton.textContent = 'Form Reservasi Tercatat';
    submitButton.hidden = true;

    const waMessage = [
      '*FORM RESERVASI LEE ARDHIEEN*',
      '',
      'Halo kak, saya ingin mengonfirmasi reservasi berikut:',
      'Kode Booking: ' + result.booking_code,
      'Nama: ' + name,
      'No. WhatsApp: ' + phone,
      'Paket: ' + schedule.pricing.name,
      'Jumlah Tamu: ' + guestCount,
      'Check-in: ' + fmt(schedule.start),
      'Estimasi check-out: ' + fmt(schedule.end),
      'Catatan: ' + (notes || '-'),
      '',
      'Mohon konfirmasi ketersediaan dan instruksi pembayaran. Terima kasih.'
    ].join('\n');

    const waButton = document.createElement('a');
    waButton.href = 'https://wa.me/6289526176668?text=' +
      encodeURIComponent(waMessage);
    waButton.target = '_blank';
    waButton.rel = 'noopener noreferrer';
    waButton.textContent = 'Buka WhatsApp & Kirim Reservasi';
    waButton.className = 'booking-whatsapp-btn';
    notice.insertAdjacentElement('afterend', waButton);

    // Same-tab HTTPS navigation works without opening an async popup.
    // The manual link stays available if the device does not open WhatsApp.
    try {
      window.location.assign(waButton.href);
    } catch {
      waButton.focus();
    }

  } catch {
    setNotice(
      'Status reservasi belum dapat dipastikan. ' +
      'Hubungi admin sebelum mengajukan ulang.'
    );

    submitted = true;
    submitButton.textContent = 'Periksa Status Reservasi';

  } finally {
    submitting = false;
    captchaToken = '';

    if (widgetId !== null && !submitted) {
      window.turnstile.reset(widgetId);
    }

    if (!submitted) {
      submitButton.textContent = 'Ajukan & Lanjut ke WhatsApp';
    }

    updateSummary();
  }
});

loadPricing();
initTurnstile();
updateSummary();
