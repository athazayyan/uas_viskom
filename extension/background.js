// ============================================================
// DRINKING REMINDER - BACKGROUND SERVICE WORKER (FIXED)
// ============================================================

const API_URL = 'http://localhost:5000';
const POLL_INTERVAL = 2000; // 2 seconds
const CHECK_INTERVAL = 5000; // 5 seconds
const DEFAULT_INTERVAL = 1; // 1 minute default

// Global state
let state = {
  isPolling: false,
  isReminderActive: false,
  reminderIntervalMinutes: DEFAULT_INTERVAL,
  lastDrinkTime: Date.now(),
  lastStatus: 'SUDAH_MINUM',
  pollIntervalId: null,
  checkIntervalId: null
};

console.log('🚀 [BG] Extension loaded');

// ============================================================
// INITIALIZATION
// ============================================================

chrome.runtime.onInstalled.addListener(async () => {
  console.log('📦 [BG] Extension installed');
  await initializeState();
  startServices();
});

chrome.runtime.onStartup.addListener(async () => {
  console.log('🌅 [BG] Browser started');
  await initializeState();
  startServices();
});

async function initializeState() {
  const stored = await chrome.storage.local.get([
    'reminderInterval',
    'lastDrinkTime',
    'isReminderActive'
  ]);
  
  if (stored.reminderInterval) {
    state.reminderIntervalMinutes = stored.reminderInterval;
  } else {
    await chrome.storage.local.set({ reminderInterval: DEFAULT_INTERVAL });
  }
  
  if (stored.lastDrinkTime) {
    state.lastDrinkTime = stored.lastDrinkTime;
  } else {
    await chrome.storage.local.set({ lastDrinkTime: Date.now() });
  }
  
  if (stored.isReminderActive) {
    state.isReminderActive = stored.isReminderActive;
  }
  
  console.log('✅ [BG] State initialized:', {
    interval: state.reminderIntervalMinutes,
    lastDrink: new Date(state.lastDrinkTime).toLocaleTimeString(),
    reminderActive: state.isReminderActive
  });
}

function startServices() {
  startPolling();
  startReminderChecker();
  updateBadge();
}

// ============================================================
// API POLLING
// ============================================================

function startPolling() {
  if (state.isPolling) return;
  
  state.isPolling = true;
  console.log('▶️ [BG] Started API polling');
  
  checkDrinkingStatus();
  state.pollIntervalId = setInterval(checkDrinkingStatus, POLL_INTERVAL);
}

function stopPolling() {
  state.isPolling = false;
  
  if (state.pollIntervalId) {
    clearInterval(state.pollIntervalId);
    state.pollIntervalId = null;
  }
  
  console.log('⏸️ [BG] Stopped API polling');
}

async function checkDrinkingStatus() {
  try {
    const response = await fetch(`${API_URL}/status`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    
    const data = await response.json();
    
    // Detect drinking event
    if (state.lastStatus === 'BELUM_MINUM' && data.status === 'SUDAH_MINUM') {
      console.log('💧 [BG] User drank water!');
      await handleUserDrank();
    }
    
    state.lastStatus = data.status;
    
    await chrome.storage.local.set({ 
      lastStatus: data,
      isApiConnected: true 
    });
    
  } catch (error) {
    console.error('❌ [BG] API error:', error.message);
    await chrome.storage.local.set({ isApiConnected: false });
  }
}

// ============================================================
// REMINDER TIMER
// ============================================================

function startReminderChecker() {
  if (state.checkIntervalId) {
    clearInterval(state.checkIntervalId);
  }
  
  console.log(`⏰ [BG] Started reminder checker (${state.reminderIntervalMinutes} min)`);
  
  checkReminderTime();
  state.checkIntervalId = setInterval(checkReminderTime, CHECK_INTERVAL);
}

function checkReminderTime() {
  const now = Date.now();
  const elapsed = (now - state.lastDrinkTime) / 1000 / 60; // minutes
  const remaining = state.reminderIntervalMinutes - elapsed;
  
  console.log(`⏱️ [BG] Check: ${elapsed.toFixed(2)}/${state.reminderIntervalMinutes} min | Active: ${state.isReminderActive}`);
  
  // Store for popup
  chrome.storage.local.set({
    timeRemaining: Math.max(0, remaining),
    timeSinceLastDrink: elapsed
  });
  
  // Activate reminder
  if (elapsed >= state.reminderIntervalMinutes && !state.isReminderActive) {
    console.log('🚨 [BG] TIME EXCEEDED - ACTIVATING REMINDER');
    activateReminder();
  }
  
  // Deactivate if time reset
  if (elapsed < state.reminderIntervalMinutes && state.isReminderActive) {
    console.log('✅ [BG] Time reset - deactivating');
    deactivateReminder();
  }
}

// ============================================================
// REMINDER ACTIONS
// ============================================================

async function activateReminder() {
  state.isReminderActive = true;
  await chrome.storage.local.set({ isReminderActive: true });
  
  console.log('🔴 [BG] REMINDER ACTIVATED');
  
  // Browser notification
  chrome.notifications.create('reminder', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: '💧 Waktunya Minum Air!',
    message: `Sudah ${state.reminderIntervalMinutes} menit. Segera minum!`,
    priority: 2,
    requireInteraction: true
  });
  
  // Broadcast to all tabs
  await broadcastToAllTabs({
    type: 'REMINDER_STATUS',
    active: true
  });
  
  updateBadge();
}

