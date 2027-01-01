
const isTransitPackage = p => p?.booking_mode === 'transit';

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

async function loadWebsiteCMS() {
  try {
    const { data, error } = await bookingClient
      .from('website_settings')
      .select('logo_url, hero_image_url')
      .eq('property_id', PROPERTY_ID)
      .single();

    if (error) throw error;

    if (data.hero_image_url) {
      const hero = document.querySelector('.hero-photo');
      if (hero) {
        try {
          const url = new URL(data.hero_image_url);
          if (url.protocol === 'https:') {
            const image = new Image();
            image.onload = () => {
              if (image.naturalWidth > 0) hero.style.backgroundImage = `url(${JSON.stringify(url.href)})`;
            };
            image.src = url.href;
          }
        } catch { /* retain original background */ }
      }
    }

    if (data.logo_url) {
      document.querySelectorAll('.monogram').forEach(el => {
        const img = document.createElement('img');
        img.src = data.logo_url;
        img.alt = 'Lee Ardhieen';
        img.style.cssText =
          'width:48px;height:48px;object-fit:contain;';
        el.replaceChildren(img);
      });
    }
  } catch (error) {
    console.error('CMS:', error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', loadWebsiteCMS);
} else {
  loadWebsiteCMS();
}

const $ = id => document.getElementById(id);

let packages = {};
let captchaToken = '';
let captchaValidUntil = 0;
let widgetId = null;
let captchaInitTimer = null;
let captchaErrorCount = 0;
let captchaGeneration = 0;
let captchaWatchdogTimer = null;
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

const BREAKFAST_FEE = 100000;
const breakfastOption = $('breakfastOption');
const priceBreakdown = document.createElement('small');
priceBreakdown.className = 'price-breakdown';
priceBox.append(priceLabel, priceValue, priceBreakdown);
function displayBookingTotal() {
  const base = Number(currentQuote?.total_price);
  if (!Number.isFinite(base) || base <= 0) return;
  const fee = breakfastOption.checked ? BREAKFAST_FEE : 0;
  priceValue.textContent = money(base + fee);
  priceBreakdown.textContent = fee ? 'Kamar ' + money(base) + ' + Breakfast 2 pax ' + money(fee) : '';
}
breakfastOption.addEventListener('change', displayBookingTotal);

const availabilityBox = document.createElement('div');
availabilityBox.className = 'availability-box';
availabilityBox.hidden = true;
availabilityBox.setAttribute('role', 'status');
availabilityBox.setAttribute('aria-live', 'polite');
const availabilityLabel = document.createElement('span');
availabilityLabel.className = 'availability-label';
availabilityLabel.textContent = 'KETERSEDIAAN KAMAR';
const availabilityBadge = document.createElement('strong');
availabilityBadge.className = 'availability-badge';
const availabilityMessage = document.createElement('p');
availabilityMessage.className = 'availability-message';
availabilityBox.append(availabilityLabel,availabilityBadge,availabilityMessage);
$('sumNotice').before(availabilityBox);
$('sumNotice').before(priceBox);

function showAvailability(status, message) {
  const labels = { available: 'Tersedia', limited: 'Terbatas', full: 'Penuh', checking: 'Memeriksa jadwal', unknown: 'Perlu konfirmasi' };
  const safe = Object.hasOwn(labels,status) ? status : 'unknown';
  availabilityBox.dataset.state = safe;
  availabilityBadge.textContent = labels[safe];
  availabilityMessage.textContent = message || 'Konfirmasi akhir tetap dilakukan oleh admin.';
  availabilityBox.hidden = false;
}


const captchaBox = document.createElement('div');
captchaBox.id = 'bookingCaptcha';
captchaBox.style.margin = '16px 0';

const captchaWidget = document.createElement('div');
const captchaStatus = document.createElement('p');
captchaStatus.setAttribute('role', 'status');
captchaStatus.style.cssText = 'margin:8px 0;color:#B45309;font-size:.85rem';
captchaStatus.hidden = true;
const captchaActions = document.createElement('div');
captchaActions.style.cssText = 'display:none;align-items:center;gap:12px;flex-wrap:wrap;margin-top:8px';
const captchaRetry = document.createElement('button');
captchaRetry.type = 'button';
captchaRetry.textContent = 'Coba verifikasi lagi';
captchaRetry.style.cssText = 'font:inherit;font-size:.82rem;color:inherit;background:transparent;border:1px solid #b89b6b;border-radius:6px;padding:9px 12px;cursor:pointer';
const captchaHelp = document.createElement('a');
captchaHelp.href = 'https://wa.me/' + WA_NUMBER;
captchaHelp.target = '_blank';
captchaHelp.rel = 'noopener noreferrer';
captchaHelp.textContent = 'Kirim detail reservasi via WhatsApp';
captchaHelp.style.cssText = 'font-size:.82rem;text-decoration:underline;color:inherit';
captchaActions.append(captchaRetry, captchaHelp);
captchaBox.append(captchaWidget, captchaStatus, captchaActions);
submitButton.before(captchaBox);

function syncSubmitAvailability() {
  submitButton.disabled = submitting || submitted || quoteLoading ||
    !currentQuote || !captchaToken || Date.now() >= captchaValidUntil;
}

function setCaptchaState(message = '', canRetry = false) {
  captchaStatus.textContent = message;
  captchaStatus.hidden = !message;
  captchaActions.style.display = canRetry ? 'flex' : 'none';
}

function clearCaptchaToken() {
  captchaToken = '';
  captchaValidUntil = 0;
  syncSubmitAvailability();
}

function startCaptchaWatchdog() {
  clearTimeout(captchaWatchdogTimer);
  captchaWatchdogTimer = setTimeout(() => {
    if (!captchaToken && !submitted && !submitting) {
      setCaptchaState('Verifikasi membutuhkan waktu lebih lama. Coba ulangi atau hubungi admin.', true);
    }
  }, 20000);
}

function retryCaptcha(recreate = false) {
  if (submitting || submitted) return;
  clearCaptchaToken();
  captchaErrorCount = 0;
  setCaptchaState('Memuat ulang verifikasi keamanan…', true);
  startCaptchaWatchdog();
  if (window.turnstile && widgetId !== null) {
    try {
      if (!recreate) {
        window.turnstile.reset(widgetId);
        return;
      }
    } catch { /* rebuild widget if reset failed */ }
    ++captchaGeneration;
    try { window.turnstile.remove(widgetId); } catch {}
    widgetId = null;
    captchaWidget.replaceChildren();
  }
  if (!window.turnstile) {
    // A blocked or interrupted script load can be retried without losing form data.
    document.querySelector('script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]')?.remove();
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    document.head.append(script);
  }
  clearTimeout(captchaInitTimer);
  initCaptcha();
}
captchaRetry.addEventListener('click', () => retryCaptcha(true));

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



// This fallback sends a customer-reviewed message only. It does not create a
// reservation, issue a booking code, deduct inventory, or authorize payment.
function buildManualBookingMessage({ name, phone, guests, notes, result, breakfast, quotedTotal }) {
  const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const local = date => new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23'
  }).format(date) + ' WIB';
  return [
    '*PERMINTAAN RESERVASI MANUAL — LEE ARDHIEEN*',
    'Verifikasi keamanan website belum berhasil.',
    '',
    'Nama: ' + clean(name),
    'WhatsApp: ' + clean(phone),
    'Paket: ' + clean(result.p.name),
    'Check-in: ' + local(result.start),
    'Perkiraan check-out: ' + local(result.end),
    'Jumlah tamu: ' + guests + ' orang',
    'Breakfast: ' + (breakfast ? '2 pax (opsional)' : 'Tidak'),
    'Estimasi tarif: ' + (Number.isFinite(quotedTotal) && quotedTotal > 0 ? money(quotedTotal) : 'Mohon dicek admin'),
    ...(notes ? ['Catatan: ' + clean(notes)] : []),
    '',
    'Belum tercatat sebagai reservasi di sistem. Mohon cek ketersediaan, tarif final, dan konfirmasi melalui WhatsApp. Saya belum melakukan pembayaran.'
  ].join('\n');
}

