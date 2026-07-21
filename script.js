/**
 * Chicken Road Game Logic & UI Controller - Horizontal Crossing Refactor
 * Casino-style arcade game built with Vanilla JavaScript & Web Audio API
 */

// --- Audio Synthesizer (Web Audio API) ---
const AudioEngine = {
    ctx: null,
    volume: 0.5,
    muted: false,

    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    },

    setVolume(v) {
        this.volume = Math.max(0, Math.min(1, v));
    },

    toggleMute() {
        this.muted = !this.muted;
        return this.muted;
    },

    playTone(freq, type, duration, slideTo = 0, slideDuration = 0) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;

        try {
            const osc = this.ctx.createOscillator();
            const gainNode = this.ctx.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

            if (slideTo > 0 && slideDuration > 0) {
                osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + slideDuration);
            }

            gainNode.gain.setValueAtTime(this.volume * 0.4, this.ctx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

            osc.connect(gainNode);
            gainNode.connect(this.ctx.destination);

            osc.start();
            osc.stop(this.ctx.currentTime + duration);
        } catch (e) {
            console.warn("Audio error: ", e);
        }
    },

    playNoise(duration, lowpassFreq = 1000) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;

        try {
            const bufferSize = this.ctx.sampleRate * duration;
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = Math.random() * 2 - 1;
            }

            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(lowpassFreq, this.ctx.currentTime);
            filter.frequency.exponentialRampToValueAtTime(10, this.ctx.currentTime + duration);

            const gainNode = this.ctx.createGain();
            gainNode.gain.setValueAtTime(this.volume * 0.8, this.ctx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

            noise.connect(filter);
            filter.connect(gainNode);
            gainNode.connect(this.ctx.destination);

            noise.start();
            noise.stop(this.ctx.currentTime + duration);
        } catch (e) {
            console.warn("Audio error: ", e);
        }
    },

    playJump() {
        this.playTone(320, 'triangle', 0.12, 650, 0.1);
    },

    playExplosion() {
        this.playNoise(0.6, 900);
        this.playTone(180, 'sawtooth', 0.45, 30, 0.4);
    },

    playCashOut() {
        const playChime = (f, delay) => {
            setTimeout(() => {
                this.playTone(f, 'sine', 0.28);
            }, delay);
        };
        playChime(523.25, 0);   // C5
        playChime(659.25, 80);  // E5
        playChime(783.99, 160); // G5
        playChime(1046.50, 240); // C6
    },

    playWin() {
        const playToneDelay = (f, delay, dur = 0.2) => {
            setTimeout(() => {
                this.playTone(f, 'sine', dur);
            }, delay);
        };
        playToneDelay(392.00, 0);   // G4
        playToneDelay(523.25, 100); // C5
        playToneDelay(659.25, 200); // E5
        playToneDelay(783.99, 300, 0.35); // G5
    },

    playLose() {
        const playToneDelay = (f, delay, dur = 0.3) => {
            setTimeout(() => {
                this.playTone(f, 'sawtooth', dur);
            }, delay);
        };
        playToneDelay(293.66, 0);   // D4
        playToneDelay(277.18, 120); // C#4
        playToneDelay(261.63, 240, 0.4); // C4
    },

    playClick() {
        this.playTone(1100, 'sine', 0.04);
    },

    playHover() {
        this.playTone(1700, 'sine', 0.015);
    }
};

// --- Game Configurations ---
const DifficultyConfig = {
    easy: {
        name: "Easy",
        dangerChance: 0.10, // 10% danger
        multipliers: [1.08, 1.17, 1.27, 1.38, 1.50, 1.63, 1.77, 1.92, 2.08, 2.26]
    },
    medium: {
        name: "Medium",
        dangerChance: 0.20, // 20% danger
        multipliers: [1.21, 1.47, 1.78, 2.16, 2.62, 3.17, 3.85, 4.67, 5.65, 6.85]
    },
    hard: {
        name: "Hard",
        dangerChance: 0.50, // 50% danger
        multipliers: [1.94, 3.76, 7.29, 14.14, 27.43, 53.21, 103.22, 200.24, 388.46, 753.61]
    },
    expert: {
        name: "Hardcore",
        dangerChance: 0.70, // 70% danger
        multipliers: [3.23, 10.45, 33.78, 109.30, 353.40, 1142.66, 3695.27, 11951.30, 38675.86, 125065.23]
    }
};

