const wa='6289526176668';
const packageSelect=document.getElementById('package');
const dateInput=document.getElementById('date');
const timeInput=document.getElementById('time');
const packageNames={transit_3h:'Transit 3 Jam',transit_4h:'Transit 4 Jam',transit_6h:'Transit 6 Jam',transit_8h:'Transit 8 Jam',transit_10h:'Transit 10 Jam',overnight:'Per Malam','24h':'Paket 24 Jam'};
const durations={transit_3h:3,transit_4h:4,transit_6h:6,transit_8h:8,transit_10h:10,'24h':24};
const fmt=d=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short'}).format(d);
function updateSummary(){
 const pkg=packageSelect.value, date=dateInput.value, time=timeInput.value;
 document.getElementById('summaryPackage').textContent=packageNames[pkg]||'Belum dipilih';
 if(!date||!time){document.getElementById('summaryCheckin').textContent='Belum dipilih';document.getElementById('summaryCheckout').textContent='Menunggu tanggal dan jam';document.getElementById('summaryNote').textContent='Pilih paket, tanggal, dan jam check-in untuk melihat ringkasan.';return;}
 const start=new Date(`${date}T${time}:00`);document.getElementById('summaryCheckin').textContent=fmt(start);
 if(pkg==='overnight'){if(!isOvernightCheckinAllowed(time)){document.getElementById('summaryCheckout').textContent='Jam check-in di luar ketentuan';document.getElementById('summaryNote').textContent='Paket per malam hanya menerima check-in pukul 14.00–02.00.';return;}const end=new Date(start);end.setDate(end.getDate()+1);end.setHours(12,0,0,0);document.getElementById('summaryCheckout').textContent=fmt(end);document.getElementById('summaryNote').textContent='Paket per malam: check-in tersedia pukul 14.00–02.00, checkout pukul 12.00 siang hari berikutnya.';return;}
 if(!durations[pkg]){document.getElementById('summaryCheckout').textContent='Pilih paket terlebih dahulu';return;}
 const end=new Date(start.getTime()+durations[pkg]*3600000);document.getElementById('summaryCheckout').textContent=fmt(end);document.getElementById('summaryNote').textContent=pkg==='24h'?'Checkout otomatis tepat 24 jam setelah check-in.':'Checkout otomatis dihitung dari durasi paket.';
}
document.querySelectorAll('.package').forEach(card=>card.addEventListener('click',()=>{document.querySelectorAll('.package').forEach(x=>x.classList.remove('selected'));card.classList.add('selected');const labels={'3 Jam':'transit_3h','4 Jam':'transit_4h','6 Jam':'transit_6h','8 Jam':'transit_8h','10 Jam':'transit_10h','Per Malam':'overnight','24 Jam':'24h'};packageSelect.value=labels[card.dataset.package]||'';updateSummary();document.getElementById('booking').scrollIntoView({behavior:'smooth'});}));
const today=new Date();dateInput.min=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
[packageSelect,dateInput,timeInput].forEach(el=>el.addEventListener('change',updateSummary));
document.querySelector('.menu').addEventListener('click',()=>document.querySelector('nav').classList.toggle('mobile-open'));
function isOvernightCheckinAllowed(time){return time>='14:00'||time<='02:00';}
document.getElementById('bookingForm').addEventListener('submit',e=>{e.preventDefault();const v=id=>document.getElementById(id).value;const pkg=v('package');if(pkg==='overnight'&&!isOvernightCheckinAllowed(v('time'))){alert('Paket per malam hanya menerima check-in pukul 14.00 sampai 02.00.');timeInput.focus();return;}const start=new Date(`${v('date')}T${v('time')}:00`);let checkout;if(pkg==='overnight'){if(!isOvernightCheckinAllowed(time)){document.getElementById('summaryCheckout').textContent='Jam check-in di luar ketentuan';document.getElementById('summaryNote').textContent='Paket per malam hanya menerima check-in pukul 14.00–02.00.';return;}const end=new Date(start);end.setDate(end.getDate()+1);end.setHours(12,0,0,0);checkout=fmt(end);}else{checkout=fmt(new Date(start.getTime()+durations[pkg]*3600000));}const msg=[`Halo Lee Ardhieen Urban Residence, saya ingin mengajukan reservasi.`,``,`Nama: ${v('name')}`,`WhatsApp: ${v('phone')}`,`Paket: ${packageNames[pkg]||pkg}`,`Tanggal check-in: ${v('date')}`,`Jam check-in: ${v('time')}`,`Estimasi check-out: ${checkout}`,`Jumlah tamu: ${v('guests')}`,`Preferensi unit: ${v('room')||'Tidak ada'}`,`Catatan: ${v('notes')||'-'}`,``,`Mohon periksa ketersediaan, harga, dan persetujuan reservasi. Paket per malam: check-in 14.00–02.00 dan checkout pukul 12.00 siang hari berikutnya. Terima kasih.`].join('\n');window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`,'_blank','noopener');});
updateSummary();