captchaHelp.addEventListener('click', event => {
  event.preventDefault();
  if (submitted || submitting) return;
  const result = getTimes();
  if (!result || result.error) {
    showNotice(result?.error || 'Lengkapi paket, tanggal dan jam check-in terlebih dahulu.');
    $('bookingPackage').focus();
    return;
  }
  const name = $('guestName').value.trim();
  const phone = $('guestPhone').value.trim().replace(/[\s()-]/g, '');
  const guests = parseInt($('guestCount').value, 10);
  const notes = $('guestNotes').value.trim();
  if (name.length < 2 || name.length > 100 ||
      !/^\+?[0-9]{8,15}$/.test(phone) ||
      !Number.isInteger(guests) || guests < 1 || guests > 3 || notes.length > 500) {
    showNotice('Lengkapi nama, nomor WhatsApp, jumlah tamu, dan catatan yang valid sebelum mengirim.');
    if (name.length < 2 || name.length > 100) $('guestName').focus();
    else if (!/^\+?[0-9]{8,15}$/.test(phone)) $('guestPhone').focus();
    return;
  }
  const breakfast = breakfastOption.checked;
  const quotedTotal = !quoteLoading && currentQuote &&
    currentQuote.pricing_id === result.p.id &&
    Date.parse(currentQuote.check_in) === result.start.getTime()
    ? Number(currentQuote.total_price) + (breakfast ? BREAKFAST_FEE : 0)
    : null;
  const message = buildManualBookingMessage({name, phone, guests, notes, result, breakfast, quotedTotal});
  const url = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(message);
  showNotice('Detail siap dikirim. Permintaan belum tercatat sebagai booking; tunggu konfirmasi admin dan jangan transfer dahulu.');
  window.location.assign(url);
});

