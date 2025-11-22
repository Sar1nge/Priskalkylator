(function(){
  // ===== Konstanter + utilities =====
  const LS_KEY = 'movatorProfiles';
  const LS_SELECTED = 'movatorSelectedProfileName';

  function getProfiles(){ try { const raw = localStorage.getItem(LS_KEY); return raw ? JSON.parse(raw) : []; } catch(e){ return []; } }
  function setProfiles(list){ localStorage.setItem(LS_KEY, JSON.stringify(list)); }
  function setSelected(name){ name ? localStorage.setItem(LS_SELECTED, name) : localStorage.removeItem(LS_SELECTED); }
  function getSelected(){ return localStorage.getItem(LS_SELECTED) || null; }
  function profileExists(name,list){ return list.some(p => p && p.name && p.name.trim().toLowerCase() === name.trim().toLowerCase()); }

  function defaultProfileData(){
    return { rates:{ moverPerHour:450, driverPerHour:500, lightTruckPerUnit:1200, heavyTruckPerUnit:2400, serviceVanPerUnit:600, packingPerHour:350, assemblyPerHour:400 }, vatPercent:25, customerType:'Företag' };
  }

  // ===== Toast =====
  function showToast(message, type){
    const cont = document.getElementById('toast-container'); if (!cont) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type ? 'toast-'+type : '');
    el.textContent = message;
    cont.appendChild(el);
    setTimeout(()=>{ el.style.opacity='0'; el.style.transform='translateY(-6px)'; }, 2500);
    setTimeout(()=>{ el.remove(); }, 3000);
  }

  // ===== Modaler =====
  function openModal(title, presetName){
    const overlay = document.getElementById('profileModal');
    const input = document.getElementById('profileNameInput');
    const err = document.getElementById('profileError');
    const titleEl = document.getElementById('profileModalTitle');
    if (!overlay || !input) return;
    overlay.classList.add('is-open'); overlay.style.display='flex';
    document.body.style.overflow='hidden';
    if (titleEl) titleEl.textContent = title;
    input.value = presetName || ''; err.textContent='';
    setTimeout(()=>{ input.focus(); }, 50);
  }
  function closeModal(){
    const overlay = document.getElementById('profileModal'); if (!overlay) return;
    overlay.classList.remove('is-open'); overlay.style.display='none'; document.body.style.overflow='';
  }
  function attachOverlayClose(){
    const overlay = document.getElementById('profileModal');
    if (overlay) overlay.addEventListener('click', ev => { if (ev.target===overlay) closeModal(); });
    const conf = document.getElementById('confirmModal');
    if (conf) conf.addEventListener('click', ev => { if (ev.target===conf){ conf.classList.remove('is-open'); conf.style.display='none'; document.body.style.overflow=''; } });
    const diff = document.getElementById('diffModal');
    if (diff) diff.addEventListener('click', ev => { if (ev.target===diff){ closeDiffModal(); } });
  }

  // ===== Dropdown & events =====
  function renderProfileList(profiles, selectedName){
    const sel = document.getElementById('profileSelect'); if (!sel) return;
    const prev = sel.value; sel.innerHTML='';
    profiles.forEach(p=>{ const o=document.createElement('option'); o.value=p.name; o.textContent=p.name; sel.appendChild(o); });
    const target = selectedName || prev || (profiles[0]?profiles[0].name:null);
    if (target){
      sel.value=target; setSelected(target);
      const chosen = profiles.find(p=>p && p.name===target);
      document.dispatchEvent(new CustomEvent('movator:profilesRendered',{ detail:{ profiles, selected: chosen } }));
    }
  }

  function onProfileSelected(profileObj){
    if (profileObj && profileObj.name) setSelected(profileObj.name);
    const sel = document.getElementById('profileSelect');
    if (sel && profileObj && profileObj.name) sel.value = profileObj.name;
    document.dispatchEvent(new CustomEvent('movator:profileSelected', { detail: profileObj }));
  }

  function attachProfileSelectBinding(){
    const sel = document.getElementById('profileSelect'); if (!sel) return;
    sel.addEventListener('change', ()=>{
      const name = sel.value; const list = getProfiles();
      const obj = list.find(p=>p && p.name===name) || { name, data: defaultProfileData() };

      // 1) Välj profilen (triggar applyProfileToUI via event)
      onProfileSelected(obj);

      // 2) Nollställ uppdraget så summeringen/timmar inte blandas mellan profiler
      resetTaskUI();
      showToast('Profil bytt – uppdrag nollställt.', 'success');

      // 3) Inaktivera Spara tills något ändras igen
      const saveBtn = document.getElementById('btnSaveProfile');
      if (saveBtn) saveBtn.disabled = true;
    });
  }

  // ===== Knappar =====
  function attachNewProfileButton(){
    const btn = document.getElementById('btnNewLocalProfile'); if (!btn) return;
    btn.addEventListener('click', (ev)=>{
      ev.preventDefault();
      openModal('Ny lokal profil','');
      const createBtn = document.getElementById('createProfileBtn');
      const cancelBtn = document.getElementById('cancelProfileBtn');
      if (createBtn){
        const n = createBtn.cloneNode(true);
        createBtn.parentNode.replaceChild(n, createBtn);
        n.addEventListener('click', (e)=>{ e.preventDefault(); createLocalProfileFromModal(); });
      }
      if (cancelBtn){ cancelBtn.addEventListener('click', ()=> closeModal()); }
    });
  }
  function attachDuplicateButton(){
    const btn = document.getElementById('btnDuplicateToLocal'); if (!btn) return;
    btn.addEventListener('click', (ev)=>{
      ev.preventDefault();
      const sourceName = getSelected(); if (!sourceName){ showToast('Ingen vald profil att duplicera.', 'error'); return; }
      const suggested = suggestDuplicateName(sourceName);
      openModal('Duplicera till lokal', suggested);
      const createBtn = document.getElementById('createProfileBtn');
      const cancelBtn = document.getElementById('cancelProfileBtn');
      if (createBtn){
        const n = createBtn.cloneNode(true);
        createBtn.parentNode.replaceChild(n, createBtn);
        n.addEventListener('click', (e)=>{ e.preventDefault(); duplicateLocalProfileFromModal(sourceName); });
      }
      if (cancelBtn){ cancelBtn.addEventListener('click', ()=> closeModal()); }
    });
  }
  function attachDeleteButton(){
    const btn = document.getElementById('btnDeleteLocalProfile'); if (!btn) return;
    btn.addEventListener('click', (ev)=>{
      ev.preventDefault();
      const name = getSelected(); if (!name){ showToast('Ingen vald profil.', 'error'); return; }
      const list = getProfiles(); if (!list.some(p=>p && p.name===name)){ showToast('Endast lokala profiler kan tas bort.', 'error'); return; }
      const conf = document.getElementById('confirmModal');
      document.getElementById('confirmProfileName').textContent = name;
      conf.classList.add('is-open'); conf.style.display='flex'; document.body.style.overflow='hidden';
      document.getElementById('confirmDeleteBtn').onclick = ()=>{
        deleteLocalProfile(name);
        conf.classList.remove('is-open'); conf.style.display='none'; document.body.style.overflow='';
      };
      document.getElementById('cancelDeleteBtn').onclick = ()=>{ conf.classList.remove('is-open'); conf.style.display='none'; document.body.style.overflow=''; };
    });
  }

  // ===== Skapa / Duplicera / Ta bort =====
  function createLocalProfileFromModal(){
    const name = (document.getElementById('profileNameInput').value||'').trim();
    const err = document.getElementById('profileError');
    const profiles = getProfiles();
    if (!name){ err.textContent='Ange ett namn.'; return; }
    if (profileExists(name, profiles)){ err.textContent='Namnet finns redan. Välj ett annat.'; return; }
    const newProfile = { name, data: defaultProfileData() };
    profiles.push(newProfile); setProfiles(profiles); setSelected(name);
    renderProfileList(profiles, name); onProfileSelected(newProfile);
    closeModal(); showToast('Profil skapad','success');
  }
  function suggestDuplicateName(base){
    const profiles = getProfiles();
    let candidate = 'Kopia av ' + base;
    if (!profileExists(candidate, profiles)) return candidate;
    let i=2; while(profileExists(candidate+' ('+i+')', profiles)) i++;
    return candidate+' ('+i+')';
  }
  function duplicateLocalProfileFromModal(sourceName){
    const input = document.getElementById('profileNameInput');
    const err = document.getElementById('profileError');
    const profiles = getProfiles();
    const name = (input.value||'').trim();
    if (!name){ err.textContent='Ange ett namn.'; return; }
    if (profileExists(name, profiles)){ err.textContent='Namnet finns redan. Välj ett annat.'; return; }
    const src = profiles.find(p=>p && p.name===sourceName);
    const copyData = src ? JSON.parse(JSON.stringify(src.data)) : defaultProfileData();
    profiles.push({ name, data: copyData }); setProfiles(profiles); setSelected(name);
    renderProfileList(profiles, name); onProfileSelected({ name, data: copyData });
    closeModal(); showToast('Duplicerat','success');
  }
  function deleteLocalProfile(name){
    const list = getProfiles();
    const idx = list.findIndex(p=>p && p.name===name); if (idx<0){ showToast('Profilen hittades inte.','error'); return; }
    list.splice(idx,1); setProfiles(list);
    const next = list[0]?list[0].name:null; setSelected(next);
    renderProfileList(list, next); if (next) onProfileSelected(list[0]);
    showToast('Profil borttagen','success');
  }

  // ===== Meny =====
  function bindMenu(){
    const toggle = document.getElementById('menuToggle');
    const dd = document.getElementById('menuDropdown');
    if (toggle && dd){
      toggle.addEventListener('click', ()=>{
        const open = dd.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', open?'true':'false');
      });
      document.addEventListener('click', (ev)=>{
        if (!dd.contains(ev.target) && ev.target !== toggle){
          dd.classList.remove('is-open');
          toggle.setAttribute('aria-expanded','false');
        }
      });
    }
    const expM = document.getElementById('menuExportSelectedProfile');
    const impM = document.getElementById('menuImportProfile');
    const resM = document.getElementById('menuRestoreDefaults');
    if (expM){ expM.addEventListener('click', (e)=>{ e.preventDefault(); dd && dd.classList.remove('is-open'); exportSelectedProfile(); }); }
    if (impM){ impM.addEventListener('click', (e)=>{ e.preventDefault(); dd && dd.classList.remove('is-open'); importProfileFileReplace(); }); }
    if (resM){ resM.addEventListener('click', (e)=>{ e.preventDefault(); dd && dd.classList.remove('is-open'); restoreDefaultProfiles(); }); }
  }

  // ===== Standardprofiler =====
  const defaultProfiles = [
    { name: 'Standard Företag', data: defaultProfileData() },
    { name: 'Standard Privat', data: { rates:{ moverPerHour:400, driverPerHour:450, lightTruckPerUnit:1000, heavyTruckPerUnit:2000, serviceVanPerUnit:550, packingPerHour:320, assemblyPerHour:380 }, vatPercent:25, customerType:'Privat' } }
  ];

  function ensureDefaults(){
    const list = getProfiles();
    if (!list || !list.length){
      setProfiles(defaultProfiles); setSelected(defaultProfiles[0].name);
      renderProfileList(defaultProfiles, defaultProfiles[0].name);
      onProfileSelected(defaultProfiles[0]);
      applyProfileToUI(defaultProfiles[0]); // <-- Viktigt: visa priser direkt
      showToast('Standardprofiler har laddats.','success');
    } else {
      renderProfileList(list, getSelected() || list[0].name);
      const chosenName = getSelected() || list[0].name;
      const chosen = list.find(p=>p && p.name===chosenName) || list[0];
      onProfileSelected(chosen);
      applyProfileToUI(chosen); // <-- Viktigt: visa priser
    }
  }

  function restoreDefaultProfiles(){
    setProfiles(defaultProfiles); setSelected(defaultProfiles[0].name);
    renderProfileList(defaultProfiles, defaultProfiles[0].name);
    onProfileSelected(defaultProfiles[0]);
    applyProfileToUI(defaultProfiles[0]); // <-- Viktigt: visa priser
    showToast('Standardprofiler återlästa.','success');
  }

  // ===== Mappning & sparning =====
  function q(id){ return document.getElementById(id); }

  function applyProfileToUI(profile){
    if (!profile || !profile.data) return;
    const d = profile.data; const r = d.rates || {};
    const map = {
      rateMover: r.moverPerHour,
      rateDriver: r.driverPerHour,
      rateLightTruck: r.lightTruckPerUnit,
      rateHeavyTruck: r.heavyTruckPerUnit,
      rateServiceVan: r.serviceVanPerUnit,
      ratePacking: r.packingPerHour,
      rateAssembly: r.assemblyPerHour
    };
    Object.entries(map).forEach(([id,val])=>{
      const el = q(id);
      if (el){
        el.value = (typeof val!=='undefined' ? val : '');
        // valfritt highlight
        el.classList.add('input-flash');
        setTimeout(()=> el.classList.remove('input-flash'), 650);
      }
    });
    const vatEl = q('vatPercent'); if (vatEl) vatEl.value = typeof d.vatPercent!=='undefined' ? d.vatPercent : 25;
    const custEl = q('customerType'); if (custEl) custEl.value = d.customerType || 'Företag';
  }

  function readUIToProfile(profile){
    if (!profile || !profile.data) return profile;
    const d = profile.data; const r = d.rates || {};
    r.moverPerHour      = Number(q('rateMover')?.value || r.moverPerHour || 0);
    r.driverPerHour     = Number(q('rateDriver')?.value || r.driverPerHour || 0);
    r.lightTruckPerUnit = Number(q('rateLightTruck')?.value || r.lightTruckPerUnit || 0);
    r.heavyTruckPerUnit = Number(q('rateHeavyTruck')?.value || r.heavyTruckPerUnit || 0);
    r.serviceVanPerUnit = Number(q('rateServiceVan')?.value || r.serviceVanPerUnit || 0);
    r.packingPerHour    = Number(q('ratePacking')?.value || r.packingPerHour || 0);
    r.assemblyPerHour   = Number(q('rateAssembly')?.value || r.assemblyPerHour || 0);
    d.rates = r;
    const vatEl = q('vatPercent'); if (vatEl) d.vatPercent = Number(vatEl.value || d.vatPercent || 25);
    const custEl = q('customerType'); if (custEl) d.customerType = custEl.value || d.customerType || 'Företag';
    return profile;
  }

  // Dirty-state (aktivera Spara-knappen)
  function markDirty(){
    const saveBtn = document.getElementById('btnSaveProfile');
    if (saveBtn) saveBtn.disabled = false;
  }
  function attachRateListeners(){
    ['rateMover','rateDriver','rateLightTruck','rateHeavyTruck','rateServiceVan','ratePacking','rateAssembly','vatPercent','customerType'].forEach(id=>{
      const el = q(id); if (!el) return;
      el.addEventListener('input', markDirty);
      el.addEventListener('change', markDirty);
    });
  }

  // ===== Export / Import (globala) =====
  async function exportSelectedProfile(){
    const name = getSelected();
    const list = getProfiles();
    let obj = list.find(p=>p && p.name===name);
    if (!obj){ obj = { name: name||'profil', data: defaultProfileData() }; }
    const blob = new Blob([JSON.stringify(obj,null,2)], { type:'application/json' });
    const fileName = (name||'profil')+'.json';
    try{
      if (window.showSaveFilePicker){
        const h = await window.showSaveFilePicker({ suggestedName:fileName, types:[{ description:'JSON', accept:{ 'application/json':['.json'] } }] });
        const w = await h.createWritable(); await w.write(blob); await w.close();
        showToast('Profil exporterad via File System Access.','success'); return;
      }
    }catch(e){ console.warn('FSA export misslyckades', e); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    showToast('Profil exporterad som nedladdning.','success');
  }

  async function importProfileFileReplace(){
    try{
      let file;
      if (window.showOpenFilePicker){
        const [h] = await window.showOpenFilePicker({ types:[{ description:'JSON', accept:{ 'application/json':['.json'] } }] });
        file = await h.getFile();
      } else {
        const input = document.getElementById('fileImportProfile'); input.value='';
        const p = new Promise(res=>{ input.onchange = ()=> res(input.files && input.files[0]); });
        input.click(); file = await p;
      }
      if (!file){ showToast('Ingen fil vald.','error'); return; }
      const text = await file.text(); let obj;
      try{ obj = JSON.parse(text); } catch(e){ showToast('Ogiltig JSON.','error'); return; }
      if (!obj || !obj.name || !obj.data){ showToast('JSON saknar fält (name, data).','error'); return; }
      const list = getProfiles(); const idx = list.findIndex(p=>p && p.name===obj.name);
      if (idx>=0){ list[idx] = obj; } else { list.push(obj); }
      setProfiles(list); setSelected(obj.name); renderProfileList(list, obj.name); onProfileSelected(obj);
      applyProfileToUI(obj);             // Viktigt: visa priser direkt
      // Valfritt: nollställ också efter import
      // resetTaskUI();
      showToast('Profil importerad.','success');
      // Nollställ Spara-knappen
      const saveBtn = document.getElementById('btnSaveProfile');
      if (saveBtn) saveBtn.disabled = true;
    } catch(e){ console.warn('Import misslyckades', e); showToast('Import misslyckades.','error'); }
  }
  window.exportSelectedProfile = exportSelectedProfile;
  window.importProfileFileReplace = importProfileFileReplace;

  // ===== PDF-offert =====
  function bindPDFButton(){
    const btn = document.getElementById('exportBtn'); if (!btn) return;
    btn.addEventListener('click', ()=>{
      const { jsPDF } = window.jspdf || {};
      if (!jsPDF){ showToast('jsPDF saknas – kan inte skapa PDF.','error'); return; }
      const doc = new jsPDF();
      doc.setFontSize(16); doc.text('Offert', 15, 20);
      const name = getSelected() || ''; doc.setFontSize(12); doc.text('Profil: '+name, 15, 30);
      doc.save('offert.pdf'); showToast('PDF skapad.','success');
    });
  }

  // ===== Beräkna/Nollställ (enkelt exempel) =====
  function attachCalcButtons(){
    const calcBtn = document.getElementById('calcPriceBtn');
    const resetBtn = document.getElementById('resetTaskBtn');
    if (calcBtn){
      calcBtn.addEventListener('click', ()=>{
        const d = {
          moverHours:       Number(document.getElementById('moverHours')?.value||0),
          driverHours:      Number(document.getElementById('driverHours')?.value||0),
          lightTruckCount:  Number(document.getElementById('lightTruckCount')?.value||0),
          heavyTruckCount:  Number(document.getElementById('heavyTruckCount')?.value||0),
          serviceVanCount:  Number(document.getElementById('serviceVanCount')?.value||0),
          packingHours:     Number(document.getElementById('packingHours')?.value||0),
          assemblyHours:    Number(document.getElementById('assemblyHours')?.value||0),
        };
        const list = getProfiles(); const p = list.find(x=>x && x.name===getSelected()) || { data: defaultProfileData() };
        const r = p.data.rates||{};
        const exVAT = d.moverHours*r.moverPerHour + d.driverHours*r.driverPerHour + d.lightTruckCount*r.lightTruckPerUnit +
                      d.heavyTruckCount*r.heavyTruckPerUnit + d.serviceVanCount*r.serviceVanPerUnit +
                      d.packingHours*r.packingPerHour + d.assemblyHours*r.assemblyPerHour;
        const vat = exVAT*(Number(p.data.vatPercent||25)/100);
        const incVAT = exVAT+vat;

        const rutBase = (d.moverHours*r.moverPerHour + d.driverHours*r.driverPerHour + d.packingHours*r.packingPerHour + d.assemblyHours*r.assemblyPerHour)
                        * (1+Number(p.data.vatPercent||25)/100);
        const rutSpace = Number(document.getElementById('rutSpace')?.value||0);
        const rutDed = Math.min(rutBase*0.5, rutSpace);

        document.getElementById('sumExVat').textContent    = `${Math.round(exVAT)} kr`;
        document.getElementById('sumVat').textContent      = `${Math.round(vat)} kr`;
        document.getElementById('sumIncVat').textContent   = `${Math.round(incVAT)} kr`;
        document.getElementById('rutBase').textContent     = `${Math.round(rutBase)} kr`;
        document.getElementById('rutDeduction').textContent= `${Math.round(rutDed)} kr`;
        document.getElementById('toPayAfterRut').textContent= `${Math.round(incVAT - rutDed)} kr`;

        showToast('Pris beräknat.','success');
      });
    }
    if (resetBtn){
      resetBtn.addEventListener('click', ()=>{
        resetTaskUI();
        showToast('Uppdrag nollställt.','success');
      });
    }
  }

  // --- NYTT: nollställ uppdragets inmatningar + summering ---
  function resetTaskUI() {
    ['moverHours','driverHours','lightTruckCount','heavyTruckCount','serviceVanCount','packingHours','assemblyHours']
      .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });

    ['sumExVat','sumVat','sumIncVat','rutBase','rutDeduction','toPayAfterRut']
      .forEach(id => { const el = document.getElementById(id); if (el) el.textContent = '0 kr'; });

    const rutSpaceEl = document.getElementById('rutSpace');
    if (rutSpaceEl) rutSpaceEl.value = '';
  }

  // ===== Diff-funktioner (visa ändringar före sparning) =====
  function getSelectedProfileObject() {
    const name = getSelected();
    if (!name) return null;
    const list = getProfiles();
    const idx = list.findIndex(p => p && p.name === name);
    return idx >= 0 ? { list, idx, obj: list[idx] } : null;
  }
  function buildProfileDiff(oldObj, newObj) {
    const fields = [
      { key: 'rates.moverPerHour',      label: 'Flyttpersonal (kr/timme)' },
      { key: 'rates.driverPerHour',     label: 'Chaufför (kr/timme)' },
      { key: 'rates.lightTruckPerUnit', label: 'Lätt lastbil (kr/st)' },
      { key: 'rates.heavyTruckPerUnit', label: 'Tung lastbil (kr/st)' },
      { key: 'rates.serviceVanPerUnit', label: 'Servicebil (kr/st)' },
      { key: 'rates.packingPerHour',    label: 'Packning (kr/timme)' },
      { key: 'rates.assemblyPerHour',   label: 'Montering (kr/timme)' },
      { key: 'vatPercent',              label: 'Moms (%)' },
      { key: 'customerType',            label: 'Kundtyp' }
    ];
    const getVal = (obj, path) => path.split('.').reduce((acc, k) => (acc ? acc[k] : undefined), obj.data);
    const diffs = [];
    fields.forEach(f => {
      const oldVal = getVal(oldObj, f.key);
      const newVal = getVal(newObj, f.key);
      if (oldVal !== newVal) diffs.push({ field: f.label, oldValue: oldVal, newValue: newVal });
    });
    return diffs;
  }
  let __pendingDiff = null;

  function openDiffModal(diffs) {
    const overlay = document.getElementById('diffModal');
    const listDiv = document.getElementById('diffList');
    if (!overlay || !listDiv) return;
    listDiv.innerHTML = '';
    if (!diffs.length) {
      listDiv.innerHTML = '<p>Inga ändringar upptäckta.</p>';
    } else {
      diffs.forEach(d => {
        const item = document.createElement('div');
        item.className = 'diff-item';
        item.innerHTML = `
          <div class="diff-field">${d.field}</div>
          <div class="diff-values">
            <div class="diff-old"><strong>Före:</strong> ${d.oldValue}</div>
            <div class="diff-new"><strong>Efter:</strong> ${d.newValue}</div>
          </div>`;
        listDiv.appendChild(item);
      });
    }
    overlay.classList.add('is-open'); overlay.style.display='flex'; document.body.style.overflow='hidden';
    // Koppla knappar (reset listeners genom kloning)
    const confirmBtn = document.getElementById('confirmSaveBtn');
    const cancelBtn = document.getElementById('cancelSaveBtn');
    if (confirmBtn){
      const n = confirmBtn.cloneNode(true);
      confirmBtn.parentNode.replaceChild(n, confirmBtn);
      n.addEventListener('click', performSaveAfterDiff);
    }
    if (cancelBtn){
      const m = cancelBtn.cloneNode(true);
      cancelBtn.parentNode.replaceChild(m, cancelBtn);
      m.addEventListener('click', closeDiffModal);
    }
  }
  function closeDiffModal() {
    const overlay = document.getElementById('diffModal');
    if (!overlay) return;
    overlay.classList.remove('is-open'); overlay.style.display='none'; document.body.style.overflow='';
  }
  function saveCurrentProfileWithDiff() {
    const selected = getSelectedProfileObject();
    if (!selected) { showToast('Ingen vald profil.', 'error'); return; }
    const oldObj = JSON.parse(JSON.stringify(selected.obj));
    const newObj = JSON.parse(JSON.stringify(selected.obj));
    readUIToProfile(newObj);
    const diffs = buildProfileDiff(oldObj, newObj);
    if (!diffs.length) { showToast('Inga ändringar att spara.', 'success'); return; }
    __pendingDiff = { selected, newObj };
    openDiffModal(diffs);
  }
  function performSaveAfterDiff() {
    if (!__pendingDiff){ closeDiffModal(); return; }
    const { selected, newObj } = __pendingDiff;
    selected.list[selected.idx] = newObj;
    setProfiles(selected.list);
    setSelected(newObj.name);
    renderProfileList(selected.list, newObj.name);
    onProfileSelected(newObj);
    applyProfileToUI(newObj); // Viktigt: visa priser direkt
    closeDiffModal();
    __pendingDiff = null;
    showToast(`Profilen "${newObj.name}" har sparats.`, 'success');
    const saveBtn = document.getElementById('btnSaveProfile');
    if (saveBtn) saveBtn.disabled = true;
  }

  // --- NYTT: när en profil är vald, skriv ut data i formuläret ---
  document.addEventListener('movator:profileSelected', (ev) => {
    const profile = ev.detail;
    try { applyProfileToUI(profile); } catch(e) { console.warn('applyProfileToUI fail', e); }
  });

  // ===== Init =====
  document.addEventListener('DOMContentLoaded', ()=>{
    attachOverlayClose();
    ensureDefaults();
    attachProfileSelectBinding();
    attachNewProfileButton();
    attachDuplicateButton();
    attachDeleteButton();
    attachRateListeners();
    bindMenu();
    bindPDFButton();
    attachCalcButtons();

    // Koppla Spara-profil → diff-flöde
    const saveBtn = document.getElementById('btnSaveProfile');
    if (saveBtn){
      saveBtn.addEventListener('click', (e)=>{
        e.preventDefault();
        saveCurrentProfileWithDiff();
      });
    }

    // Volym-knappar (enkel demo)
    const cbmBtn = document.getElementById('calcCbmBtn');
    const suggestBtn = document.getElementById('suggestVehicleBtn');
    if (cbmBtn){
      cbmBtn.addEventListener('click', ()=>{
        const area = Number(document.getElementById('areaSqm')?.value||0);
        const boxes = Number(document.getElementById('boxCount')?.value||0);
        const boxCbm = Number(document.getElementById('boxCbm')?.value||0.07); // default 0,07 m³ per låda (exempel)
        const ws = Number(document.getElementById('workstationCount')?.value||0);
        const wsCbm = Number(document.getElementById('workstationCbm')?.value||1.2); // exempel
        const len = Number(document.getElementById('lenM')?.value||0);
        const wid = Number(document.getElementById('widM')?.value||0);
        const hei = Number(document.getElementById('heiM')?.value||0);

        const boxVol = boxes*boxCbm;
        const wsVol = ws*wsCbm;
        const roomVol = (len>0 && wid>0 && hei>0) ? (len*wid*hei) : 0;
        const estimate = Math.max(0, Math.round((area*0.3 + boxVol + wsVol + roomVol) * 10) / 10); // enkel tumregel

        document.getElementById('estimatedCbm').textContent = `${estimate} m³`;
        showToast('m³ beräknad.','success');
      });
    }
    if (suggestBtn){
      suggestBtn.addEventListener('click', ()=>{
        const txt = document.getElementById('estimatedCbm').textContent||'0 m³';
        const num = Number((txt.split(' ')[0]).replace(',', '.')) || 0;
        let suggestion = 'Servicebil';
        if (num > 10 && num <= 20) suggestion = 'Lätt lastbil';
        else if (num > 20) suggestion = 'Tung lastbil';
        showToast(`Föreslaget fordon: ${suggestion}`,'success');
      });
    }
  });
})();