const ROASTED_CHICKEN_SVG = `
    <svg class="grate-tile-svg" viewBox="0 0 64 64" width="32" height="32" fill="none">
        <circle cx="32" cy="32" r="22" fill="#ffd166" stroke="#e67e22" stroke-width="2"/>
        <path d="M 20,38 C 16,36 12,28 16,22 C 20,16 26,16 30,22 C 34,16 40,16 44,22 C 48,28 44,36 40,38 Z" fill="#b75a06"/>
        <rect x="29" y="36" width="5" height="11" fill="#fff" rx="1.5" transform="rotate(-15, 31, 41)"/>
        <rect x="18" y="34" width="5" height="11" fill="#fff" rx="1.5" transform="rotate(15, 20, 39)"/>
        <circle cx="28" cy="44" r="3.5" fill="#fff"/>
        <circle cx="33" cy="44" r="3.5" fill="#fff"/>
        <circle cx="17" cy="41" r="3.5" fill="#fff"/>
        <circle cx="22" cy="41" r="3.5" fill="#fff"/>
    </svg>
`;

const CHECKMARK_SVG = `
    <svg class="grate-tile-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
        <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
`;

// --- State Management ---
let state = {
    balance: 1000.00,
    betAmount: 10.00,
    riskLevel: 'easy',
    gameState: 'idle', // 'idle' | 'playing' | 'jumping' | 'ended'
    currentRowIndex: -1, // representing lane chicken is on. -1 = start sidewalk
    dangerLanes: [], // array of 10 booleans (true = danger, false = safe)
    history: [], // previous multipliers reached
    autoPlay: false,
    autoJumpsCount: 5,
    autoTargetCashout: 2.0,
    autoTimer: null,
    
    // Statistics
    stats: {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        maxMultiplier: 1.0,
        netProfit: 0.0,
        currentStreak: 0,
        bestStreak: 0
    }
};

// --- DOM Cache ---
const DOM = {
    loadingScreen: document.getElementById('loadingScreen'),
    loadingBar: document.getElementById('loadingBar'),
    loadingText: document.getElementById('loadingText'),
    
    displayBalance: document.getElementById('displayBalance'),
    displayMultiplier: document.getElementById('displayMultiplier'),
    displayProfit: document.getElementById('displayProfit'),
    
    btnSoundToggle: document.getElementById('btnSoundToggle'),
    soundIcon: document.getElementById('soundIcon'),
    btnSettingsOpen: document.getElementById('btnSettingsOpen'),
    
    betAmountInput: document.getElementById('betAmountInput'),
    btnBetHalf: document.getElementById('btnBetHalf'),
    btnBetDouble: document.getElementById('btnBetDouble'),
    btnBetMax: document.getElementById('btnBetMax'),
    
    riskPills: document.querySelectorAll('.risk-pill'),
    displayDangerChance: document.getElementById('displayDangerChance'),
    
    btnActionBet: document.getElementById('btnActionBet'),
    btnActionJump: document.getElementById('btnActionJump'),
    btnActionCashout: document.getElementById('btnActionCashout'),
    
    autoPlayCheckbox: document.getElementById('autoPlayCheckbox'),
    autoOptionsContainer: document.getElementById('autoOptionsContainer'),
    autoJumpsInput: document.getElementById('autoJumpsInput'),
    autoCashoutInput: document.getElementById('autoCashoutInput'),
    
    statsGames: document.getElementById('statsGames'),
    statsWins: document.getElementById('statsWins'),
    statsLosses: document.getElementById('statsLosses'),
    statsMaxMult: document.getElementById('statsMaxMult'),
    statsProfit: document.getElementById('statsProfit'),
    
    streakCurrent: document.getElementById('streakCurrent'),
    streakBest: document.getElementById('streakBest'),
    
    roadHighway: document.getElementById('roadHighway'),
    startSidewalk: document.getElementById('startSidewalk'),
    chickenActor: document.getElementById('chickenActor'),
    chickenMultBanner: document.getElementById('chickenMultBanner'),
    fireBlastOverlay: document.getElementById('fireBlastOverlay'),
    
    ladderRiskName: document.getElementById('ladderRiskName'),
    ladderListContainer: document.getElementById('ladderListContainer'),
    historyContainer: document.getElementById('historyContainer'),
    
    toastContainer: document.getElementById('toastContainer'),
    bgParticles: document.getElementById('bgParticles'),
    
    // Modals
    modalWin: document.getElementById('modalWin'),
    winModalMultiplier: document.getElementById('winModalMultiplier'),
    winModalWinnings: document.getElementById('winModalWinnings'),
    btnWinClose: document.getElementById('btnWinClose'),
    
    modalLose: document.getElementById('modalLose'),
    loseModalLoss: document.getElementById('loseModalLoss'),
    loseModalSteps: document.getElementById('loseModalSteps'),
    btnLoseClose: document.getElementById('btnLoseClose'),
    
    modalSettings: document.getElementById('modalSettings'),
    settingsVolume: document.getElementById('settingsVolume'),
    settingsParticles: document.getElementById('settingsParticles'),
    btnSettingsReset: document.getElementById('btnSettingsReset'),
    btnSettingsClose: document.getElementById('btnSettingsClose'),
    
    // Mobile Navigation tabs
    tabBtnGame: document.getElementById('tabBtnGame'),
    tabBtnStats: document.getElementById('tabBtnStats'),
    panelLeft: document.getElementById('panelLeft'),
    panelCenter: document.getElementById('panelCenter'),
    panelRight: document.getElementById('panelRight')
};