function captchaErrorMessage(code) {
  const value = String(code || '');
  const suffix = /^\d{6}$/.test(value) ? ' (Kode ' + value + ')' : '';
  if (/^[36]\d{5}$/.test(value)) {
    return 'Cloudflare belum dapat memverifikasi perangkat atau jaringan ini' + suffix + '. Coba ulangi atau kirim detail reservasi langsung ke admin tanpa mengisi ulang.';
  }
  if (value === '110200' || value === '110100' || value === '110110' || value === '400020' || value === '400021' || value === '400070') {
    return 'Konfigurasi verifikasi bermasalah' + suffix + '. Kirim detail reservasi ke admin, lalu laporkan kode ini.';
  }
  if (value === '200100' || value === '110600') {
    return 'Verifikasi terganggu' + suffix + '. Periksa waktu otomatis perangkat, lalu coba ulangi atau kirim detail ke admin.';
  }
  if (value === '200500') {
    return 'Verifikasi tidak dapat dimuat' + suffix + '. Periksa koneksi, lalu coba ulangi atau kirim detail ke admin.';
  }
  return 'Verifikasi belum berhasil' + suffix + '. Coba ulangi atau kirim detail reservasi ke admin.';
}

function formatReservationWhatsApp({ code, name, start, end, pricing, total, notes, breakfast = false }) {
  const months = ['jan','feb','mar','apr','mei','jun','jul','agu','sep','okt','nov','des'];
  const localParts = date => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).map(({type,value}) => [type,value]));
    return { day: Number(parts.day) + ' ' + months[Number(parts.month)-1] + ' ' + parts.year,
      time: parts.hour + '.' + parts.minute };
  };
  const ci = localParts(start), co = localParts(end);
  const duration = ['overnight','flash_midnight'].includes(pricing.code) ? '1 malam' : Number(pricing.duration_hours) + ' jam';
  const singleLine = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
  return [
    '*FORM BOOKING — MENUNGGU KONFIRMASI*',
    'Kode: ' + singleLine(code),
    '',
    'Nama Lengkap : ' + singleLine(name),
    'Tanggal : ' + ci.day,
    'Check-in : ' + ci.time,
    'Check-out : ' + co.time + (ci.day !== co.day ? ' (' + co.day + ')' : ''),
    'Durasi : ' + duration,
    ...(isTransitPackage(pricing) ? ['Kamar : Studio – Random Room (ditentukan saat check-in)'] : []),
    ...(pricing.code==='flash_midnight'?['Paket : '+singleLine(pricing.name)]:[]),
    ...(breakfast ? ['Breakfast : 2 pax (+Rp100.000) — jadwal dikonfirmasi admin'] : []),
    'DP/Lunas : Rp0 (Belum dibayar)',
    'Sisa Pembayaran : ' + rp(total),
    ...(notes ? ['Catatan : ' + singleLine(notes)] : []),
    '',
    'BCA : 0378021688',
    'a.n. PT ARTHA ANGGARA GROUP',
    'Transfer setelah konfirmasi admin; kirim bukti transfer.'
  ].join('\n');
}

function createTransferInstructions(code, total, breakfast = false) {
  const make = (tag, className, content) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (content != null) el.textContent = content;
    return el;
  };
  const panel = make('section', 'payment-card');
  panel.id = 'transferInstructions';
  panel.setAttribute('aria-labelledby', 'paymentTitle');

  const title = make('h3', 'payment-title', '2. Pembayaran Transfer Bank');
  title.id = 'paymentTitle';
  const state = make('div', 'payment-warning');
  state.append(
    make('strong', '', 'JANGAN TRANSFER DULU'),
    make('p', '', 'Tunggu konfirmasi ketersediaan kamar dan instruksi pembayaran dari admin melalui WhatsApp.')
  );

  const amount = make('div', 'payment-total');
  amount.append(
    make('span', 'payment-label', 'TOTAL TAGIHAN'),
    make('strong', 'payment-amount', money(total)),
    make('small', 'payment-code', 'Kode reservasi: ' + code)
  );

  if (breakfast) amount.append(make('small', 'payment-code', 'Termasuk breakfast 2 pax · Rp100.000'));
  const account = make('div', 'payment-account');
  const bank = make('strong', 'payment-bank', 'BCA');
  const label = make('span', 'payment-label', 'NOMOR REKENING');
  const number = make('strong', 'payment-number', '0378021688');
  const owner = make('span', 'payment-owner', 'a.n. PT ARTHA ANGGARA GROUP');
  const btn = make('button', 'payment-copy', 'Salin nomor rekening');
  btn.type = 'button';
  const msg = make('small', 'payment-feedback');
  msg.setAttribute('role','status');
  btn.onclick = async () => {
    try {
      await navigator.clipboard.writeText('0378021688');
      msg.textContent = 'Nomor rekening disalin.';
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(number);
      selection?.removeAllRanges();
      selection?.addRange(range);
      msg.textContent = 'Salin nomor rekening secara manual.';
    }
  };
  account.append(bank,label,number,owner,btn,msg);

  const proofTitle = make('h3', 'payment-title payment-proof-title', '3. Kirim Bukti Pembayaran');
  const proofHelp = make('p', 'payment-help', 'Setelah admin menyetujui reservasi dan Anda sudah transfer, kirim foto bukti pembayaran melalui WhatsApp.');
  const proof = make('a', 'payment-wa', 'Kirim Bukti Transfer via WhatsApp');
  const proofText = [
    '*BUKTI TRANSFER LEE ARDHIEEN*',
    'Kode reservasi: ' + code,
    'Total tagihan: ' + money(total),
    'Nominal transfer: Rp [isi nominal yang ditransfer]',
    '',
    'Mohon verifikasi dana masuk ke rekening PT. Saya akan melampirkan foto bukti transfer.'
  ].join('\n');
  proof.href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(proofText);
  proof.target = '_blank';
  proof.rel = 'noopener noreferrer';
  const caution = make('small', 'payment-help', 'Pastikan nama penerima sesuai. Pembayaran baru dinyatakan lunas setelah dana diterima dan diverifikasi admin. Jangan kirim PIN, OTP, atau data login bank.');
  panel.append(title,state,amount,account,proofTitle,proofHelp,proof,caution);
  return panel;
}

