/**
 * Hatchery Egg Tray Dispatch Calculator, Daily History & Cold Room Pulse Integration
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- TRAY CONFIGURATION ---
  const TRAY_TYPES = {
    CM: { name: 'ถาด CM', capacity: 165, color: '#3b82f6', maxWeight: 49.9, defaultAge: '37-39' },
    HT: { name: 'ถาด HT', capacity: 150, color: '#10b981', minWeight: 50.0, maxWeight: 54.9, defaultAge: '38-50' },
    PR: { name: 'ถาด PR', capacity: 150, color: '#f59e0b', minWeight: 55.0, defaultAge: '51+' }
  };

  // --- STATE ---
  let isManualOverride = false;
  let isCloudflareD1Connected = false;
  let batchList = JSON.parse(localStorage.getItem('hatchery_dispatch_batch')) || [];
  let dailyHistory = JSON.parse(localStorage.getItem('hatchery_daily_history')) || [];
  let currentActiveModalRecord = null;

  // --- DOM ELEMENTS ---
  const form = document.getElementById('trayCalcForm');
  const receiveDateInput = document.getElementById('receiveDate');
  const flockSelect = document.getElementById('flockSelect');
  const houseSelect = document.getElementById('houseSelect');
  const ageSelect = document.getElementById('ageSelect');
  const totalEggsInput = document.getElementById('totalEggs');
  const avgWeightInput = document.getElementById('avgWeight');

  const trayRadios = document.getElementsByName('trayType');
  const autoRecommendNotice = document.getElementById('autoRecommendNotice');

  // DB Status Elements
  const dbStatusBadge = document.getElementById('dbStatusBadge');
  const dbStatusText = document.getElementById('dbStatusText');

  // Result Elements
  const recommendedTrayName = document.getElementById('recommendedTrayName');
  const recommendedTrayCap = document.getElementById('recommendedTrayCap');
  const totalTraysResult = document.getElementById('totalTraysResult');
  const fullTraysResult = document.getElementById('fullTraysResult');
  const remainderEggsResult = document.getElementById('remainderEggsResult');
  const calcDetailNote = document.getElementById('calcDetailNote');
  const breakdownTrayType = document.getElementById('breakdownTrayType');

  // Table & Summary Elements
  const dispatchTableBody = document.getElementById('dispatchTableBody');
  const emptyState = document.getElementById('emptyState');
  const totalCmSummary = document.getElementById('totalCmSummary');
  const totalHtSummary = document.getElementById('totalHtSummary');
  const totalPrSummary = document.getElementById('totalPrSummary');

  // Tab Elements
  const navTabs = document.querySelectorAll('.nav-tab');
  const tabContents = document.querySelectorAll('.tab-content');
  const historyBadgeCount = document.getElementById('historyBadgeCount');

  // History Tab Elements
  const historyGrid = document.getElementById('historyGrid');
  const historyEmptyState = document.getElementById('historyEmptyState');
  const historySearchInput = document.getElementById('historySearchInput');
  const historyDateFilter = document.getElementById('historyDateFilter');
  const btnResetHistoryFilter = document.getElementById('btnResetHistoryFilter');

  // Cold Room Pulse Elements
  const coldTotalEggs = document.getElementById('coldTotalEggs');
  const coldTotalTrays = document.getElementById('coldTotalTrays');
  const coldHtCmTotalTrays = document.getElementById('coldHtCmTotalTrays');
  const coldHtCmTotalEggs = document.getElementById('coldHtCmTotalEggs');
  const coldHtDetail = document.getElementById('coldHtDetail');
  const coldCmDetail = document.getElementById('coldCmDetail');
  const coldPrTotalTrays = document.getElementById('coldPrTotalTrays');
  const coldPrTotalEggs = document.getElementById('coldPrTotalEggs');
  const coldPrDetail = document.getElementById('coldPrDetail');
  const coldRoomTableBody = document.getElementById('coldRoomTableBody');
  const coldRoomEmptyState = document.getElementById('coldRoomEmptyState');
  const btnRefreshColdRoom = document.getElementById('btnRefreshColdRoom');
  const btnPrintColdReport = document.getElementById('btnPrintColdReport');

  // Modal Elements
  const historyModal = document.getElementById('historyModal');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const modalHistoryTitle = document.getElementById('modalHistoryTitle');
  const modalHistoryTableBody = document.getElementById('modalHistoryTableBody');
  const modalHistorySummary = document.getElementById('modalHistorySummary');
  const btnRestoreHistoryModal = document.getElementById('btnRestoreHistoryModal');
  const btnPrintHistoryModal = document.getElementById('btnPrintHistoryModal');

  // Print Slip Elements
  const printSlipHeaderTitle = document.getElementById('printSlipHeaderTitle');
  const printSlipTableHeader = document.getElementById('printSlipTableHeader');
  const slipDate = document.getElementById('slipDate');
  const slipTableBody = document.getElementById('slipTableBody');
  const slipSummaryText = document.getElementById('slipSummaryText');

  // Set default date to today
  const today = new Date().toISOString().split('T')[0];
  receiveDateInput.value = today;

  // --- TAB NAVIGATION ---
  navTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.getAttribute('data-tab');
      navTabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));

      tab.classList.add('active');
      document.getElementById(targetTab).classList.add('active');

      if (targetTab === 'tabHistory') {
        renderHistoryGrid();
      } else if (targetTab === 'tabColdRoom') {
        renderColdRoomPulse();
      }
    });
  });

  // --- FORM EVENT LISTENERS ---
  form.addEventListener('input', handleFormInput);
  form.addEventListener('change', handleFormInput);

  ageSelect.addEventListener('change', () => {
    if (!isManualOverride) {
      recommendTrayByAgeOrWeight();
    }
    calculate();
  });

  avgWeightInput.addEventListener('input', () => {
    recommendTrayByAgeOrWeight();
    calculate();
  });

  trayRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      isManualOverride = true;
      if (autoRecommendNotice) {
        autoRecommendNotice.innerHTML = `<i class="fa-solid fa-hand-pointer"></i> เลือกแบบกำหนดเอง`;
        autoRecommendNotice.style.color = 'var(--text-muted)';
      }
      calculate();
    });
  });

  document.getElementById('btnAddToList').addEventListener('click', addCurrentToList);
  document.getElementById('btnClearList').addEventListener('click', clearBatchList);
  document.getElementById('btnPrintSlip').addEventListener('click', prepareAndPrintSlip);
  document.getElementById('btnSaveHistory').addEventListener('click', saveCurrentBatchToDailyHistory);

  // History Tab Listeners
  historySearchInput.addEventListener('input', renderHistoryGrid);
  historyDateFilter.addEventListener('change', renderHistoryGrid);
  btnResetHistoryFilter.addEventListener('click', () => {
    historySearchInput.value = '';
    historyDateFilter.value = '';
    renderHistoryGrid();
  });
  document.getElementById('btnClearAllHistory').addEventListener('click', clearAllHistory);

  // Cold Room Pulse Listeners
  btnRefreshColdRoom.addEventListener('click', () => {
    renderColdRoomPulse();
    showToast('รีเฟรชข้อมูลชีพจรห้องเย็นเรียบร้อยแล้ว ❄️', 'success');
  });
  btnPrintColdReport.addEventListener('click', printColdRoomReport);

  // Modal Listeners
  btnCloseModal.addEventListener('click', closeModal);
  historyModal.addEventListener('click', (e) => {
    if (e.target === historyModal) closeModal();
  });
  btnRestoreHistoryModal.addEventListener('click', restoreCurrentModalToBatch);
  btnPrintHistoryModal.addEventListener('click', printCurrentModalHistory);

  // Initialize
  recommendTrayByAgeOrWeight();
  calculate();
  renderBatchTable();
  updateHistoryBadge();
  fetchCloudflareD1History();

  // --- CLOUDFLARE D1 INTEGRATION ---

  async function fetchCloudflareD1History() {
    try {
      const res = await fetch('/api/dispatches');
      if (!res.ok) throw new Error('Not running on Cloudflare Pages or API unavailable');
      const json = await res.json();

      if (json.success && json.mode === 'd1') {
        isCloudflareD1Connected = true;
        dailyHistory = json.data;
        saveDailyHistoryStorage();
        updateHistoryBadge();
        updateDbStatusUI(true, 'Cloudflare D1 Database Active');
        renderColdRoomPulse();
      } else {
        updateDbStatusUI(false, 'Local Storage Mode');
      }
    } catch (e) {
      updateDbStatusUI(false, 'Local Storage Mode');
    }
  }

  function updateDbStatusUI(isD1, labelText) {
    if (dbStatusBadge && dbStatusText) {
      if (isD1) {
        dbStatusBadge.style.background = 'rgba(16, 185, 129, 0.15)';
        dbStatusBadge.style.borderColor = 'rgba(16, 185, 129, 0.4)';
        dbStatusBadge.style.color = '#34d399';
        dbStatusText.textContent = `🟢 ${labelText}`;
      } else {
        dbStatusBadge.style.background = 'rgba(245, 158, 11, 0.15)';
        dbStatusBadge.style.borderColor = 'rgba(245, 158, 11, 0.4)';
        dbStatusBadge.style.color = '#fbbf24';
        dbStatusText.textContent = `🟡 ${labelText}`;
      }
    }
  }

  // --- LOGIC FUNCTIONS ---

  function recommendTrayByAgeOrWeight() {
    const weightVal = parseFloat(avgWeightInput.value);
    const ageVal = ageSelect.value;
    let recommended = 'CM';

    if (!isNaN(weightVal) && weightVal > 0) {
      if (weightVal <= 49.9) {
        recommended = 'CM';
      } else if (weightVal >= 50.0 && weightVal <= 54.9) {
        recommended = 'HT';
      } else if (weightVal >= 55.0) {
        recommended = 'PR';
      }
    } else {
      if (ageVal === '37-39' || ageVal === '<37') {
        recommended = 'CM';
      } else if (ageVal === '38-50') {
        recommended = 'HT';
      } else if (ageVal === '51+') {
        recommended = 'PR';
      }
    }

    const targetRadio = document.getElementById(`tray_${recommended.toLowerCase()}`);
    if (targetRadio && !isManualOverride) {
      targetRadio.checked = true;
      if (autoRecommendNotice) {
        autoRecommendNotice.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> แนะนำให้อัตโนมัติ (ถาด ${recommended})`;
        autoRecommendNotice.style.color = 'var(--accent-emerald)';
      }
    }
  }

  function handleFormInput(e) {
    if (e.target.id === 'avgWeight' || e.target.id === 'ageSelect') {
      recommendTrayByAgeOrWeight();
    }
    calculate();
  }

  function calculate() {
    const totalEggs = parseInt(totalEggsInput.value) || 0;
    const selectedTrayKey = getSelectedTrayType();
    const trayInfo = TRAY_TYPES[selectedTrayKey];

    if (totalEggs <= 0) {
      updateResultUI({
        trayName: trayInfo.name,
        capacity: trayInfo.capacity,
        totalTrays: 0,
        fullTrays: 0,
        remainder: 0,
        note: 'กรุณาระบุจำนวนฟองไข่เพื่อคำนวณ'
      });
      return;
    }

    const capacity = trayInfo.capacity;
    const fullTrays = Math.floor(totalEggs / capacity);
    const remainder = totalEggs % capacity;
    const totalTrays = remainder > 0 ? fullTrays + 1 : fullTrays;

    let noteText = '';
    if (remainder > 0) {
      noteText = `ถาดเต็ม ${fullTrays.toLocaleString()} ถาด + ถาดที่เหลือใส่เศษ ${remainder.toLocaleString()} ฟอง (คิดเป็น 1 ถาด) = รวม ${totalTrays.toLocaleString()} ถาด`;
    } else {
      noteText = `ใส่ถาดเต็มจำนวนพอดี ${fullTrays.toLocaleString()} ถาด (ไม่มีเศษเหลือ)`;
    }

    updateResultUI({
      trayName: trayInfo.name,
      capacity: capacity,
      totalTrays: totalTrays,
      fullTrays: fullTrays,
      remainder: remainder,
      note: noteText,
      trayKey: selectedTrayKey
    });
  }

  function getSelectedTrayType() {
    for (const radio of trayRadios) {
      if (radio.checked) {
        return radio.value;
      }
    }
    return 'CM';
  }

  function updateResultUI({ trayName, capacity, totalTrays, fullTrays, remainder, note, trayKey }) {
    recommendedTrayName.textContent = trayName;
    recommendedTrayCap.textContent = `จุ ${capacity} ฟอง/ถาด`;
    totalTraysResult.textContent = totalTrays.toLocaleString();
    fullTraysResult.textContent = fullTrays.toLocaleString();
    remainderEggsResult.textContent = remainder.toLocaleString();
    calcDetailNote.textContent = note;
    breakdownTrayType.textContent = `${trayName} (จุ ${capacity} ฟอง)`;

    const banner = document.getElementById('trayBanner');
    const trayIcon = document.getElementById('trayIcon');
    if (banner && trayIcon) {
      if (trayKey === 'CM') {
        banner.style.borderColor = 'rgba(59, 130, 246, 0.4)';
        trayIcon.style.background = 'var(--tray-cm)';
        trayIcon.innerHTML = '<i class="fa-solid fa-egg"></i>';
      } else if (trayKey === 'HT') {
        banner.style.borderColor = 'rgba(16, 185, 129, 0.4)';
        trayIcon.style.background = 'var(--tray-ht)';
        trayIcon.innerHTML = '<i class="fa-solid fa-boxes-stacked"></i>';
      } else if (trayKey === 'PR') {
        banner.style.borderColor = 'rgba(245, 158, 11, 0.4)';
        trayIcon.style.background = 'var(--tray-pr)';
        trayIcon.innerHTML = '<i class="fa-solid fa-cubes"></i>';
      }
    }
  }

  function addCurrentToList() {
    const totalEggs = parseInt(totalEggsInput.value) || 0;
    if (totalEggs <= 0) {
      showToast('กรุณาระบุจำนวนฟองไข่ให้ถูกต้อง', 'error');
      return;
    }

    const selectedTrayKey = getSelectedTrayType();
    const trayInfo = TRAY_TYPES[selectedTrayKey];
    const fullTrays = Math.floor(totalEggs / trayInfo.capacity);
    const remainder = totalEggs % trayInfo.capacity;
    const totalTrays = remainder > 0 ? fullTrays + 1 : fullTrays;
    const weightVal = parseFloat(avgWeightInput.value) || 0;

    const newItem = {
      id: Date.now(),
      date: receiveDateInput.value,
      flock: flockSelect.value,
      house: houseSelect.value,
      age: ageSelect.value,
      totalEggs: totalEggs,
      avgWeight: weightVal,
      trayKey: selectedTrayKey,
      trayName: trayInfo.name,
      capacity: trayInfo.capacity,
      fullTrays: fullTrays,
      remainder: remainder,
      totalTrays: totalTrays
    };

    batchList.push(newItem);
    saveBatchList();
    renderBatchTable();
    showToast(`เพิ่มรายการ เล้า ${newItem.house} (ฝูง ${newItem.flock}) เรียบร้อยแล้ว`, 'success');
  }

  function saveBatchList() {
    localStorage.setItem('hatchery_dispatch_batch', JSON.stringify(batchList));
  }

  function renderBatchTable() {
    dispatchTableBody.innerHTML = '';
    
    if (batchList.length === 0) {
      emptyState.style.display = 'block';
      document.getElementById('dispatchTableWrapper').style.display = 'none';
      updateBatchSummary(0, 0, 0);
      return;
    }

    emptyState.style.display = 'none';
    document.getElementById('dispatchTableWrapper').style.display = 'block';

    let totalCM = 0;
    let totalHT = 0;
    let totalPR = 0;

    batchList.forEach((item, index) => {
      if (item.trayKey === 'CM') totalCM += item.totalTrays;
      if (item.trayKey === 'HT') totalHT += item.totalTrays;
      if (item.trayKey === 'PR') totalPR += item.totalTrays;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${index + 1}</td>
        <td>${formatDateThai(item.date)}</td>
        <td>ฝูง ${item.flock}</td>
        <td>เล้า ${item.house}</td>
        <td>${item.age} WK</td>
        <td>${item.totalEggs.toLocaleString()} ฟอง</td>
        <td>${item.avgWeight > 0 ? item.avgWeight + ' g' : '-'}</td>
        <td><span class="badge-tray ${item.trayKey.toLowerCase()}">${item.trayName}</span></td>
        <td><strong>${item.totalTrays.toLocaleString()}</strong> ถาด <span style="font-size:0.75rem; color:var(--text-dim);">(${item.fullTrays}เต็ม + เศษ${item.remainder})</span></td>
        <td>
          <button class="btn btn-danger" style="padding: 4px 10px; font-size: 0.8rem;" onclick="deleteBatchItem(${item.id})">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </td>
      `;
      dispatchTableBody.appendChild(tr);
    });

    updateBatchSummary(totalCM, totalHT, totalPR);
  }

  function updateBatchSummary(cm, ht, pr) {
    totalCmSummary.textContent = cm.toLocaleString();
    totalHtSummary.textContent = ht.toLocaleString();
    totalPrSummary.textContent = pr.toLocaleString();
  }

  window.deleteBatchItem = function(id) {
    batchList = batchList.filter(item => item.id !== id);
    saveBatchList();
    renderBatchTable();
    showToast('ลบรายการเรียบร้อยแล้ว', 'success');
  };

  function clearBatchList() {
    if (batchList.length === 0) return;
    if (confirm('คุณต้องการล้างรายการจัดส่งทั้งหมดในตารางใช่หรือไม่?')) {
      batchList = [];
      saveBatchList();
      renderBatchTable();
      showToast('ล้างรายการทั้งหมดเรียบร้อยแล้ว', 'success');
    }
  }

  // --- DAILY HISTORY LOGIC ---

  async function saveCurrentBatchToDailyHistory() {
    if (batchList.length === 0) {
      showToast('ไม่มีรายการจัดส่งให้บันทึก กรุณาเพิ่มรายการลงในตารางก่อน', 'error');
      return;
    }

    const recordDate = batchList[0].date;
    const existingIndex = dailyHistory.findIndex(h => h.date === recordDate);

    let totalCM = 0, totalHT = 0, totalPR = 0, totalEggs = 0;
    batchList.forEach(item => {
      if (item.trayKey === 'CM') totalCM += item.totalTrays;
      if (item.trayKey === 'HT') totalHT += item.totalTrays;
      if (item.trayKey === 'PR') totalPR += item.totalTrays;
      totalEggs += item.totalEggs;
    });

    const historyRecord = {
      id: existingIndex >= 0 ? dailyHistory[existingIndex].id : Date.now(),
      date: recordDate,
      savedAt: new Date().toLocaleString('th-TH'),
      totalItems: batchList.length,
      totalEggs: totalEggs,
      totalCM: totalCM,
      totalHT: totalHT,
      totalPR: totalPR,
      totalAllTrays: totalCM + totalHT + totalPR,
      items: JSON.parse(JSON.stringify(batchList))
    };

    if (existingIndex >= 0) {
      dailyHistory[existingIndex] = historyRecord;
    } else {
      dailyHistory.unshift(historyRecord);
    }

    saveDailyHistoryStorage();
    updateHistoryBadge();
    renderColdRoomPulse();

    // Try Syncing to Cloudflare D1
    try {
      const res = await fetch('/api/dispatches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: recordDate, items: batchList })
      });

      if (res.ok) {
        const result = await res.json();
        if (result.success) {
          showToast(`บันทึกประวัติประจำวันที่ ${formatDateThai(recordDate)} ลง Cloudflare D1 สำเร็จ! ☁️`, 'success');
          updateDbStatusUI(true, 'Cloudflare D1 Synced');
          return;
        }
      }
    } catch (e) {
      // Local fallback
    }

    showToast(`บันทึกประวัติประจำวันที่ ${formatDateThai(recordDate)} ลงเครื่องเรียบร้อยแล้ว`, 'success');
  }

  function saveDailyHistoryStorage() {
    localStorage.setItem('hatchery_daily_history', JSON.stringify(dailyHistory));
  }

  function updateHistoryBadge() {
    historyBadgeCount.textContent = dailyHistory.length;
  }

  function renderHistoryGrid() {
    historyGrid.innerHTML = '';
    const searchQuery = historySearchInput.value.trim().toLowerCase();
    const filterDate = historyDateFilter.value;

    let filtered = dailyHistory.filter(record => {
      const matchDateFilter = !filterDate || record.date === filterDate;
      const dateText = formatDateThai(record.date).toLowerCase();
      const matchSearch = !searchQuery || 
        dateText.includes(searchQuery) || 
        record.date.includes(searchQuery) ||
        record.items.some(it => `ฝูง${it.flock}`.includes(searchQuery) || `เล้า${it.house}`.includes(searchQuery));
      return matchDateFilter && matchSearch;
    });

    if (filtered.length === 0) {
      historyEmptyState.style.display = 'block';
      return;
    }

    historyEmptyState.style.display = 'none';

    filtered.forEach(record => {
      const card = document.createElement('div');
      card.className = 'history-date-card';
      card.innerHTML = `
        <div class="history-card-header">
          <div class="history-date-title">
            <i class="fa-regular fa-calendar-check"></i>
            <span>${formatDateThai(record.date)}</span>
          </div>
          <span class="history-items-count">${record.totalItems} เล้า/รายการ</span>
        </div>

        <div class="history-stats-row">
          <div class="history-stat-box">
            <span class="history-stat-label">จำนวนไข่รวม</span>
            <span class="history-stat-value">${record.totalEggs.toLocaleString()} <span style="font-size:0.75rem">ฟอง</span></span>
          </div>
          <div class="history-stat-box">
            <span class="history-stat-label">รวมถาดทั้งหมด</span>
            <span class="history-stat-value" style="color:var(--accent-emerald)">${record.totalAllTrays.toLocaleString()} <span style="font-size:0.75rem">ถาด</span></span>
          </div>
        </div>

        <div class="history-trays-breakdown">
          <span class="badge-tray cm">ถาด CM: ${record.totalCM.toLocaleString()} ถาด</span>
          <span class="badge-tray ht">ถาด HT: ${record.totalHT.toLocaleString()} ถาด</span>
          <span class="badge-tray pr">ถาด PR: ${record.totalPR.toLocaleString()} ถาด</span>
        </div>

        <div class="history-actions">
          <button class="btn btn-secondary" onclick="openHistoryDetails(${record.id})">
            <i class="fa-solid fa-eye"></i> ดูรายละเอียด
          </button>
          <button class="btn btn-primary" onclick="printHistorySlip(${record.id})">
            <i class="fa-solid fa-print"></i> พิมพ์ใบสั่งงาน
          </button>
          <button class="btn btn-danger" style="flex:0.3" onclick="deleteHistoryRecord('${record.date}', ${record.id})">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      `;
      historyGrid.appendChild(card);
    });
  }

  // --- COLD ROOM INVENTORY PULSE LOGIC (ชีพจรห้องเย็น) ---

  function renderColdRoomPulse() {
    let sumTotalEggs = 0;
    let sumTotalTrays = 0;

    let htTrays = 0, htEggs = 0;
    let cmTrays = 0, cmEggs = 0;
    let prTrays = 0, prEggs = 0;

    // Aggregate from dailyHistory records
    dailyHistory.forEach(record => {
      record.items.forEach(item => {
        sumTotalEggs += item.totalEggs;
        sumTotalTrays += item.totalTrays;

        if (item.trayKey === 'HT') {
          htTrays += item.totalTrays;
          htEggs += item.totalEggs;
        } else if (item.trayKey === 'CM') {
          cmTrays += item.totalTrays;
          cmEggs += item.totalEggs;
        } else if (item.trayKey === 'PR') {
          prTrays += item.totalTrays;
          prEggs += item.totalEggs;
        }
      });
    });

    const htCmCombinedTrays = htTrays + cmTrays;
    const htCmCombinedEggs = htEggs + cmEggs;

    // Update Header Metric Cards
    coldTotalEggs.innerHTML = `${sumTotalEggs.toLocaleString()} <span style="font-size:1rem; font-weight:400; color:var(--text-muted);">ฟอง</span>`;
    coldTotalTrays.innerHTML = `${sumTotalTrays.toLocaleString()} <span style="font-size:1rem; font-weight:400; color:var(--text-muted);">ถาด</span>`;

    // Update Group 1 (HT + CM Combined)
    coldHtCmTotalTrays.innerHTML = `${htCmCombinedTrays.toLocaleString()} <span style="font-size:0.9rem; font-weight:400">ถาด</span>`;
    coldHtCmTotalEggs.innerHTML = `${htCmCombinedEggs.toLocaleString()} <span style="font-size:0.9rem; font-weight:400">ฟอง</span>`;
    coldHtDetail.textContent = `${htTrays.toLocaleString()} ถาด (${htEggs.toLocaleString()} ฟอง)`;
    coldCmDetail.textContent = `${cmTrays.toLocaleString()} ถาด (${cmEggs.toLocaleString()} ฟอง)`;

    // Update Group 2 (PR Separate)
    coldPrTotalTrays.innerHTML = `${prTrays.toLocaleString()} <span style="font-size:0.9rem; font-weight:400">ถาด</span>`;
    coldPrTotalEggs.innerHTML = `${prEggs.toLocaleString()} <span style="font-size:0.9rem; font-weight:400">ฟอง</span>`;
    coldPrDetail.textContent = `${prTrays.toLocaleString()} ถาด (${prEggs.toLocaleString()} ฟอง)`;

    // Render Cold Room Inventory Table
    coldRoomTableBody.innerHTML = '';
    if (dailyHistory.length === 0) {
      coldRoomEmptyState.style.display = 'block';
      return;
    }

    coldRoomEmptyState.style.display = 'none';

    dailyHistory.forEach((record, index) => {
      let rHtCmTrays = 0, rHtCmEggs = 0;
      let rPrTrays = 0, rPrEggs = 0;

      record.items.forEach(item => {
        if (item.trayKey === 'PR') {
          rPrTrays += item.totalTrays;
          rPrEggs += item.totalEggs;
        } else {
          rHtCmTrays += item.totalTrays;
          rHtCmEggs += item.totalEggs;
        }
      });

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${formatDateThai(record.date)}</strong></td>
        <td>${record.totalEggs.toLocaleString()} ฟอง</td>
        <td><span class="badge-tray ht" style="font-size:0.85rem">${rHtCmTrays.toLocaleString()} ถาด</span></td>
        <td>${rHtCmEggs.toLocaleString()} ฟอง</td>
        <td><span class="badge-tray pr" style="font-size:0.85rem">${rPrTrays.toLocaleString()} ถาด</span></td>
        <td>${rPrEggs.toLocaleString()} ฟอง</td>
        <td><span class="auto-recommend-badge" style="background:rgba(6,182,212,0.15); color:var(--accent-cyan);"><i class="fa-solid fa-snowflake"></i> เก็บรักษา 18-20°C</span></td>
      `;
      coldRoomTableBody.appendChild(tr);
    });
  }

  function printColdRoomReport() {
    if (dailyHistory.length === 0) {
      showToast('ไม่มีข้อมูลในห้องเย็นให้พิมพ์', 'error');
      return;
    }

    let sumEggs = 0, sumTrays = 0, htCmTrays = 0, htCmEggs = 0, prTrays = 0, prEggs = 0;

    dailyHistory.forEach(record => {
      record.items.forEach(item => {
        sumEggs += item.totalEggs;
        sumTrays += item.totalTrays;
        if (item.trayKey === 'PR') {
          prTrays += item.totalTrays;
          prEggs += item.totalEggs;
        } else {
          htCmTrays += item.totalTrays;
          htCmEggs += item.totalEggs;
        }
      });
    });

    if (printSlipHeaderTitle) printSlipHeaderTitle.textContent = 'รายงานสรุปชีพจรห้องเย็นเก็บไข่ (Cold Storage Inventory Pulse Report)';
    slipDate.textContent = formatDateThai(today);

    if (printSlipTableHeader) {
      printSlipTableHeader.innerHTML = `
        <th>วันที่รับเข้า</th>
        <th>รวมไข่ทั้งหมด</th>
        <th>ถาด HT+CM (รวม)</th>
        <th>ไข่ HT+CM</th>
        <th>ถาด PR (แยก)</th>
        <th>ไข่ PR</th>
        <th>รวมถาดทั้งหมด</th>
        <th>สถานะการเก็บรักษา</th>
      `;
    }

    slipTableBody.innerHTML = '';
    dailyHistory.forEach(record => {
      let rHtCmTrays = 0, rHtCmEggs = 0, rPrTrays = 0, rPrEggs = 0;
      record.items.forEach(item => {
        if (item.trayKey === 'PR') {
          rPrTrays += item.totalTrays;
          rPrEggs += item.totalEggs;
        } else {
          rHtCmTrays += item.totalTrays;
          rHtCmEggs += item.totalEggs;
        }
      });

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${formatDateThai(record.date)}</td>
        <td>${record.totalEggs.toLocaleString()} ฟอง</td>
        <td>${rHtCmTrays.toLocaleString()} ถาด</td>
        <td>${rHtCmEggs.toLocaleString()} ฟอง</td>
        <td>${rPrTrays.toLocaleString()} ถาด</td>
        <td>${rPrEggs.toLocaleString()} ฟอง</td>
        <td><strong>${(rHtCmTrays + rPrTrays).toLocaleString()} ถาด</strong></td>
        <td>พร้อมเข้าตู้ฟัก (18-20°C)</td>
      `;
      slipTableBody.appendChild(tr);
    });

    slipSummaryText.innerHTML = `
      <strong>สรุปรวมปริมาณไข่และถาดไข่คงเหลือในห้องเย็น:</strong><br>
      • <strong>กลุ่มถาด HT + CM (รวมกัน):</strong> ${htCmTrays.toLocaleString()} ถาด (จำนวนไข่ ${htCmEggs.toLocaleString()} ฟอง)<br>
      • <strong>กลุ่มถาด PR (แยกต่างหาก):</strong> ${prTrays.toLocaleString()} ถาด (จำนวนไข่ ${prEggs.toLocaleString()} ฟอง)<br>
      <strong>รวมคงเหลือในห้องเย็นทั้งหมด: ${sumTrays.toLocaleString()} ถาด (จำนวนไข่รวมทั้งสิ้น ${sumEggs.toLocaleString()} ฟอง)</strong>
    `;

    window.print();
  }

  // --- MODAL & OTHER HELPERS ---

  window.openHistoryDetails = function(id) {
    const record = dailyHistory.find(r => r.id === id);
    if (!record) return;

    currentActiveModalRecord = record;
    modalHistoryTitle.textContent = `รายละเอียดการจัดส่งประจำวันที่ ${formatDateThai(record.date)}`;

    modalHistoryTableBody.innerHTML = '';
    record.items.forEach((item, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>ฝูง ${item.flock}</td>
        <td>เล้า ${item.house}</td>
        <td>${item.age} WK</td>
        <td>${item.totalEggs.toLocaleString()} ฟอง</td>
        <td>${item.avgWeight > 0 ? item.avgWeight + ' g' : '-'}</td>
        <td><span class="badge-tray ${item.trayKey.toLowerCase()}">${item.trayName}</span></td>
        <td><strong>${item.totalTrays.toLocaleString()} ถาด</strong> (${item.fullTrays}เต็ม + เศษ${item.remainder})</td>
      `;
      modalHistoryTableBody.appendChild(tr);
    });

    modalHistorySummary.innerHTML = `
      <strong>สรุปรวมประเภทถาดเบิกจ่ายประจำวันที่ ${formatDateThai(record.date)}:</strong><br>
      • ถาด CM (165): <strong>${record.totalCM.toLocaleString()}</strong> ถาด | • ถาด HT (150): <strong>${record.totalHT.toLocaleString()}</strong> ถาด | • ถาด PR (150): <strong>${record.totalPR.toLocaleString()}</strong> ถาด<br>
      <strong>รวมถาดจัดส่งทั้งสิ้น: ${record.totalAllTrays.toLocaleString()} ถาด (รวมไข่ ${record.totalEggs.toLocaleString()} ฟอง)</strong>
    `;

    historyModal.classList.add('active');
  };

  function closeModal() {
    historyModal.classList.remove('active');
    currentActiveModalRecord = null;
  }

  function restoreCurrentModalToBatch() {
    if (!currentActiveModalRecord) return;
    if (confirm(`คุณต้องการโหลดรายการของวันที่ ${formatDateThai(currentActiveModalRecord.date)} กลับมาที่ตารางสร้างใบสั่งงานหรือไม่?`)) {
      batchList = JSON.parse(JSON.stringify(currentActiveModalRecord.items));
      saveBatchList();
      renderBatchTable();
      closeModal();
      
      navTabs[0].click();
      showToast('โหลดรายการประวัติย้อนหลังมายังตารางจัดส่งปัจจุบันแล้ว', 'success');
    }
  }

  function printCurrentModalHistory() {
    if (!currentActiveModalRecord) return;
    printHistorySlip(currentActiveModalRecord.id);
  }

  window.printHistorySlip = function(id) {
    const record = dailyHistory.find(r => r.id === id);
    if (!record) return;

    if (printSlipHeaderTitle) printSlipHeaderTitle.textContent = 'ใบสั่งงานเตรียมจัดส่งถาดไข่ไปฟาร์ม (Hatchery Egg Tray Dispatch Slip)';
    slipDate.textContent = formatDateThai(record.date);
    slipTableBody.innerHTML = '';

    record.items.forEach((item, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>ฝูง ${item.flock}</td>
        <td>เล้า ${item.house}</td>
        <td>${item.age} WK</td>
        <td>${item.totalEggs.toLocaleString()}</td>
        <td>${item.avgWeight > 0 ? item.avgWeight + ' กรัม' : '-'}</td>
        <td>${item.trayName} (${item.capacity} ฟอง)</td>
        <td><strong>${item.totalTrays.toLocaleString()} ถาด</strong></td>
        <td>${item.fullTrays} ถาดเต็ม (เศษ ${item.remainder} ฟอง)</td>
      `;
      slipTableBody.appendChild(tr);
    });

    slipSummaryText.innerHTML = `
      <strong>สรุปรวมจำนวนถาดที่คลังต้องเบิกจ่าย (ประวัติวันที่ ${formatDateThai(record.date)}):</strong><br>
      • ถาด CM (จุ 165 ฟอง): <strong>${record.totalCM.toLocaleString()}</strong> ถาด<br>
      • ถาด HT (จุ 150 ฟอง): <strong>${record.totalHT.toLocaleString()}</strong> ถาด<br>
      • ถาด PR (จุ 150 ฟอง): <strong>${record.totalPR.toLocaleString()}</strong> ถาด<br>
      <strong>รวมทั้งสิ้น: ${record.totalAllTrays.toLocaleString()} ถาด (จำนวนไข่รวม ${record.totalEggs.toLocaleString()} ฟอง)</strong>
    `;

    window.print();
  };

  window.deleteHistoryRecord = async function(dateStr, id) {
    const record = dailyHistory.find(r => r.id === id || r.date === dateStr);
    if (!record) return;
    if (confirm(`คุณต้องการลบประวัติของวันที่ ${formatDateThai(record.date)} ใช่หรือไม่?`)) {
      dailyHistory = dailyHistory.filter(r => r.date !== dateStr && r.id !== id);
      saveDailyHistoryStorage();
      updateHistoryBadge();
      renderHistoryGrid();
      renderColdRoomPulse();

      try {
        await fetch(`/api/dispatches?date=${encodeURIComponent(record.date)}`, { method: 'DELETE' });
      } catch (e) {}

      showToast('ลบประวัติเรียบร้อยแล้ว', 'success');
    }
  };

  async function clearAllHistory() {
    if (dailyHistory.length === 0) return;
    if (confirm('คุณต้องการลบประวัติย้อนหลังทั้งหมดในระบบใช่หรือไม่?')) {
      dailyHistory = [];
      saveDailyHistoryStorage();
      updateHistoryBadge();
      renderHistoryGrid();
      renderColdRoomPulse();

      try {
        await fetch('/api/dispatches?all=true', { method: 'DELETE' });
      } catch (e) {}

      showToast('ลบประวัติทั้งหมดเรียบร้อยแล้ว', 'success');
    }
  }

  function prepareAndPrintSlip() {
    if (batchList.length === 0) {
      showToast('ไม่มีรายการจัดส่งให้พิมพ์ กรุณาเพิ่มรายการลงในตารางก่อน', 'error');
      return;
    }

    const firstDate = batchList[0].date;
    if (printSlipHeaderTitle) printSlipHeaderTitle.textContent = 'ใบสั่งงานเตรียมจัดส่งถาดไข่ไปฟาร์ม (Hatchery Egg Tray Dispatch Slip)';
    slipDate.textContent = formatDateThai(firstDate);

    slipTableBody.innerHTML = '';
    let sumCM = 0, sumHT = 0, sumPR = 0, sumEggs = 0;

    batchList.forEach((item, idx) => {
      if (item.trayKey === 'CM') sumCM += item.totalTrays;
      if (item.trayKey === 'HT') sumHT += item.totalTrays;
      if (item.trayKey === 'PR') sumPR += item.totalTrays;
      sumEggs += item.totalEggs;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>ฝูง ${item.flock}</td>
        <td>เล้า ${item.house}</td>
        <td>${item.age} WK</td>
        <td>${item.totalEggs.toLocaleString()}</td>
        <td>${item.avgWeight > 0 ? item.avgWeight + ' กรัม' : '-'}</td>
        <td>${item.trayName} (${item.capacity} ฟอง)</td>
        <td><strong>${item.totalTrays.toLocaleString()} ถาด</strong></td>
        <td>${item.fullTrays} ถาดเต็ม (เศษ ${item.remainder} ฟอง)</td>
      `;
      slipTableBody.appendChild(tr);
    });

    slipSummaryText.innerHTML = `
      <strong>สรุปรวมจำนวนถาดที่คลังต้องเบิกจ่าย:</strong><br>
      • ถาด CM (จุ 165 ฟอง): <strong>${sumCM.toLocaleString()}</strong> ถาด<br>
      • ถาด HT (จุ 150 ฟอง): <strong>${sumHT.toLocaleString()}</strong> ถาด<br>
      • ถาด PR (จุ 150 ฟอง): <strong>${sumPR.toLocaleString()}</strong> ถาด<br>
      <strong>รวมทั้งสิ้น: ${(sumCM + sumHT + sumPR).toLocaleString()} ถาด (จำนวนไข่รวม ${sumEggs.toLocaleString()} ฟอง)</strong>
    `;

    window.print();
  }

  function formatDateThai(dateStr) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const year = parseInt(parts[0]) + 543;
    const monthNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const month = monthNames[parseInt(parts[1]) - 1];
    const day = parseInt(parts[2]);
    return `${day} ${month} ${year}`;
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i>
      <span>${message}</span>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }
});