// --- Initialization & Database Sync ---
window.addEventListener('DOMContentLoaded', () => {
    loadDatabase();
    renderBgParticles();
    initLoadingScreen();
    bindEvents();
    updateUIBalance();
    updateUIStats();
    buildMultiplierLadder();
    syncRoadGrateMultipliers();
    resetChickenPosition();
    spawnStaticVehicles();
});

function loadDatabase() {
    // Balance
    const localBalance = localStorage.getItem('chicken_road_balance');
    if (localBalance !== null) {
        state.balance = parseFloat(localBalance);
    }
    
    // Volume Settings
    const localVol = localStorage.getItem('chicken_road_volume');
    if (localVol !== null) {
        AudioEngine.setVolume(parseFloat(localVol));
        DOM.settingsVolume.value = localVol;
    }
    
    const localMute = localStorage.getItem('chicken_road_muted');
    if (localMute === 'true') {
        AudioEngine.muted = true;
        updateSoundButtonIcon();
    }
    
    // Particles setting
    const localParticles = localStorage.getItem('chicken_road_particles');
    if (localParticles === 'false') {
        DOM.settingsParticles.checked = false;
        DOM.bgParticles.style.display = 'none';
    }

    // Stats
    const localStats = localStorage.getItem('chicken_road_statistics');
    if (localStats !== null) {
        try {
            state.stats = JSON.parse(localStats);
        } catch (e) {
            console.error("Error reading statistics database: ", e);
        }
    }
    
    // History
    const localHistory = localStorage.getItem('chicken_road_history');
    if (localHistory !== null) {
        try {
            state.history = JSON.parse(localHistory);
            renderHistoryTags();
        } catch (e) {}
    }
}

function saveDatabase() {
    localStorage.setItem('chicken_road_balance', state.balance.toFixed(2));
    localStorage.setItem('chicken_road_volume', AudioEngine.volume);
    localStorage.setItem('chicken_road_muted', AudioEngine.muted);
    localStorage.setItem('chicken_road_particles', DOM.settingsParticles.checked);
    localStorage.setItem('chicken_road_statistics', JSON.stringify(state.stats));
    localStorage.setItem('chicken_road_history', JSON.stringify(state.history));
}

// Custom simulated connect loader
function initLoadingScreen() {
    let progress = 0;
    const interval = setInterval(() => {
        progress += Math.floor(Math.random() * 15) + 5;
        if (progress >= 100) {
            progress = 100;
            clearInterval(interval);
            DOM.loadingBar.style.width = '100%';
            DOM.loadingText.textContent = "Secure connection established";
            setTimeout(() => {
                DOM.loadingScreen.classList.add('fade-out');
            }, 300);
        } else {
            DOM.loadingBar.style.width = progress + '%';
            if (progress > 40 && progress < 70) {
                DOM.loadingText.textContent = "Loading sound synthesizer...";
            } else if (progress >= 70) {
                DOM.loadingText.textContent = "Initializing neon roads...";
            }
        }
    }, 70);
}

// Background animated elements
function renderBgParticles() {
    DOM.bgParticles.innerHTML = '';
    const count = 25;
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'bg-particle';
        const size = Math.random() * 6 + 2;
        p.style.width = size + 'px';
        p.style.height = size + 'px';
        p.style.left = Math.random() * 100 + 'vw';
        p.style.animationDuration = (Math.random() * 12 + 10) + 's';
        p.style.animationDelay = (-Math.random() * 15) + 's';
        DOM.bgParticles.appendChild(p);
    }
}

// --- Dynamic Component Builders & Sync ---
function buildMultiplierLadder() {
    const config = DifficultyConfig[state.riskLevel];
    DOM.ladderRiskName.textContent = config.name;
    DOM.ladderListContainer.innerHTML = '';
    
    // Display high multipliers at top
    for (let i = config.multipliers.length - 1; i >= 0; i--) {
        const item = document.createElement('div');
        item.className = 'ladder-item';
        item.id = `ladder-step-${i}`;
        
        const stepNum = document.createElement('span');
        stepNum.textContent = `Lane ${i + 1}`;
        
        const multVal = document.createElement('span');
        multVal.textContent = `${config.multipliers[i].toFixed(2)}x`;
        
        item.appendChild(stepNum);
        item.appendChild(multVal);
        DOM.ladderListContainer.appendChild(item);
    }
}

function syncRoadGrateMultipliers() {
    const config = DifficultyConfig[state.riskLevel];
    const lanes = DOM.roadHighway.querySelectorAll('.road-lane');
    
    lanes.forEach((lane, idx) => {
        const textSpan = lane.querySelector('.grate-mult-text');
        if (textSpan) {
            textSpan.textContent = `${config.multipliers[idx].toFixed(2)}x`;
        }
    });
}