function renderPublicRateList(data) {
  const list = $('publicRateList');
  if (!list) return;
  const permitted = new Set(Array.from($('bookingPackage').options).map(o => o.value));
  const rates = (Array.isArray(data) ? data : []).filter(p =>
    permitted.has(p.code) && Number.isFinite(Number(p.price)) && Number(p.price) > 0);
  list.replaceChildren();
  if (!rates.length) {
    const message = document.createElement('p');
    message.className = 'rate-empty';
    message.textContent = 'Tarif belum tersedia. Silakan hubungi admin.';
    list.append(message);
    return;
  }
  for (const item of rates) {
    const row = document.createElement('div');
    row.className = 'rate-row';
    const name = document.createElement('span');
    name.textContent = item.name;
    const price = document.createElement('strong');
    price.textContent = money(Number(item.price));
    row.append(name, price);
    list.append(row);
  }
}


let flashOffer=null, flashTimer=null;
async function refreshFlashSale() {
  if (submitting || submitted) return;
  let banner=document.getElementById('flashSaleBanner');
  if(!banner){
    banner=document.createElement('div'); banner.id='flashSaleBanner';
    banner.style.cssText='display:none;padding:24px;margin:0 0 20px;border:1px solid #d4aa68;border-radius:16px;background:linear-gradient(145deg,#2b231a,#181513);color:#f3eee5;text-align:center';
    document.getElementById('reservasi').prepend(banner);
  }
  const {data,error}=await bookingClient.rpc('get_website_flash_sale');
  const select=$('bookingPackage'); let opt=select.querySelector('option[value="flash_midnight"]');
  const old=flashOffer;
  flashOffer=(!error&&data&&Date.parse(data.ends_at)>Date.now()+60000)?data:null;
  if(!flashOffer){
    banner.style.display='none'; if(opt)opt.remove(); delete packages.flash_midnight;
    if(old && (!select.value || select.value==='flash_midnight')) updateSummary();
    return;
  }
  packages.flash_midnight=flashOffer;
  if(!opt){opt=document.createElement('option');opt.value='flash_midnight';select.prepend(opt);}
  opt.textContent=flashOffer.name+' — '+money(flashOffer.price);opt.disabled=false;
  banner.style.display='block';banner.replaceChildren();
  const mk=(tag,txt,style)=>{const el=document.createElement(tag);el.textContent=txt;el.style.cssText=style||'';return el};
  const title=mk('h2',flashOffer.name,'font-family:Georgia,serif;color:#f0cc8b;font-size:29px;margin:0 0 8px');
  const price=mk('div',money(flashOffer.price),'font-size:38px;font-weight:700;color:#f0cc8b;line-height:1.15');
  const detail=mk('p','Menginap hingga '+dateFmt(new Date(flashOffer.checkout_at)) ,'margin:12px 0;color:#eee3d0');
  const urgency=mk('p',Number(flashOffer.remaining)===1?'TERSISA 1 KAMAR PROMO — PESAN SEKARANG':'KUOTA PROMO TERBATAS — PESAN SEKARANG','font-size:15px;font-weight:800;letter-spacing:.04em;color:#f0cc8b;margin:10px 0');
  const cutoff=mk('p','Pemesanan sebelum '+dateFmt(new Date(flashOffer.ends_at)),'font-size:13px;color:#d4aa68;margin:8px 0');
  const btn=mk('button','PESAN PROMO SEKARANG','width:100%;max-width:460px;padding:15px;background:#d4aa68;color:#171513;border:0;border-radius:8px;font-weight:800;cursor:pointer;margin-top:12px');btn.type='button';
  btn.onclick=()=>{
    if(!flashOffer)return;
    const start=new Date(Math.ceil((Date.now()+90000)/60000)*60000);
    if(start.getTime()>=Date.parse(flashOffer.ends_at)){refreshFlashSale();return;}
    const local=new Date(start.getTime()+7*3600000).toISOString();
    $('checkinDate').min=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
    $('checkinDate').value=local.slice(0,10);$('checkinTime').value=local.slice(11,16);
    select.value='flash_midnight';updateSummary();form.scrollIntoView({behavior:'smooth',block:'start'});
  };
  const wa=mk('a','Tanya Promo via WhatsApp','display:block;width:100%;max-width:460px;box-sizing:border-box;padding:12px;margin:10px auto 0;border:1px solid #d4aa68;border-radius:8px;color:#f0cc8b;text-decoration:none;font-weight:700;text-align:center');
  wa.href='https://wa.me/'+WA_NUMBER+'?text='+encodeURIComponent('Halo Admin Lee Ardhieen, saya ingin menanyakan ketersediaan '+flashOffer.name+' dan penawaran lainnya.');
  wa.target='_blank';wa.rel='noopener noreferrer';
  banner.append(title,price,urgency,detail,cutoff,btn,wa,mk('p','Reservasi menunggu konfirmasi admin sebelum pembayaran.','font-size:12px;color:#b9b0a3;margin:12px 0 0'));
  if(select.value==='flash_midnight' && old && (old.price!==flashOffer.price || old.checkout_at!==flashOffer.checkout_at || old.ends_at!==flashOffer.ends_at)) updateSummary();
}

