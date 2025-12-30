// Enhanced Popup with Preset Time Options

let updateInterval = null;
const PRESET_INTERVALS = [1, 3, 5]; // minutes

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  loadStatus();
  
  // Auto-update every 1 second
  updateInterval = setInterval(loadStatus, 1000);
});

// Clean up on popup close
window.addEventListener('beforeunload', () => {
  if (updateInterval) {
    clearInterval(updateInterval);
  }
});

async function loadStatus() {
  try {
    chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (response) => {
      if (response) {
        renderStatus(response);
      }
    });
  } catch (error) {
    console.error('Error loading status:', error);
  }
}

function renderStatus(data) {
  const content = document.getElementById('content');
  
  const timeRemaining = data.timeRemaining || 0;
  const timeSinceLastDrink = data.timeSinceLastDrink || 0;
  const reminderInterval = data.reminderInterval || 30;
  const isApiConnected = data.isApiConnected !== false;
  
  // Format time remaining
  const minutes = Math.floor(Math.abs(timeRemaining));
  const seconds = Math.floor((Math.abs(timeRemaining) % 1) * 60);
  const timeDisplay = timeRemaining > 0 
    ? `${minutes}:${seconds.toString().padStart(2, '0')}`
    : '0:00';
  
  const timerClass = timeRemaining <= 0 ? 'expired' : '';
  const timerStatus = timeRemaining > 0 
    ? 'Waktu tersisa sebelum reminder'
    : '🚨 Waktunya minum air!';
  
  // Generate interval buttons
  const intervalButtons = PRESET_INTERVALS.map(interval => `
    <div class="interval-btn ${reminderInterval === interval ? 'active' : ''}" 
         data-interval="${interval}">
      <span class="time">${interval}</span>
      <span class="unit">menit</span>
    </div>
  `).join('');
  
  content.innerHTML = `
    ${data.message ? `<div class="alert ${data.alertType || 'alert-success'}">${data.message}</div>` : ''}
    
    <div class="timer-section ${timerClass}">
      <div class="timer-label">⏰ ${timerStatus}</div>
      <div class="timer-display">${timeDisplay}</div>
      <div class="timer-status">
        ${timeRemaining > 0 
          ? `Sudah ${Math.floor(timeSinceLastDrink)} menit sejak terakhir minum`
          : 'Segera minum air untuk reset timer!'}
      </div>
    </div>
    
    <div class="interval-section">
      <div class="interval-label">⏱️ Pilih Interval Reminder</div>
      <div class="interval-options">
        ${intervalButtons}
      </div>
    </div>
    
    <div class="status-grid">
      <div class="status-card ${data.isReminderActive ? 'inactive' : 'active'}">
        <div class="status-icon">${data.isReminderActive ? '🚨' : '✅'}</div>
        <div class="status-label">Reminder</div>
        <div class="status-value">${data.isReminderActive ? 'AKTIF' : 'Normal'}</div>
      </div>
      
      <div class="status-card ${isApiConnected ? 'active' : 'inactive'}">
        <div class="status-icon">${isApiConnected ? '📹' : '❌'}</div>
        <div class="status-label">Kamera</div>
        <div class="status-value">${isApiConnected ? 'Online' : 'Offline'}</div>
      </div>
      
      <div class="status-card ${data.lastStatus?.detections?.face ? 'active' : 'inactive'}">
        <div class="status-icon">${data.lastStatus?.detections?.face ? '👤' : '❓'}</div>
        <div class="status-label">Wajah</div>
        <div class="status-value">${data.lastStatus?.detections?.face ? 'Detected' : 'No Face'}</div>
      </div>
      
      <div class="status-card ${data.lastStatus?.detections?.mouth ? 'active' : 'inactive'}">
        <div class="status-icon">${data.lastStatus?.detections?.mouth ? '👄' : '❓'}</div>
        <div class="status-label">Mulut</div>
        <div class="status-value">${data.lastStatus?.detections?.mouth ? 'Detected' : 'No Mouth'}</div>
      </div>
    </div>
    
    <div class="button-group">
      <button id="resetTimerBtn" class="btn-secondary">
        🔄 Reset Timer
      </button>
      <button id="togglePollingBtn" class="btn-${data.isPolling ? 'danger' : 'primary'}">
        ${data.isPolling ? '⏸️ Pause' : '▶️ Start'}
      </button>
    </div>
    
    <div class="footer">
      <div>Interval saat ini: <strong>${reminderInterval} menit</strong></div>
      <div style="margin-top: 5px; opacity: 0.7;">
        Last check: ${data.lastStatus?.timestamp 
          ? new Date(data.lastStatus.timestamp).toLocaleTimeString() 
          : 'N/A'}
      </div>
    </div>
  `;
  
  // Add event listeners for interval buttons
  document.querySelectorAll('.interval-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const interval = parseInt(btn.dataset.interval);
      setInterval(interval);
    });
  });
  
  // Add event listeners for action buttons
  document.getElementById('resetTimerBtn').addEventListener('click', resetTimer);
  document.getElementById('togglePollingBtn').addEventListener('click', togglePolling);
}

function setInterval(minutes) {
  console.log(`Setting interval to ${minutes} minutes`);
  
  chrome.runtime.sendMessage({ 
    type: 'UPDATE_INTERVAL', 
    interval: minutes 
  }, (response) => {
    if (response.success) {
      // Store message to show on next render
      chrome.storage.local.set({ 
        tempMessage: `✅ Interval diubah menjadi ${minutes} menit!`,
        tempAlertType: 'alert-success'
      });
      
      // Reload status to show update
      setTimeout(() => {
        loadStatus();
        // Clear message after showing
        setTimeout(() => {
          chrome.storage.local.remove(['tempMessage', 'tempAlertType']);
        }, 3000);
      }, 100);
    }
  });
}

function resetTimer() {
  if (confirm('Reset timer minum? Ini akan menandai bahwa kamu baru saja minum.')) {
    chrome.runtime.sendMessage({ type: 'RESET_TIMER' }, (response) => {
      if (response.success) {
        chrome.storage.local.set({ 
          tempMessage: '✅ Timer berhasil direset! Jangan lupa minum lagi nanti.',
          tempAlertType: 'alert-success'
        });
        
        setTimeout(() => {
          loadStatus();
          setTimeout(() => {
            chrome.storage.local.remove(['tempMessage', 'tempAlertType']);
          }, 3000);
        }, 100);
      }
    });
  }
}

function togglePolling() {
  chrome.runtime.sendMessage({ type: 'TOGGLE_POLLING' }, (response) => {
    const status = response.isPolling ? 'diaktifkan' : 'dinonaktifkan';
    
    chrome.storage.local.set({ 
      tempMessage: `🔔 Deteksi ${status}`,
      tempAlertType: response.isPolling ? 'alert-success' : 'alert-warning'
    });
    
    setTimeout(() => {
      loadStatus();
      setTimeout(() => {
        chrome.storage.local.remove(['tempMessage', 'tempAlertType']);
      }, 2000);
    }, 100);
  });
}

// Load and display temporary messages
chrome.storage.local.get(['tempMessage', 'tempAlertType'], (result) => {
  if (result.tempMessage) {
    // Will be shown in next render
    chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (response) => {
      if (response) {
        response.message = result.tempMessage;
        response.alertType = result.tempAlertType;
        renderStatus(response);
      }
    });
  }
});