function updateActiveLaneState() {
    const lanes = DOM.roadHighway.querySelectorAll('.road-lane');
    
    lanes.forEach((lane, idx) => {
        lane.className = 'road-lane';
        
        // Add active class to next upcoming lane
        if (state.gameState === 'playing') {
            if (idx === state.currentRowIndex + 1) {
                lane.classList.add('active'); 
            }
        }
    });
    
    // Ladder sync
    const config = DifficultyConfig[state.riskLevel];
    const ladderItems = DOM.ladderListContainer.querySelectorAll('.ladder-item');
    ladderItems.forEach(item => item.className = 'ladder-item');
    
    // Mark reached steps on ladder
    for (let i = 0; i <= state.currentRowIndex; i++) {
        const reachedEl = document.getElementById(`ladder-step-${i}`);
        if (reachedEl) reachedEl.classList.add('reached');
    }
    
    // Highlight upcoming step on ladder
    const upcomingEl = document.getElementById(`ladder-step-${state.currentRowIndex + 1}`);
    if (upcomingEl) {
        upcomingEl.classList.add('active');
        upcomingEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function renderHistoryTags() {
    DOM.historyContainer.innerHTML = '';
    const recent = state.history.slice(-6).reverse();
    recent.forEach(h => {
        const tag = document.createElement('span');
        tag.className = `history-tag ${h.win ? 'win' : 'lose'}`;
        tag.textContent = `${h.mult.toFixed(2)}x`;
        DOM.historyContainer.appendChild(tag);
    });
}

// Spawns static hazards in lanes to match reference screenshot look
function spawnStaticVehicles() {
    for (let i = 0; i < 10; i++) {
        const container = document.getElementById(`hazard-lane-${i}`);
        container.innerHTML = '';
        
        // Don't spawn on Lane 0 (gives a clear start indicator)
        if (i === 0) continue;
        
        const rand = Math.random();
        
        // Spawn barrier, truck, van, or nothing
        if (rand < 0.25) {
            // Blockade barrier in middle
            const barrier = document.createElement('div');
            barrier.className = 'vehicle-body-barrier';
            barrier.style.top = '109px'; // center vertical coordinate
            barrier.dataset.type = 'barrier';
            barrier.dataset.initialTop = '109px';
            container.appendChild(barrier);
        } else if (rand < 0.55) {
            // Cargo Truck at top or bottom
            const truck = document.createElement('div');
            truck.className = 'vehicle-body-truck';
            truck.innerHTML = '<div class="vehicle-body-truck-cabin"></div>';
            
            const position = Math.random() < 0.5 ? 'top' : 'bottom';
            if (position === 'top') {
                truck.style.top = '-45px'; // top parked
            } else {
                truck.style.top = '190px'; // bottom parked
            }
            truck.dataset.type = 'truck';
            truck.dataset.dir = position;
            truck.dataset.initialTop = truck.style.top;
            container.appendChild(truck);
        } else if (rand < 0.8) {
            // Delivery Van at top or bottom
            const van = document.createElement('div');
            van.className = 'vehicle-body-van';
            van.innerHTML = '<div class="vehicle-body-van-glass"></div>';
            
            const position = Math.random() < 0.5 ? 'top' : 'bottom';
            if (position === 'top') {
                van.style.top = '-30px'; // top parked
            } else {
                van.style.top = '198px'; // bottom parked
            }
            van.dataset.type = 'van';
            van.dataset.dir = position;
            van.dataset.initialTop = van.style.top;
            container.appendChild(van);
        }
    }
}

// Reset chicken coordinates
function resetChickenPosition() {
    DOM.chickenActor.className = 'chicken-actor idle';
    DOM.chickenMultBanner.style.display = 'none';
    
    setTimeout(() => {
        const highwayHeight = 240;
        const actorHeight = 52;
        const actorWidth = 48;
        
        if (state.currentRowIndex === -1) {
            const sidewalkLeft = DOM.startSidewalk.offsetLeft;
            const sidewalkWidth = DOM.startSidewalk.offsetWidth;
            const targetLeft = sidewalkLeft + (sidewalkWidth - actorWidth)/2;
            const targetBottom = (highwayHeight - actorHeight)/2;
            
            DOM.chickenActor.style.left = `${targetLeft}px`;
            DOM.chickenActor.style.bottom = `${targetBottom}px`;
        } else {
            const lanes = DOM.roadHighway.querySelectorAll('.road-lane');
            const targetLane = lanes[state.currentRowIndex];
            const targetLeft = targetLane.offsetLeft + (targetLane.offsetWidth - actorWidth)/2;
            const targetBottom = (highwayHeight - actorHeight)/2;
            
            DOM.chickenActor.style.left = `${targetLeft}px`;
            DOM.chickenActor.style.bottom = `${targetBottom}px`;
        }
    }, 50);
}

// --- Game Engine Logic ---
function generateDangerRoad() {
    state.dangerLanes = [];
    const config = DifficultyConfig[state.riskLevel];
    for (let i = 0; i < 10; i++) {
        state.dangerLanes.push(Math.random() < config.dangerChance);
    }
}

function startBetRun() {
    AudioEngine.init();
    
    const betVal = parseFloat(DOM.betAmountInput.value);
    if (isNaN(betVal) || betVal <= 0) {
        showToast("Enter a valid bet amount!", "error");
        return;
    }
    if (betVal > state.balance) {
        showToast("Insufficient balance!", "error");
        return;
    }
    
    state.betAmount = betVal;
    state.balance -= state.betAmount;
    updateUIBalance();
    
    state.gameState = 'playing';
    state.currentRowIndex = -1;
    
    DOM.displayMultiplier.textContent = "0.00x";
    DOM.displayProfit.textContent = "$0.00";
    
    generateDangerRoad();
    spawnStaticVehicles();
    
    const grates = DOM.roadHighway.querySelectorAll('.grate-tile');
    grates.forEach(g => {
        g.className = 'grate-tile';
        g.innerHTML = ''; 
    });
    
    syncRoadGrateMultipliers();
    updateActiveLaneState();
    resetChickenPosition();
    
    DOM.btnActionBet.style.display = 'none';
    DOM.btnActionJump.style.display = 'flex';
    DOM.btnActionJump.disabled = false;
    DOM.btnActionCashout.style.display = 'flex';
    DOM.btnActionCashout.disabled = true;
    DOM.btnActionCashout.textContent = "CASH OUT";
    
    DOM.betAmountInput.disabled = true;
    DOM.btnBetHalf.disabled = true;
    DOM.btnBetDouble.disabled = true;
    DOM.btnBetMax.disabled = true;
    DOM.riskPills.forEach(p => p.disabled = true);
    
    showToast("Bet placed! Press GO or click Lane 1.", "success");
    
    if (state.autoPlay) {
        scheduleAutoJump();
    }
}

function handleTileClick(e) {
    const laneIdx = parseInt(e.currentTarget.dataset.lane);
    if (state.gameState !== 'playing') return;
    if (laneIdx !== state.currentRowIndex + 1) return;
    
    executeJump(laneIdx);
}

function executeJump(laneIdx) {
    state.gameState = 'jumping';
    AudioEngine.playJump();
    
    const lanes = DOM.roadHighway.querySelectorAll('.road-lane');
    const targetLane = lanes[laneIdx];
    const grate = targetLane.querySelector('.grate-tile');
    
    const actorWidth = 48;
    const actorHeight = 52;
    const highwayHeight = 240;
    
    const targetLeft = targetLane.offsetLeft + (targetLane.offsetWidth - actorWidth)/2;
    const targetBottom = (highwayHeight - actorHeight)/2;
    
    DOM.chickenActor.className = 'chicken-actor jumping';
    
    setTimeout(() => {
        DOM.chickenActor.style.left = `${targetLeft}px`;
        DOM.chickenActor.style.bottom = `${targetBottom}px`;
    }, 20);
    
    const isDanger = state.dangerLanes[laneIdx];
    const hazardContainer = document.getElementById(`hazard-lane-${laneIdx}`);
    const hazard = hazardContainer.querySelector('div');
    
    if (hazard) {
        const type = hazard.dataset.type;
        
        if (isDanger) {
            // Speed collision animation
            setTimeout(() => {
                if (type === 'truck') {
                    hazard.style.transition = 'top 0.22s cubic-bezier(0.25, 0.8, 0.25, 1)';
                    hazard.style.top = `${(highwayHeight - 95)/2}px`; // center truck
                } else if (type === 'van') {
                    hazard.style.transition = 'top 0.22s cubic-bezier(0.25, 0.8, 0.25, 1)';
                    hazard.style.top = `${(highwayHeight - 72)/2}px`; // center van
                } else if (type === 'barrier') {
                    // barrier stays centered, triggers immediate visual clash
                }
            }, 100);
        } else {
            // Safe: Speed driving past offscreen or barrier clears
            setTimeout(() => {
                if (type === 'barrier') {
                    hazard.style.transition = 'top 0.3s cubic-bezier(0.25, 0.8, 0.25, 1), opacity 0.3s';
                    hazard.style.top = '260px'; // slides down
                    hazard.style.opacity = '0';
                } else {
                    const direction = hazard.dataset.dir;
                    hazard.style.transition = 'top 0.32s linear';
                    if (direction === 'top') {
                        hazard.style.top = '260px'; // exit bottom
                    } else {
                        hazard.style.top = '-120px'; // exit top
                    }
                }
            }, 50);
        }
    }
    
    // Resolve landing state after jump coordinates complete
    setTimeout(() => {
        if (isDanger) {
            handleCrash(grate, laneIdx);
        } else {
            handleSafeLanding(grate, laneIdx);
        }
    }, 450);
}

function handleSafeLanding(grateEl, laneIdx) {
    grateEl.classList.add('safe');
    grateEl.innerHTML = CHECKMARK_SVG;
    
    DOM.chickenActor.className = 'chicken-actor idle';
    
    state.currentRowIndex = laneIdx;
    const config = DifficultyConfig[state.riskLevel];
    const reachedMultiplier = config.multipliers[laneIdx];
    const profit = state.betAmount * reachedMultiplier - state.betAmount;
    
    DOM.displayMultiplier.textContent = `${reachedMultiplier.toFixed(2)}x`;
    DOM.displayProfit.textContent = `$${profit.toFixed(2)}`;
    
    DOM.chickenMultBanner.textContent = `${reachedMultiplier.toFixed(2)}x`;
    DOM.chickenMultBanner.style.display = 'block';
    
    // Scroll highway automatically to center chicken
    const viewportWidth = DOM.roadHighway.parentElement.offsetWidth;
    const targetLeftPos = grateEl.parentElement.offsetLeft;
    if (targetLeftPos > viewportWidth / 2) {
        DOM.roadHighway.parentElement.scrollTo({
            left: targetLeftPos - viewportWidth / 2 + 50,
            behavior: 'smooth'
        });
    }
    
    if (state.currentRowIndex === 9) {
        executeCashOut();
        return;
    }
    
    updateActiveLaneState();
    
    state.gameState = 'playing';
    DOM.btnActionCashout.disabled = false;
    DOM.btnActionCashout.textContent = `CASH OUT $${(state.betAmount * reachedMultiplier).toFixed(2)}`;
    
    if (state.autoPlay) {
        scheduleAutoJump();
    }
}

function handleCrash(grateEl, laneIdx) {
    grateEl.classList.add('crashed');
    grateEl.innerHTML = ROASTED_CHICKEN_SVG;
    
    AudioEngine.playExplosion();
    DOM.chickenActor.className = 'chicken-actor dead';
    
    const scrollerRect = DOM.roadHighway.getBoundingClientRect();
    const grateRect = grateEl.getBoundingClientRect();
    const blastX = grateRect.left - scrollerRect.left + (grateRect.width - 140)/2;
    const blastY = grateRect.top - scrollerRect.top + (grateRect.height - 140)/2;
    
    DOM.fireBlastOverlay.style.left = `${blastX}px`;
    DOM.fireBlastOverlay.style.top = `${blastY}px`;
    DOM.fireBlastOverlay.classList.add('explode-anim');
    
    if (state.autoPlay) {
        stopAutoPlay();
    }
    
    state.gameState = 'ended';
    state.stats.gamesPlayed++;
    state.stats.losses++;
    state.stats.netProfit -= state.betAmount;
    state.stats.currentStreak = 0;
    
    state.history.push({ mult: 0.0, win: false });
    saveDatabase();
    
    setTimeout(() => {
        DOM.fireBlastOverlay.classList.remove('explode-anim');
        
        DOM.loseModalLoss.textContent = `$${state.betAmount.toFixed(2)}`;
        DOM.loseModalSteps.textContent = `Lane ${laneIdx + 1}`;
        DOM.modalLose.classList.add('active');
        AudioEngine.playLose();
        
        resetGameControlsUI();
        updateUIStats();
        renderHistoryTags();
    }, 850);
}

function executeCashOut() {
    if (state.gameState !== 'playing' && state.gameState !== 'jumping') return;
    if (state.currentRowIndex === -1) return;
    
    const config = DifficultyConfig[state.riskLevel];
    const reachedMultiplier = config.multipliers[state.currentRowIndex];
    const winAmount = state.betAmount * reachedMultiplier;
    const profit = winAmount - state.betAmount;
    
    state.balance += winAmount;
    updateUIBalance();
    
    state.gameState = 'ended';
    
    state.stats.gamesPlayed++;
    state.stats.wins++;
    state.stats.netProfit += profit;
    if (reachedMultiplier > state.stats.maxMultiplier) {
        state.stats.maxMultiplier = reachedMultiplier;
    }
    state.stats.currentStreak++;
    if (state.stats.currentStreak > state.stats.bestStreak) {
        state.stats.bestStreak = state.stats.currentStreak;
    }
    
    state.history.push({ mult: reachedMultiplier, win: true });
    saveDatabase();
    
    DOM.chickenActor.className = 'chicken-actor dance';
    AudioEngine.playCashOut();
    
    if (state.autoPlay) {
        stopAutoPlay();
    }

    setTimeout(() => {
        DOM.winModalMultiplier.textContent = `${reachedMultiplier.toFixed(2)}x`;
        DOM.winModalWinnings.textContent = `$${winAmount.toFixed(2)}`;
        DOM.modalWin.classList.add('active');
        AudioEngine.playWin();
        
        resetGameControlsUI();
        updateUIStats();
        renderHistoryTags();
    }, 700);
}

function resetGameControlsUI() {
    DOM.btnActionBet.style.display = 'flex';
    DOM.btnActionJump.style.display = 'none';
    DOM.btnActionCashout.style.display = 'none';
    
    DOM.betAmountInput.disabled = false;
    DOM.btnBetHalf.disabled = false;
    DOM.btnBetDouble.disabled = false;
    DOM.btnBetMax.disabled = false;
    DOM.riskPills.forEach(p => p.disabled = false);
    
    const lanes = DOM.roadHighway.querySelectorAll('.road-lane');
    lanes.forEach(l => l.classList.remove('active'));
    
    DOM.roadHighway.parentElement.scrollTo({ left: 0, behavior: 'smooth' });
}

// --- Autoplay loop ---
function scheduleAutoJump() {
    if (state.autoTimer) clearTimeout(state.autoTimer);
    
    state.autoTimer = setTimeout(() => {
        if (state.gameState !== 'playing') return;
        
        const config = DifficultyConfig[state.riskLevel];
        const nextStepIdx = state.currentRowIndex + 1;
        const prospectiveMult = config.multipliers[nextStepIdx];
        
        if (nextStepIdx >= state.autoJumpsCount || prospectiveMult > state.autoTargetCashout) {
            executeCashOut();
        } else {
            executeJump(nextStepIdx);
        }
    }, 850);
}

function stopAutoPlay() {
    if (state.autoTimer) clearTimeout(state.autoTimer);
    state.autoPlay = false;
    DOM.autoPlayCheckbox.checked = false;
    DOM.autoOptionsContainer.classList.remove('expanded');
}

// --- Toast & UI Sync Helpers ---
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast-alert ${type}`;
    toast.textContent = message;
    
    DOM.toastContainer.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 20);
    
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function updateUIBalance() {
    animateNumberDisplay(DOM.displayBalance, parseFloat(DOM.displayBalance.textContent.replace(/[$,]/g, '')), state.balance, "$");
}

function updateUIStats() {
    DOM.statsGames.textContent = state.stats.gamesPlayed;
    DOM.statsWins.textContent = state.stats.wins;
    DOM.statsLosses.textContent = state.stats.losses;
    DOM.statsMaxMult.textContent = `${state.stats.maxMultiplier.toFixed(2)}x`;
    DOM.statsProfit.textContent = `${state.stats.netProfit >= 0 ? '+' : ''}$${state.stats.netProfit.toFixed(2)}`;
    
    if (state.stats.netProfit >= 0) {
        DOM.statsProfit.className = "stats-val green";
    } else {
        DOM.statsProfit.className = "stats-val red";
    }
    
    DOM.streakCurrent.textContent = state.stats.currentStreak;
    DOM.streakBest.textContent = state.stats.bestStreak;
}

function animateNumberDisplay(element, start, end, prefix = "", suffix = "") {
    const duration = 500;
    const startTime = performance.now();
    
    function updateNum(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = progress * (2 - progress);
        const currentVal = start + (end - start) * ease;
        
        element.textContent = `${prefix}${currentVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
        
        if (progress < 1) {
            requestAnimationFrame(updateNum);
        } else {
            element.textContent = `${prefix}${end.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
        }
    }
    requestAnimationFrame(updateNum);
}

function updateSoundButtonIcon() {
    if (AudioEngine.muted) {
        DOM.soundIcon.innerHTML = `
            <line x1="23" y1="9" x2="17" y2="15"></line>
            <line x1="17" y1="9" x2="23" y2="15"></line>
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        `;
    } else {
        DOM.soundIcon.innerHTML = `
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        `;
    }
}

// --- DOM Event Bindings ---
function bindEvents() {
    // Road Grate Click triggers
    const grates = DOM.roadHighway.querySelectorAll('.grate-tile');
    grates.forEach(g => {
        g.addEventListener('click', handleTileClick);
        g.addEventListener('mouseenter', () => {
            const laneIdx = parseInt(g.dataset.lane);
            if (state.gameState === 'playing' && laneIdx === state.currentRowIndex + 1) {
                AudioEngine.playHover();
            }
        });
    });

    // Mute Switch
    DOM.btnSoundToggle.addEventListener('click', () => {
        const isMuted = AudioEngine.toggleMute();
        updateSoundButtonIcon();
        AudioEngine.playClick();
        saveDatabase();
        showToast(isMuted ? "Sound Muted" : "Sound Enabled", "success");
    });
    
    // Settings Modals
    DOM.btnSettingsOpen.addEventListener('click', () => {
        AudioEngine.playClick();
        DOM.modalSettings.classList.add('active');
    });
    
    DOM.btnSettingsClose.addEventListener('click', () => {
        AudioEngine.playClick();
        DOM.modalSettings.classList.remove('active');
    });
    
    DOM.settingsVolume.addEventListener('input', (e) => {
        AudioEngine.setVolume(parseFloat(e.target.value));
        saveDatabase();
    });
    
    DOM.settingsParticles.addEventListener('change', (e) => {
        AudioEngine.playClick();
        if (e.target.checked) {
            DOM.bgParticles.style.display = 'block';
            renderBgParticles();
        } else {
            DOM.bgParticles.style.display = 'none';
        }
        saveDatabase();
    });
    
    DOM.btnSettingsReset.addEventListener('click', () => {
        AudioEngine.playClick();
        if (confirm("Are you sure you want to reset all game statistics?")) {
            state.stats = {
                gamesPlayed: 0,
                wins: 0,
                losses: 0,
                maxMultiplier: 1.0,
                netProfit: 0.0,
                currentStreak: 0,
                bestStreak: 0
            };
            state.history = [];
            saveDatabase();
            updateUIStats();
            renderHistoryTags();
            showToast("Stats reset successfully!");
        }
    });

    // Close Win/Lose modals
    DOM.btnWinClose.addEventListener('click', () => {
        AudioEngine.playClick();
        DOM.modalWin.classList.remove('active');
    });
    
    DOM.btnLoseClose.addEventListener('click', () => {
        AudioEngine.playClick();
        DOM.modalLose.classList.remove('active');
    });

    // Bet size increments
    DOM.btnBetHalf.addEventListener('click', () => {
        AudioEngine.playClick();
        const currentVal = parseFloat(DOM.betAmountInput.value);
        DOM.betAmountInput.value = Math.max(0.1, currentVal / 2).toFixed(2);
    });
    
    DOM.btnBetDouble.addEventListener('click', () => {
        AudioEngine.playClick();
        const currentVal = parseFloat(DOM.betAmountInput.value);
        DOM.betAmountInput.value = Math.min(state.balance, currentVal * 2).toFixed(2);
    });
    
    DOM.btnBetMax.addEventListener('click', () => {
        AudioEngine.playClick();
        DOM.betAmountInput.value = state.balance.toFixed(2);
    });
    
    // Difficulty pill buttons listener
    DOM.riskPills.forEach(pill => {
        pill.addEventListener('click', (e) => {
            AudioEngine.playClick();
            DOM.riskPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            
            state.riskLevel = pill.dataset.risk;
            
            // Sync percentage texts
            const config = DifficultyConfig[state.riskLevel];
            DOM.displayDangerChance.textContent = `${Math.round(config.dangerChance * 100)}%`;
            
            buildMultiplierLadder();
            syncRoadGrateMultipliers();
        });
    });

    // Main Bet Action trigger
    DOM.btnActionBet.addEventListener('click', startBetRun);
    
    // Jump GO CTA
    DOM.btnActionJump.addEventListener('click', () => {
        if (state.gameState !== 'playing') return;
        executeJump(state.currentRowIndex + 1);
    });
    
    DOM.btnActionCashout.addEventListener('click', executeCashOut);

    // Autoplay toggle triggers
    DOM.autoPlayCheckbox.addEventListener('change', (e) => {
        AudioEngine.playClick();
        state.autoPlay = e.target.checked;
        if (state.autoPlay) {
            DOM.autoOptionsContainer.classList.add('expanded');
        } else {
            DOM.autoOptionsContainer.classList.remove('expanded');
        }
    });
    
    DOM.autoJumpsInput.addEventListener('change', (e) => {
        state.autoJumpsCount = parseInt(e.target.value);
    });
    
    DOM.autoCashoutInput.addEventListener('change', (e) => {
        state.autoTargetCashout = parseFloat(e.target.value);
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
        if (state.gameState === 'playing') {
            if (e.code === 'Space') {
                e.preventDefault();
                DOM.btnActionJump.click();
            } else if (e.code === 'Enter') {
                e.preventDefault();
                DOM.btnActionCashout.click();
            }
        }
    });

    // Mobile View tabs togglers
    DOM.tabBtnGame.addEventListener('click', () => {
        AudioEngine.playClick();
        DOM.tabBtnGame.classList.add('active');
        DOM.tabBtnStats.classList.remove('active');
        
        DOM.panelLeft.classList.remove('mobile-hidden');
        DOM.panelCenter.classList.remove('mobile-hidden');
        DOM.panelRight.classList.remove('mobile-visible');
    });
    
    DOM.tabBtnStats.addEventListener('click', () => {
        AudioEngine.playClick();
        DOM.tabBtnStats.classList.add('active');
        DOM.tabBtnGame.classList.remove('active');
        
        DOM.panelLeft.classList.add('mobile-hidden');
        DOM.panelCenter.classList.add('mobile-hidden');
        DOM.panelRight.classList.add('mobile-visible');
    });
    
    // Window Resize listener to realign chicken position perfectly
    window.addEventListener('resize', resetChickenPosition);
}