async function loadPricing() {
  const { data, error } = await bookingClient
    .from('pricing')
    .select('id,code,name,price,duration_hours,booking_mode')
    .eq('property_id', PROPERTY_ID)
    .eq('is_active', true)
    .order('sort_order');

  if (error) {
    const list = $('publicRateList');
    if (list) list.textContent = 'Tarif gagal dimuat. Silakan muat ulang halaman.';
    showNotice(
      'Harga gagal dimuat. Silakan muat ulang halaman.'
    );
    return;
  }

  packages = Object.fromEntries(
    data.map(item => [item.code, item])
  );
  renderPublicRateList(data);

  ['bookingPackage'].forEach(id => {
    Array.from($(id).options).forEach(option => {
      if (!option.value) return;

      const item = packages[option.value];

      option.disabled = !item;

      if (item) {
        option.textContent = item.name;
      }
    });
  });

  await refreshFlashSale();
  if(!flashTimer) flashTimer=setInterval(refreshFlashSale,20000);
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

  if (key === 'flash_midnight') {
    if (!flashOffer || Date.now()>=Date.parse(flashOffer.ends_at) || start.getTime()>=Date.parse(flashOffer.ends_at)) return {error:'Promo sudah berakhir atau jadwal di luar periode promo.'};
    end=new Date(flashOffer.checkout_at);
  } else if (key === 'overnight') {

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
  $('randomRoomSummary').hidden = !isTransitPackage(p);
  $('randomRoomSummary').style.display = isTransitPackage(p) ? '' : 'none';

  currentQuote = null;
  quoteLoading = false;
  submitButton.disabled = true;

  $('sumPackage').textContent =
    p?.name || 'Belum dipilih';

  priceValue.textContent = '—';
  priceBreakdown.textContent = '';

  $('sumCheckin').textContent =
    result && !result.error
      ? dateFmt(result.start)
      : 'Belum valid';

  $('sumCheckout').textContent =
    result && !result.error
      ? dateFmt(result.end)
      : 'Menunggu jadwal valid';

  availabilityBox.hidden = true;
  if (submitted || submitting) return;

  if (!result || result.error) {

    $('sumNotice').textContent =
      result?.error ||
      'Pilih paket, tanggal dan jam check-in.';

    return;
  }

  quoteLoading = true;

  priceValue.textContent = 'Memeriksa...';
  showAvailability('checking', 'Memeriksa jadwal dan kesiapan housekeeping…');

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
      showAvailability(data?.availability_status === 'full' ? 'full' : 'unknown', data?.availability_message || data?.message || 'Silakan pilih jadwal lain atau hubungi admin.');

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
    showAvailability(data.availability_status, data.availability_message || 'Kesiapan kamar dikonfirmasi oleh admin.');

    displayBookingTotal();

    $('sumCheckin').textContent =
      dateFmt(new Date(data.check_in));

    $('sumCheckout').textContent =
      dateFmt(new Date(data.check_out));

    $('sumNotice').textContent =
      'Tarif sesuai jadwal pilihan Anda. Reservasi belum terkonfirmasi sampai admin menyetujui.';

  } catch (error) {

    if (requestId !== quoteRequestId) return;

    currentQuote = null;

    priceValue.textContent = '—';

    $('sumNotice').textContent =
      'Harga gagal dimuat. Silakan pilih ulang jadwal.';
    showAvailability('unknown', 'Status belum dapat diperiksa. Pilih ulang jadwal atau hubungi admin.');

  } finally {

    if (requestId === quoteRequestId) {

      quoteLoading = false;

      syncSubmitAvailability();

    }
  }
} 

