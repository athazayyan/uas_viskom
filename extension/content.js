// ============================================================
// DRINKING REMINDER - CONTENT SCRIPT (FIXED)
// ============================================================

console.log('📄 [CS] Content script loaded on:', window.location.href);

let state = {
  isReminderActive: false,
  isModified: false,
  originalTexts: new Map(),
  overlayElement: null
};

// ============================================================
// MESSAGE LISTENER
// ============================================================

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('📨 [CS] Received:', message);
  
  if (message.type === 'REMINDER_STATUS') {
    handleReminderStatus(message.active);
  }
  
  sendResponse({ received: true });
  return true;
});

// ============================================================
// REMINDER STATUS HANDLER
// ============================================================

function handleReminderStatus(active) {
  console.log(`🔄 [CS] Reminder status changed: ${active}`);
  
  if (active && !state.isReminderActive) {
    state.isReminderActive = true;
    activateReminderMode();
  } else if (!active && state.isReminderActive) {
    state.isReminderActive = false;
    deactivateReminderMode();
  }
}

// ============================================================
// ACTIVATE REMINDER
// ============================================================

function activateReminderMode() {
  console.log('🚨 [CS] ACTIVATING REMINDER MODE');
  
  modifyPageText();
  createOverlay();
  
  // Change page style
  document.body.style.transition = 'background-color 0.3s';
  document.body.style.backgroundColor = '#ffebee';
  document.body.classList.add('drinking-reminder-active');
}

function modifyPageText() {
  if (state.isModified) {
    console.log('⚠️ [CS] Already modified');
    return;
  }
  
  console.log('📝 [CS] Modifying page text');
  
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode: (node) => {
        const parent = node.parentElement;
        
        // Skip non-visible elements
        if (!parent || 
            parent.tagName === 'SCRIPT' || 
            parent.tagName === 'STYLE' ||
            parent.tagName === 'NOSCRIPT' ||
            parent.id === 'drinking-reminder-overlay') {
          return NodeFilter.FILTER_REJECT;
        }
        
        // Skip empty text
        const text = node.textContent.trim();
        if (!text || text.length === 0) {
          return NodeFilter.FILTER_REJECT;
        }
        
        return NodeFilter.FILTER_ACCEPT;
      }
    }
  );
  
  let count = 0;
  let node;
  
  while (node = walker.nextNode()) {
    if (!state.originalTexts.has(node)) {
      state.originalTexts.set(node, node.textContent);
      node.textContent = '🚰 KAMU HARUS MINUM AIR! 🚰';
      count++;
    }
  }
  
  console.log(`✅ [CS] Modified ${count} text nodes`);
  state.isModified = true;
}

function createOverlay() {
  if (state.overlayElement) {
    console.log('⚠️ [CS] Overlay already exists');
    return;
  }
  
  console.log('🎨 [CS] Creating overlay');
  
  const overlay = document.createElement('div');
  overlay.id = 'drinking-reminder-overlay';
  overlay.innerHTML = `
    <div class="reminder-content">
      <div class="reminder-icon">💧</div>
      <div class="reminder-title">WAKTUNYA MINUM AIR!</div>
      <div class="reminder-message">
        Sudah waktunya minum air.<br>
        Kesehatan kamu penting!
      </div>
      <div class="reminder-pulse"></div>
    </div>
  `;
  
  document.body.appendChild(overlay);
  state.overlayElement = overlay;
  
  // Animate in
  requestAnimationFrame(() => {
    overlay.classList.add('visible');
  });
  
  console.log('✅ [CS] Overlay created');
}

// ============================================================
// DEACTIVATE REMINDER
// ============================================================

function deactivateReminderMode() {
  console.log('✅ [CS] DEACTIVATING REMINDER MODE');
  
  restorePageText();
  removeOverlay();
  
  // Restore page style
  document.body.style.backgroundColor = '';
  document.body.classList.remove('drinking-reminder-active');
}

function restorePageText() {
  if (!state.isModified) {
    console.log('⚠️ [CS] Not modified');
    return;
  }
  
  console.log('📝 [CS] Restoring page text');
  
  let count = 0;
  state.originalTexts.forEach((originalText, node) => {
    // Check if node still exists in DOM
    if (node.parentElement && document.contains(node)) {
      node.textContent = originalText;
      count++;
    }
  });
  
  console.log(`✅ [CS] Restored ${count} text nodes`);
  
  state.originalTexts.clear();
  state.isModified = false;
}

function removeOverlay() {
  if (!state.overlayElement) {
    console.log('⚠️ [CS] No overlay to remove');
    return;
  }
  
  console.log('🎨 [CS] Removing overlay');
  
  state.overlayElement.classList.remove('visible');
  
  setTimeout(() => {
    if (state.overlayElement && state.overlayElement.parentElement) {
      state.overlayElement.remove();
    }
    state.overlayElement = null;
    console.log('✅ [CS] Overlay removed');
  }, 300);
}

// ============================================================
// INITIAL STATE CHECK
// ============================================================

chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (response) => {
  if (response && response.isReminderActive) {
    console.log('🚨 [CS] Initial state: Reminder active');
    state.isReminderActive = true;
    activateReminderMode();
  } else {
    console.log('✅ [CS] Initial state: Reminder inactive');
  }
});