async function deactivateReminder() {
  state.isReminderActive = false;
  await chrome.storage.local.set({ isReminderActive: false });
  
  console.log('🟢 [BG] REMINDER DEACTIVATED');
  
  // Clear notification
  chrome.notifications.clear('reminder');
  
  // Broadcast to all tabs
  await broadcastToAllTabs({
    type: 'REMINDER_STATUS',
    active: false
  });
  
  updateBadge();
}

async function handleUserDrank() {
  state.lastDrinkTime = Date.now();
  await chrome.storage.local.set({ lastDrinkTime: state.lastDrinkTime });
  
  if (state.isReminderActive) {
    await deactivateReminder();
  }
  
  chrome.notifications.create('success', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: '✅ Bagus!',
    message: 'Kamu sudah minum. Timer direset.',
    priority: 1
  });
  
  console.log('💧 [BG] Timer reset');
}

// ============================================================
// MESSAGE BROADCASTING
// ============================================================

async function broadcastToAllTabs(message) {
  const tabs = await chrome.tabs.query({});
  console.log(`📢 [BG] Broadcasting to ${tabs.length} tabs:`, message);
  
  for (const tab of tabs) {
    try {
      await chrome.tabs.sendMessage(tab.id, message);
      console.log(`  ✅ Sent to tab ${tab.id}`);
    } catch (error) {
      // Tab might not have content script (chrome://, etc)
      console.log(`  ⚠️ Skip tab ${tab.id}:`, error.message);
    }
  }
}

// ============================================================
// BADGE UPDATE
// ============================================================

function updateBadge() {
  if (state.isReminderActive) {
    chrome.action.setBadgeText({ text: '!' });
    chrome.action.setBadgeBackgroundColor({ color: '#f44336' });
  } else if (state.isPolling) {
    chrome.action.setBadgeText({ text: '' });
  } else {
    chrome.action.setBadgeText({ text: 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: '#9e9e9e' });
  }
}

// ============================================================
// MESSAGE HANDLERS
// ============================================================

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('📨 [BG] Message:', request.type);
  
  (async () => {
    try {
      if (request.type === 'GET_STATUS') {
        const storage = await chrome.storage.local.get([
          'lastStatus',
          'timeRemaining',
          'timeSinceLastDrink',
          'reminderInterval',
          'isApiConnected'
        ]);
        
        sendResponse({
          isPolling: state.isPolling,
          isReminderActive: state.isReminderActive,
          reminderIntervalMinutes: state.reminderIntervalMinutes,
          ...storage
        });
      }
      
      else if (request.type === 'TOGGLE_POLLING') {
        if (state.isPolling) {
          stopPolling();
        } else {
          startPolling();
        }
        sendResponse({ isPolling: state.isPolling });
      }
      
      else if (request.type === 'UPDATE_INTERVAL') {
        state.reminderIntervalMinutes = request.interval;
        await chrome.storage.local.set({ reminderInterval: request.interval });
        startReminderChecker();
        console.log(`⚙️ [BG] Interval updated to ${request.interval} min`);
        sendResponse({ success: true });
      }
      
      else if (request.type === 'RESET_TIMER') {
        await handleUserDrank();
        sendResponse({ success: true });
      }
      
      else if (request.type === 'FORCE_ACTIVATE') {
        await activateReminder();
        sendResponse({ success: true });
      }
      
      else if (request.type === 'FORCE_DEACTIVATE') {
        await deactivateReminder();
        sendResponse({ success: true });
      }
      
    } catch (error) {
      console.error('❌ [BG] Handler error:', error);
      sendResponse({ error: error.message });
    }
  })();
  
  return true; // Keep channel open for async response
});

// Auto-start on load
(async () => {
  await initializeState();
  startServices();
})();