function initCaptcha(attempt = 0) {
  if (submitted || widgetId !== null) return;
  if (!window.turnstile || typeof window.turnstile.render !== 'function') {
    if (attempt >= 60) {
      clearCaptchaToken();
      setCaptchaState('Verifikasi keamanan belum dapat dimuat. Coba ulangi tanpa mengisi data kembali, atau hubungi admin melalui WhatsApp.', true);
      return;
    }
    if (attempt === 0) setCaptchaState('Memuat verifikasi keamanan…');
    captchaInitTimer = setTimeout(() => initCaptcha(attempt + 1), 500);
    return;
  }

  setCaptchaState();
  startCaptchaWatchdog();
  const generation = ++captchaGeneration;
  try {
    widgetId = window.turnstile.render(captchaWidget, {
      sitekey: SITE_KEY,
      action: 'booking',
      theme: 'auto',
      language: 'id',
      size: captchaBox.clientWidth < 300 ? 'compact' : 'flexible',
      retry: 'auto',
      'retry-interval': 8000,
      'refresh-expired': 'auto',
      'refresh-timeout': 'auto',
      callback: token => {
        if (generation !== captchaGeneration || submitting || submitted) return;
        clearTimeout(captchaWatchdogTimer);
        captchaToken = token;
        // Refresh before the five-minute server expiry to avoid stale tokens.
        captchaValidUntil = Date.now() + 280000;
        captchaErrorCount = 0;
        setCaptchaState();
        syncSubmitAvailability();
      },
      'expired-callback': () => {
        if (generation !== captchaGeneration || submitted) return;
        clearCaptchaToken();
        if (!submitting) setCaptchaState('Verifikasi kedaluwarsa. Memperbarui otomatis…', true);
      },
      'timeout-callback': () => {
        if (generation !== captchaGeneration || submitted) return;
        clearCaptchaToken();
        if (!submitting) setCaptchaState('Verifikasi belum selesai. Coba ulangi atau hubungi admin.', true);
      },
      'error-callback': code => {
        if (generation !== captchaGeneration || submitted) return true;
        clearCaptchaToken();
        captchaErrorCount += 1;
        clearTimeout(captchaWatchdogTimer);
        // Log only Cloudflare's error code, never a token or guest data.
        console.warn('Booking Turnstile error:', String(code || 'unknown'));
        if (!submitting) setCaptchaState(captchaErrorMessage(code), true);
        return false;
      },
      'unsupported-callback': () => {
        if (generation !== captchaGeneration || submitted) return;
        clearCaptchaToken();
        setCaptchaState('Browser tidak mendukung verifikasi keamanan. Coba browser terbaru atau hubungi admin.', true);
      }
    });
  } catch {
    clearTimeout(captchaWatchdogTimer);
    clearCaptchaToken();
    setCaptchaState('Verifikasi keamanan gagal dimuat. Coba ulangi atau hubungi admin.', true);
  }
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

  if (!captchaToken || Date.now() >= captchaValidUntil) {
    retryCaptcha();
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

  const breakfast = breakfastOption.checked;
  const expectedPrice = Number(currentQuote.total_price) + (breakfast ? BREAKFAST_FEE : 0);
  const name = $('guestName').value.trim();

  const phone = $('guestPhone').value
    .trim()
    .replace(/[\s()-]/g, '');

  const guests = parseInt(
    $('guestCount').value,
    10
  );

  const notes = $('guestNotes').value.trim();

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

  const tokenForRequest = captchaToken;
  const tokenValidUntil = captchaValidUntil;
  submitting = true;
  breakfastOption.disabled = true;
  submitButton.disabled = true;
  submitButton.textContent = 'Memproses...';

  try {
    const { data: sessionData } =
  await bookingClient.auth.getSession();

const accessToken =
  sessionData.session?.access_token;

    if (Date.now() >= tokenValidUntil) {
      setCaptchaState('Verifikasi kedaluwarsa. Tunggu verifikasi baru atau kirim detail reservasi melalui admin.', true);
      return;
    }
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
          breakfast,
          notes: notes,
          turnstile_token: tokenForRequest
        })
      }
    );

    const data = await response.json();

    if (response.status >= 500) {
      throw new Error('Status belum pasti');
    }

    if (!response.ok || !data.success) {
      if (response.status === 403 && /verifikasi keamanan/i.test(data.message || '')) {
        setCaptchaState('Verifikasi perlu diperbarui. Data reservasi tetap tersimpan pada formulir. Silakan coba lagi.', true);
      } else {
        showNotice(data.message || 'Reservasi gagal diproses.');
      }
      return;
    }

    submitted = true;
    setCaptchaState();

    showNotice(
      'RESERVASI BERHASIL DIAJUKAN\n\n' +
      'Kode Booking: ' + data.booking_code + '\n' +
      'Status: Menunggu persetujuan admin.\n' +
      (isTransitPackage(result.p) ? 'Kamar: Studio – Random Room. Nomor kamar ditentukan admin.\n' : '') +
      'Reservasi belum sah sebelum dikonfirmasi admin melalui WhatsApp. Tekan Kirim di WhatsApp. Simpan kode booking Anda.',
      true
    );

    submitButton.textContent =
      'Reservasi Diajukan';

    const contact = document.createElement('a');

    const waMessage = formatReservationWhatsApp({
      code: data.booking_code, name, start: result.start, end: result.end,
      pricing: result.p, total: expectedPrice, notes, breakfast
    });
    contact.href = 'https://wa.me/' + WA_NUMBER + '?text=' +
      encodeURIComponent(waMessage);

contact.target = '_blank';
contact.rel = 'noopener noreferrer';
contact.textContent = '1. Kirim Form Reservasi via WhatsApp';
contact.setAttribute('aria-label', 'Kirim formulir reservasi ke admin melalui WhatsApp untuk konfirmasi');
contact.className = 'payment-wa reservation-first-wa';

notice.after(contact, createTransferInstructions(data.booking_code, expectedPrice, breakfast));
    contact.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { window.location.assign(contact.href); } catch { contact.focus(); }


  } catch {

    submitted = true;
    setCaptchaState();

    showNotice(
      'Status reservasi belum dapat dipastikan. ' +
      'Hubungi admin sebelum mengajukan ulang.'
    );

    submitButton.textContent =
      'Periksa Status Reservasi';

  } finally {

    submitting = false;
    clearCaptchaToken();

    if (!submitted) {
      breakfastOption.disabled = false;

      submitButton.textContent =
        'Ajukan Reservasi';

      if (widgetId !== null) {
        try {
          window.turnstile.reset(widgetId);
          startCaptchaWatchdog();
        } catch { retryCaptcha(); }
      }
    }

    updateSummary();
  }
});

const navToggle = $('navToggle');
const mainNav = $('mainNav');
function setNavOpen(open) {
  mainNav.classList.toggle('open', open);
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Tutup menu navigasi' : 'Buka menu navigasi');
  $('navToggleLabel').textContent = open ? 'Tutup' : 'Menu';
  $('navToggleIcon').textContent = open ? '×' : '☰';
}
navToggle.addEventListener('click', () => setNavOpen(!mainNav.classList.contains('open')));
mainNav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setNavOpen(false)));
document.querySelector('.nav-cta').addEventListener('click', () => setNavOpen(false));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && mainNav.classList.contains('open')) {
    setNavOpen(false);
    navToggle.focus();
  }
});
document.addEventListener('click', e => {
  if (mainNav.classList.contains('open') && !e.target.closest('.topbar')) setNavOpen(false);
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
/* WEBSITE GALLERY INTEGRATION — Luxury catalog */
async function loadPublicWebsiteGallery() {
  const section = $('kamar');
  const grid = section?.querySelector('.room-grid');
  if (!grid) return;
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Jost:wght@400;500;600&display=swap';
  document.head.append(font);
  const css = document.createElement('style');
  css.textContent = `
  #kamar {font-family:Jost,Arial,sans-serif}
  #kamar .section-head h2,#kamar .section-head h2 em {font:500 clamp(30px,4vw,42px)/1.15 Jost,Arial,sans-serif;letter-spacing:-.5px;font-style:normal}
  #kamar .section-head>p {font-size:15px}
  #kamar .room-grid {grid-template-columns:repeat(2,minmax(0,1fr));gap:28px;align-items:stretch}
  #kamar .lux-card {background:var(--panel);border:1px solid var(--line);overflow:hidden;display:flex;flex-direction:column;min-width:0;border-radius:8px}
  .lux-frame {position:relative;aspect-ratio:16/9;overflow:hidden;touch-action:pan-y;background:var(--panel2)}
  .lux-frame img {width:100%;height:100%;object-fit:cover;display:block}
  .lux-arrow {position:absolute;top:50%;transform:translateY(-50%);border:0;background:#171513d9;color:var(--ivory);width:42px;height:42px;border-radius:50%;font-size:24px;cursor:pointer}
  .lux-count {position:absolute;bottom:12px;right:12px;background:#171513d9;color:var(--ivory);padding:5px 12px;font-size:12px}
  .lux-body {padding:24px;display:flex;flex-direction:column;flex:1;gap:14px}
  .lux-body h3 {font:500 27px/1.2 Jost,Arial,sans-serif;margin:0;color:var(--ivory)}
  .lux-meta,.lux-facilities {font-size:14px;color:var(--muted);line-height:1.6;margin:0}
  .lux-facilities {display:grid;grid-template-columns:1fr 1fr;gap:5px 12px;padding:14px 0;border-top:1px solid var(--line)}
  .lux-facilities span:before {content:'✓ ';color:var(--gold)}
  .lux-rate {margin-top:auto;border-top:1px solid var(--line);padding-top:18px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
  .lux-rate small {display:block;color:var(--muted);font-size:12px;line-height:1.5}
  .lux-rate strong {display:block;color:var(--gold2);font:500 26px/1.25 Jost,Arial,sans-serif}
  .lux-select {font:500 14px Jost,Arial,sans-serif;letter-spacing:1px;border:0;border-radius:4px;background:var(--gold);color:var(--bg);padding:14px 22px;cursor:pointer;min-height:46px}
  .lux-select:focus-visible,.lux-arrow:focus-visible {outline:2px solid var(--gold2);outline-offset:3px}
  @media(max-width:720px){#kamar .room-grid{grid-template-columns:1fr;gap:22px}.lux-body{padding:20px}.lux-body h3{font-size:25px}.lux-select{width:100%}}
  `;
  document.head.append(css);
  section.querySelector('.section-head h2').textContent = 'Temukan kamar Anda.';
  section.querySelector('.section-head>p').textContent = 'Jelajahi foto asli kamar. Unit transit ditentukan sesuai ketersediaan.';
  section.querySelector('.note')?.remove();
  $('galeri')?.remove();
  document.querySelectorAll('a[href="#galeri"]').forEach(a=>a.remove());
  document.querySelector('.testimonial')?.remove();
  ['guestCount'].forEach(id=>Array.from($(id).options).forEach(o=>{if(parseInt(o.value,10)>3 || o.value.includes('Lebih'))o.remove()}));
  grid.textContent = 'Memuat katalog kamar…';
  try {
    const [galleryResult, priceResult] = await Promise.all([
      bookingClient.from('website_gallery').select('id,title,image_url,category,room_id,is_cover').eq('property_id',PROPERTY_ID).eq('is_active',true).order('is_cover',{ascending:false}).order('sort_order',{ascending:true}).order('created_at',{ascending:true}),
      bookingClient.from('pricing').select('id,code,name,price,duration_hours,booking_mode').eq('property_id',PROPERTY_ID).eq('is_active',true).order('sort_order')
    ]);
    if(galleryResult.error) throw galleryResult.error;
    const groups = new Map();
    for(const photo of galleryResult.data || []) {
      if(!photo.image_url) continue;
      const key = photo.room_id || 'general:'+(photo.title || 'Galeri Umum');
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(photo);
    }
    const rates = (priceResult.error ? [] : priceResult.data || []).filter(p=>Number.isFinite(Number(p.price)) && Number(p.price)>0).sort((a,b)=>Number(a.price)-Number(b.price));
    const lowest = rates[0];
    const fragment = document.createDocumentFragment();
    for(const photos of groups.values()) {
      const name = photos[0].title || 'Galeri Kamar';
      
      const card = document.createElement('article'); card.className='lux-card';
      const frame = document.createElement('div'); frame.className='lux-frame';
      const img = document.createElement('img'); img.loading='lazy'; img.decoding='async';
      const count = document.createElement('span'); count.className='lux-count';
      let current=0;
      function show(){img.src=photos[current].image_url;img.alt=photos[current].title || name;count.textContent=`${current+1} / ${photos.length}`;}
      function move(n){current=(current+n+photos.length)%photos.length;show();}
      frame.append(img,count);
      if(photos.length>1) for(const n of [-1,1]){
        const b=document.createElement('button');b.type='button';b.className='lux-arrow';b.textContent=n<0?'‹':'›';b.style[n<0?'left':'right']='12px';b.setAttribute('aria-label',n<0?'Foto sebelumnya':'Foto berikutnya');b.onclick=()=>move(n);frame.append(b);
      }
      let x=0,y=0;
      frame.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY},{passive:true});
      frame.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1)},{passive:true});
      show();
      const body=document.createElement('div');body.className='lux-body';
      const title=document.createElement('h3');title.textContent=name;
      const meta=document.createElement('p');meta.className='lux-meta';meta.textContent='Galeri hunian · Unit dikonfirmasi admin';
      const facilities=document.createElement('div');facilities.className='lux-facilities';
      for(const item of ['Wi-Fi pribadi','Smart TV & Netflix','Balkon','Mini pantry','Water heater','Non-smoking room']){const s=document.createElement('span');s.textContent=item;facilities.append(s);}
      const detail=document.createElement('p');detail.className='lux-meta';detail.textContent='Fasilitas sesuai unit. Merokok hanya di balkon.';
      const rate=document.createElement('div');rate.className='lux-rate';
      const price=document.createElement('div');
      const label=document.createElement('small');label.textContent='Tarif dasar properti mulai dari';
      const amount=document.createElement('strong');amount.textContent=lowest?money(Number(lowest.price)):'Cek tarif';
      const terms=document.createElement('small');terms.textContent=lowest?`${lowest.name} · Tarif final sesuai jadwal`:'Pilih paket dan jadwal reservasi';
      price.append(label,amount,terms);
      const button=document.createElement('button');button.type='button';button.className='lux-select';button.textContent='CEK RESERVASI';
      button.onclick=()=>{
        $('reservasi').scrollIntoView({behavior:'smooth'});
      };
      rate.append(price,button);body.append(title,meta,facilities,detail,rate);card.append(frame,body);fragment.append(card);
    }
    grid.replaceChildren(fragment);
    if(!groups.size)grid.textContent='Katalog belum tersedia. Silakan hubungi admin.';
  } catch(error){console.error('Gallery error:',error);grid.textContent='Katalog gagal dimuat. Silakan muat ulang halaman atau hubungi admin.';}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',loadPublicWebsiteGallery);else loadPublicWebsiteGallery();

