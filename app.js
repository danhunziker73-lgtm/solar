/**
 * Sola - UI & Canvas Application Controller
 */

// Application State
const state = {
    // Solar Settings
    panelWp: 800,
    panelAzimuth: 180, // 180 = South
    panelTilt: 30,
    electricityPrice: 0.35,
    selfConsumptionRate: 0.80, // 80%
    latitude: 50.11, // Frankfurt
    longitude: 8.68,

    // Photo Calibration Settings
    camFov: 75,
    camAzimuth: 180,
    camElevation: 0,

    // Drawing State
    activeTool: 'brush', // 'brush' or 'eraser'
    brushSize: 30,
    photoImage: null,
    
    // Undo buffer
    undoStack: [],
    maxUndoStates: 15
};

// UI Elements
let inputWp, inputAzimuth, inputTilt, inputPrice, inputConsumption, inputLat, inputLng;
let valWp, valAzimuth, valTilt, valPrice, valConsumption;
let inputFov, inputCamAz, inputCamEl, valFov, valCamAz, valCamEl;
let dropZone, fileInput, placeholderUi, canvasContainer;
let photoCanvas, maskCanvas, overlayCanvas;
let photoCtx, maskCtx, overlayCtx;

// Offscreen Buffer for drawing mask (saves resolution independent of screen resize)
let bufferCanvas, bufferCtx;

// Constants for photo canvas default size
const BUFFER_WIDTH = 1280;
const BUFFER_HEIGHT = 720;

// Initialize when DOM loaded
document.addEventListener('DOMContentLoaded', () => {
    initDOMElements();
    setupOffscreenBuffer();
    setupEventListeners();
    setupCanvasDrawing();
    initModal();
    
    // Initial run
    updateCalculations();
});

function initDOMElements() {
    // Sliders
    inputWp = document.getElementById('input-wp');
    inputAzimuth = document.getElementById('input-azimuth');
    inputTilt = document.getElementById('input-tilt');
    inputPrice = document.getElementById('input-price');
    inputConsumption = document.getElementById('input-consumption');
    inputLat = document.getElementById('input-lat');
    inputLng = document.getElementById('input-lng');

    // Values labels
    valWp = document.getElementById('val-wp');
    valAzimuth = document.getElementById('val-azimuth');
    valTilt = document.getElementById('val-tilt');
    valPrice = document.getElementById('val-price');
    valConsumption = document.getElementById('val-consumption');

    // Calibration
    inputFov = document.getElementById('input-fov');
    inputCamAz = document.getElementById('input-cam-az');
    inputCamEl = document.getElementById('input-cam-el');
    valFov = document.getElementById('val-fov');
    valCamAz = document.getElementById('val-cam-az');
    valCamEl = document.getElementById('val-cam-el');

    // Canvas wrapper
    dropZone = document.getElementById('drop-zone');
    fileInput = document.getElementById('file-input');
    placeholderUi = document.getElementById('placeholder-ui');
    canvasContainer = document.getElementById('canvas-container');
    
    photoCanvas = document.getElementById('photo-canvas');
    maskCanvas = document.getElementById('mask-canvas');
    overlayCanvas = document.getElementById('overlay-canvas');

    photoCtx = photoCanvas.getContext('2d');
    maskCtx = maskCanvas.getContext('2d');
    overlayCtx = overlayCanvas.getContext('2d');
}

function setupOffscreenBuffer() {
    bufferCanvas = document.createElement('canvas');
    bufferCanvas.width = BUFFER_WIDTH;
    bufferCanvas.height = BUFFER_HEIGHT;
    bufferCtx = bufferCanvas.getContext('2d');
    
    // Clear buffer to fully transparent
    bufferCtx.clearRect(0, 0, BUFFER_WIDTH, BUFFER_HEIGHT);
}

function setupEventListeners() {
    // Slider values updates
    inputWp.addEventListener('input', (e) => {
        state.panelWp = parseInt(e.target.value);
        valWp.textContent = `${state.panelWp} W`;
        updateCalculations();
    });

    inputAzimuth.addEventListener('input', (e) => {
        state.panelAzimuth = parseInt(e.target.value);
        valAzimuth.textContent = getAzimuthLabel(state.panelAzimuth);
        // By default, match photo camera centering to panel direction to help user
        if (!state.photoImage) {
            state.camAzimuth = state.panelAzimuth;
            inputCamAz.value = state.panelAzimuth;
            valCamAz.textContent = `${state.panelAzimuth}°`;
        }
        updateCalculations();
        drawOverlays();
    });

    inputTilt.addEventListener('input', (e) => {
        state.panelTilt = parseInt(e.target.value);
        valTilt.textContent = `${state.panelTilt}°`;
        updateCalculations();
    });

    inputPrice.addEventListener('input', (e) => {
        state.electricityPrice = parseFloat(e.target.value);
        valPrice.textContent = `${state.electricityPrice.toFixed(2)} €`;
        updateCalculations();
    });

    inputConsumption.addEventListener('input', (e) => {
        state.selfConsumptionRate = parseInt(e.target.value) / 100;
        valConsumption.textContent = `${e.target.value}%`;
        updateCalculations();
    });

    inputLat.addEventListener('change', (e) => {
        state.latitude = parseFloat(e.target.value) || 50.11;
        updateCalculations();
        drawOverlays();
    });

    inputLng.addEventListener('change', (e) => {
        state.longitude = parseFloat(e.target.value) || 8.68;
        updateCalculations();
        drawOverlays();
    });

    // Calibration sliders
    inputFov.addEventListener('input', (e) => {
        state.camFov = parseInt(e.target.value);
        valFov.textContent = `${state.camFov}°`;
        updateCalculations();
        drawOverlays();
    });

    inputCamAz.addEventListener('input', (e) => {
        state.camAzimuth = parseInt(e.target.value);
        valCamAz.textContent = `${state.camAzimuth}°`;
        updateCalculations();
        drawOverlays();
    });

    inputCamEl.addEventListener('input', (e) => {
        state.camElevation = parseInt(e.target.value);
        valCamEl.textContent = `${state.camElevation}°`;
        updateCalculations();
        drawOverlays();
    });

    // Geolocation button
    document.getElementById('btn-geolocation').addEventListener('click', () => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const lat = parseFloat(position.coords.latitude.toFixed(4));
                    const lng = parseFloat(position.coords.longitude.toFixed(4));
                    state.latitude = lat;
                    state.longitude = lng;
                    inputLat.value = lat;
                    inputLng.value = lng;
                    showNotification('Standort erfolgreich aktualisiert!', 'info');
                    updateCalculations();
                    drawOverlays();
                },
                (error) => {
                    showNotification('Standort konnte nicht ermittelt werden. Bitte manuell eingeben.', 'error');
                }
            );
        } else {
            showNotification('Geolocation wird von diesem Browser nicht unterstützt.', 'error');
        }
    });

    // Mobile orientation helpers
    document.getElementById('btn-read-compass').addEventListener('click', async () => {
        // Request compass access (especially iOS 13+)
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
            try {
                const permission = await DeviceOrientationEvent.requestPermission();
                if (permission === 'granted') {
                    startCompassRead();
                } else {
                    showNotification('Sensor-Zugriff verweigert.', 'error');
                }
            } catch (err) {
                showNotification('Fehler beim Sensor-Zugriff.', 'error');
            }
        } else {
            startCompassRead();
        }
    });

    document.getElementById('btn-read-tilt').addEventListener('click', async () => {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
            try {
                const permission = await DeviceOrientationEvent.requestPermission();
                if (permission === 'granted') {
                    startTiltRead();
                } else {
                    showNotification('Sensor-Zugriff verweigert.', 'error');
                }
            } catch (err) {
                showNotification('Fehler beim Sensor-Zugriff.', 'error');
            }
        } else {
            startTiltRead();
        }
    });

    // File uploads & Drag and drop
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleUploadedFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleUploadedFile(e.target.files[0]);
        }
    });

    // Toolbar buttons
    document.getElementById('tool-brush').addEventListener('click', (e) => {
        state.activeTool = 'brush';
        document.getElementById('tool-eraser').classList.remove('active');
        e.currentTarget.classList.add('active');
    });

    document.getElementById('tool-eraser').addEventListener('click', (e) => {
        state.activeTool = 'eraser';
        document.getElementById('tool-brush').classList.remove('active');
        e.currentTarget.classList.add('active');
    });

    const brushSizeSlider = document.getElementById('input-brush-size');
    brushSizeSlider.addEventListener('input', (e) => {
        state.brushSize = parseInt(e.target.value);
    });

    document.getElementById('btn-undo').addEventListener('click', () => {
        undoLastStroke();
    });

    document.getElementById('btn-clear-mask').addEventListener('click', () => {
        if (confirm('Möchtest du die gesamte Verschattungsmaske zurücksetzen?')) {
            clearShadingMask();
        }
    });

    // Season selector for daily chart
    document.getElementById('season-selector').addEventListener('change', () => {
        renderHourlyChart();
    });

    // Tab switcher for charts
    const tabDaily = document.getElementById('tab-daily');
    const tabMonthly = document.getElementById('tab-monthly');
    const chartDailyWrap = document.getElementById('chart-hourly-container');
    const chartMonthlyWrap = document.getElementById('chart-monthly-container');

    tabDaily.addEventListener('click', () => {
        tabDaily.classList.add('active');
        tabDaily.setAttribute('aria-selected', 'true');
        tabMonthly.classList.remove('active');
        tabMonthly.setAttribute('aria-selected', 'false');
        chartDailyWrap.style.display = 'block';
        chartMonthlyWrap.style.display = 'none';
        renderHourlyChart();
    });

    tabMonthly.addEventListener('click', () => {
        tabMonthly.classList.add('active');
        tabMonthly.setAttribute('aria-selected', 'true');
        tabDaily.classList.remove('active');
        tabDaily.setAttribute('aria-selected', 'false');
        chartDailyWrap.style.display = 'none';
        chartMonthlyWrap.style.display = 'block';
        renderMonthlyChart();
    });

    // Global resize event to keep canvas fitting nicely
    window.addEventListener('resize', () => {
        if (state.photoImage) {
            resizeCanvases();
        }
    });
}

function getAzimuthLabel(deg) {
    let cardinal = "Süden";
    if (deg >= 337.5 || deg < 22.5) cardinal = "Norden";
    else if (deg >= 22.5 && deg < 67.5) cardinal = "Nord-Ost";
    else if (deg >= 67.5 && deg < 112.5) cardinal = "Osten";
    else if (deg >= 112.5 && deg < 157.5) cardinal = "Süd-Ost";
    else if (deg >= 157.5 && deg < 202.5) cardinal = "Süden";
    else if (deg >= 202.5 && deg < 247.5) cardinal = "Süd-West";
    else if (deg >= 247.5 && deg < 292.5) cardinal = "Westen";
    else if (deg >= 292.5 && deg < 337.5) cardinal = "Nord-West";
    
    return `${deg}° (${cardinal})`;
}

// Read smartphone sensors
function startCompassRead() {
    showNotification('Halte das Handy in Panelrichtung...', 'info');
    
    let sampleCount = 0;
    let sum = 0;

    const handleOrientation = (event) => {
        let heading = event.webkitCompassHeading || (360 - event.alpha);
        if (heading !== undefined && !isNaN(heading)) {
            sum += heading;
            sampleCount++;
            
            if (sampleCount >= 20) {
                // Average the readings
                let finalHeading = Math.round(sum / sampleCount);
                state.panelAzimuth = finalHeading;
                inputAzimuth.value = finalHeading;
                valAzimuth.textContent = getAzimuthLabel(finalHeading);
                
                // Align camera offset too
                if (!state.photoImage) {
                    state.camAzimuth = finalHeading;
                    inputCamAz.value = finalHeading;
                    valCamAz.textContent = `${finalHeading}°`;
                }

                window.removeEventListener('deviceorientation', handleOrientation);
                showNotification(`Azimut eingelesen: ${finalHeading}°`, 'success');
                updateCalculations();
                drawOverlays();
            }
        }
    };

    window.addEventListener('deviceorientation', handleOrientation);
    // Timeout after 6 seconds if sensors not responsive
    setTimeout(() => {
        window.removeEventListener('deviceorientation', handleOrientation);
    }, 6000);
}

function startTiltRead() {
    showNotification('Lege das Handy flach auf das Panel...', 'info');
    
    let sampleCount = 0;
    let sum = 0;

    const handleOrientation = (event) => {
        // Beta: front-to-back tilt (-180 to 180). Gamma: left-to-right (-90 to 90).
        let beta = event.beta; 
        if (beta !== undefined && !isNaN(beta)) {
            // Adjust so that flat = 0, and vertical = 90
            let tilt = Math.abs(Math.round(beta));
            if (tilt > 90) tilt = 180 - tilt; // clamp if upside down
            
            sum += tilt;
            sampleCount++;
            
            if (sampleCount >= 20) {
                let finalTilt = Math.round(sum / sampleCount);
                state.panelTilt = finalTilt;
                inputTilt.value = finalTilt;
                valTilt.textContent = `${finalTilt}°`;

                window.removeEventListener('deviceorientation', handleOrientation);
                showNotification(`Neigung eingelesen: ${finalTilt}°`, 'success');
                updateCalculations();
            }
        }
    };

    window.addEventListener('deviceorientation', handleOrientation);
    setTimeout(() => {
        window.removeEventListener('deviceorientation', handleOrientation);
    }, 6000);
}

// Handling photo uploading
function handleUploadedFile(file) {
    if (!file.type.startsWith('image/')) {
        showNotification('Bitte wähle eine gültige Bilddatei aus.', 'error');
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            state.photoImage = img;
            
            // Show canvas wrapper, hide upload UI
            placeholderUi.style.display = 'none';
            canvasContainer.style.display = 'block';

            // Reset mask buffer for the new image (transparent black)
            bufferCtx.clearRect(0, 0, BUFFER_WIDTH, BUFFER_HEIGHT);
            state.undoStack = [];
            
            // Configure screen size and draw
            resizeCanvases();
            
            showNotification('Bild geladen! Richte nun die Himmelsrichtungen aus.', 'success');
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function resizeCanvases() {
    if (!state.photoImage) return;

    // We want the canvases to match the container width and scale down proportionally
    const wrapper = dropZone;
    const wrapperWidth = wrapper.clientWidth;
    
    // Match the aspect ratio of the uploaded image
    const imgRatio = state.photoImage.height / state.photoImage.width;
    const targetHeight = wrapperWidth * imgRatio;
    
    wrapper.style.height = `${targetHeight}px`;

    // Set canvas dimensions
    const cWidth = wrapperWidth;
    const cHeight = targetHeight;

    photoCanvas.width = cWidth;
    photoCanvas.height = cHeight;
    maskCanvas.width = cWidth;
    maskCanvas.height = cHeight;
    overlayCanvas.width = cWidth;
    overlayCanvas.height = cHeight;

    // Draw background image scaled
    photoCtx.drawImage(state.photoImage, 0, 0, cWidth, cHeight);

    // Redraw mask and overlay lines
    drawMaskOnScreen();
    drawOverlays();
}

// Drawing custom mask on offscreen buffer and rendering on screen
function drawMaskOnScreen() {
    maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    // Draw the offscreen high-res mask stretched onto the screen canvas
    maskCtx.drawImage(bufferCanvas, 0, 0, maskCanvas.width, maskCanvas.height);
}

function setupCanvasDrawing() {
    let isDrawing = false;
    let lastX = 0;
    let lastY = 0;

    const getMouseCoords = (e) => {
        const rect = overlayCanvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        
        // Return relative position (0 to 1) on visible canvas
        return {
            x: (clientX - rect.left) / rect.width,
            y: (clientY - rect.top) / rect.height
        };
    };

    const startDraw = (e) => {
        if (!state.photoImage) return;
        e.preventDefault();
        
        isDrawing = true;
        const rel = getMouseCoords(e);
        // Map to offscreen buffer coordinates
        lastX = rel.x * BUFFER_WIDTH;
        lastY = rel.y * BUFFER_HEIGHT;

        // Save state for undo before drawing starts
        saveUndoState();
    };

    const draw = (e) => {
        if (!isDrawing) return;
        e.preventDefault();
        
        const rel = getMouseCoords(e);
        const curX = rel.x * BUFFER_WIDTH;
        const curY = rel.y * BUFFER_HEIGHT;

        // Draw line on the offscreen mask buffer
        bufferCtx.beginPath();
        bufferCtx.moveTo(lastX, lastY);
        bufferCtx.lineTo(curX, curY);
        
        // Pinsel-Optionen
        bufferCtx.lineWidth = state.brushSize;
        bufferCtx.lineCap = 'round';
        bufferCtx.lineJoin = 'round';

        if (state.activeTool === 'brush') {
            bufferCtx.globalCompositeOperation = 'source-over';
            bufferCtx.strokeStyle = 'rgba(239, 68, 68, 0.7)'; // Red tint for drawn shading mask
        } else {
            // Eraser mode
            bufferCtx.globalCompositeOperation = 'destination-out';
            bufferCtx.strokeStyle = 'rgba(0,0,0,1)';
        }

        bufferCtx.stroke();
        
        lastX = curX;
        lastY = curY;

        // Sync onto screen view
        drawMaskOnScreen();
    };

    const stopDraw = () => {
        if (isDrawing) {
            isDrawing = false;
            // Redraw calculations taking shading into account
            updateCalculations();
        }
    };

    // Overlay canvas mouse listeners
    overlayCanvas.addEventListener('mousedown', startDraw);
    overlayCanvas.addEventListener('mousemove', draw);
    overlayCanvas.addEventListener('mouseup', stopDraw);
    overlayCanvas.addEventListener('mouseleave', stopDraw);

    // Touch support for mobiles
    overlayCanvas.addEventListener('touchstart', startDraw);
    overlayCanvas.addEventListener('touchmove', draw, { passive: false });
    overlayCanvas.addEventListener('touchend', stopDraw);
}

function saveUndoState() {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = BUFFER_WIDTH;
    tempCanvas.height = BUFFER_HEIGHT;
    tempCanvas.getContext('2d').drawImage(bufferCanvas, 0, 0);
    
    state.undoStack.push(tempCanvas);
    if (state.undoStack.length > state.maxUndoStates) {
        state.undoStack.shift();
    }
}

function undoLastStroke() {
    if (state.undoStack.length > 0) {
        const prevState = state.undoStack.pop();
        bufferCtx.clearRect(0, 0, BUFFER_WIDTH, BUFFER_HEIGHT);
        bufferCtx.drawImage(prevState, 0, 0);
        
        drawMaskOnScreen();
        updateCalculations();
        showNotification('Rückgängig gemacht', 'info');
    } else {
        showNotification('Nichts mehr zum Rückgängig machen.', 'info');
    }
}

function clearShadingMask() {
    saveUndoState();
    bufferCtx.clearRect(0, 0, BUFFER_WIDTH, BUFFER_HEIGHT);
    drawMaskOnScreen();
    updateCalculations();
    showNotification('Maske gelöscht!', 'info');
}

// Check if specific azimuth/elevation is shaded
function checkShading(azimuth, elevation) {
    if (!state.photoImage) return false;

    // Use our utility coordinates projection in SolarEngine
    const pt = SolarEngine.getCanvasCoordinates(
        azimuth,
        elevation,
        state.camAzimuth,
        state.camElevation,
        state.camFov,
        BUFFER_WIDTH,
        BUFFER_HEIGHT
    );

    if (!pt) {
        // Off screen: if the sun is below horizon, it's irrelevant.
        // If above horizon and off-screen, we assume unshaded (safety approach)
        return false;
    }

    // Read pixel alpha value from offscreen buffer canvas
    // Canvas coordinate coordinates must be rounded
    const x = Math.floor(pt.x);
    const y = Math.floor(pt.y);

    if (x < 0 || x >= BUFFER_WIDTH || y < 0 || y >= BUFFER_HEIGHT) {
        return false;
    }

    const pixel = bufferCtx.getImageData(x, y, 1, 1).data;
    // pixel[3] is Alpha channel (0 to 255). If > 10, it counts as painted/shaded.
    return pixel[3] > 10;
}

// Calculate the sky view factor
function calculateSkyViewFactor() {
    if (!state.photoImage) return 1.0;

    // Sample points in the horizon sky hemisphere (elevation 5° to 85° and azimuth within camera view)
    let totalSamples = 0;
    let shadedSamples = 0;

    const hFovHalf = state.camFov / 2;
    const vFovHalf = (state.camFov * (BUFFER_HEIGHT / BUFFER_WIDTH)) / 2;

    // Sample grid points inside the camera frame
    for (let dAz = -hFovHalf; dAz <= hFovHalf; dAz += 5) {
        for (let dEl = -vFovHalf; dEl <= vFovHalf; dEl += 5) {
            const az = (state.camAzimuth + dAz + 360) % 360;
            const el = state.camElevation + dEl;

            if (el > 0) { // Only count points above the horizon
                totalSamples++;
                if (checkShading(az, el)) {
                    shadedSamples++;
                }
            }
        }
    }

    if (totalSamples === 0) return 1.0;
    return 1.0 - (shadedSamples / totalSamples);
}

// Overlay rendering: Sun Paths + Compass markings on Overlay Canvas
function drawOverlays() {
    overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    if (!state.photoImage) return;

    const w = overlayCanvas.width;
    const h = overlayCanvas.height;
    const vFov = state.camFov * (h / w);

    // 1. Draw Horizon Line (Elevation = 0)
    drawGridLine(0, 0, 360, 0, 'rgba(255, 255, 255, 0.4)', 2, 'Horizon (0°)');

    // 2. Draw Compass Markings (Vertical grid lines)
    overlayCtx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    overlayCtx.font = '11px Plus Jakarta Sans';
    overlayCtx.textAlign = 'center';

    const minAz = state.camAzimuth - state.camFov/2;
    const maxAz = state.camAzimuth + state.camFov/2;

    // Draw every 10 degrees
    const startAz = Math.ceil(minAz / 10) * 10;
    for (let az = startAz; az <= maxAz; az += 10) {
        const compassAz = (az + 360) % 360;
        const ptTop = SolarEngine.getCanvasCoordinates(compassAz, state.camElevation + vFov/2, state.camAzimuth, state.camElevation, state.camFov, w, h);
        const ptBottom = SolarEngine.getCanvasCoordinates(compassAz, state.camElevation - vFov/2, state.camAzimuth, state.camElevation, state.camFov, w, h);

        if (ptTop && ptBottom) {
            overlayCtx.beginPath();
            overlayCtx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            overlayCtx.lineWidth = 1;
            overlayCtx.moveTo(ptTop.x, 0);
            overlayCtx.lineTo(ptBottom.x, h);
            overlayCtx.stroke();

            // Label headings
            let label = `${compassAz}°`;
            if (compassAz === 0 || compassAz === 360) label = 'N (0°)';
            else if (compassAz === 90) label = 'O (90°)';
            else if (compassAz === 180) label = 'S (180°)';
            else if (compassAz === 270) label = 'W (270°)';

            overlayCtx.fillText(label, ptTop.x, h - 10);
        }
    }

    // 3. Draw Elevation Markings (Horizontal lines)
    overlayCtx.textAlign = 'left';
    const minEl = state.camElevation - vFov/2;
    const maxEl = state.camElevation + vFov/2;
    const startEl = Math.ceil(minEl / 10) * 10;

    for (let el = startEl; el <= maxEl; el += 10) {
        if (el === 0) continue; // Already drew horizon
        
        const ptLeft = SolarEngine.getCanvasCoordinates(state.camAzimuth - state.camFov/2, el, state.camAzimuth, state.camElevation, state.camFov, w, h);
        const ptRight = SolarEngine.getCanvasCoordinates(state.camAzimuth + state.camFov/2, el, state.camAzimuth, state.camElevation, state.camFov, w, h);

        if (ptLeft && ptRight) {
            overlayCtx.beginPath();
            overlayCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            overlayCtx.moveTo(0, ptLeft.y);
            overlayCtx.lineTo(w, ptRight.y);
            overlayCtx.stroke();
            overlayCtx.fillText(`${el}°`, 10, ptLeft.y - 3);
        }
    }

    // 4. Draw representative Sun Paths
    // Summer (June 21), Equinox (March 21), Winter (Dec 21)
    const paths = [
        { month: 5, label: '☀️ 21. Juni (Sommer)', color: '#f59e0b' },
        { month: 2, label: '🌱🍁 21. März / Sept', color: '#10b981' },
        { month: 11, label: '❄️ 21. Dez (Winter)', color: '#3b82f6' }
    ];

    paths.forEach(p => {
        overlayCtx.beginPath();
        overlayCtx.strokeStyle = p.color;
        overlayCtx.lineWidth = 3;
        overlayCtx.setLineDash([]);
        
        let first = true;
        
        // Loop time from 4:00 to 20:00 to draw solar path curves
        for (let hour = 4.0; hour <= 20.0; hour += 0.2) {
            const date = new Date(2026, p.month, 21, Math.floor(hour), (hour % 1) * 60);
            const sunPos = SolarEngine.getSolarPosition(date, state.latitude, state.longitude);
            
            if (sunPos.elevation > 0) {
                const pt = SolarEngine.getCanvasCoordinates(
                    sunPos.azimuth,
                    sunPos.elevation,
                    state.camAzimuth,
                    state.camElevation,
                    state.camFov,
                    w,
                    h
                );

                if (pt) {
                    if (first) {
                        overlayCtx.moveTo(pt.x, pt.y);
                        first = false;
                    } else {
                        overlayCtx.lineTo(pt.x, pt.y);
                    }
                }
            }
        }
        overlayCtx.stroke();

        // Draw hours markers along the sun path (every hour from 6 to 18)
        for (let hour = 6; hour <= 18; hour += 2) {
            const date = new Date(2026, p.month, 21, hour, 0);
            const sunPos = SolarEngine.getSolarPosition(date, state.latitude, state.longitude);

            if (sunPos.elevation > 0) {
                const pt = SolarEngine.getCanvasCoordinates(sunPos.azimuth, sunPos.elevation, state.camAzimuth, state.camElevation, state.camFov, w, h);
                if (pt) {
                    // Check if this hour is shaded right now
                    const isShaded = checkShading(sunPos.azimuth, sunPos.elevation);

                    overlayCtx.beginPath();
                    overlayCtx.arc(pt.x, pt.y, 6, 0, 2*Math.PI);
                    overlayCtx.fillStyle = isShaded ? '#ef4444' : '#fff';
                    overlayCtx.fill();
                    overlayCtx.strokeStyle = '#000';
                    overlayCtx.lineWidth = 1.5;
                    overlayCtx.stroke();

                    // Text label
                    overlayCtx.fillStyle = '#fff';
                    overlayCtx.font = 'bold 9px Plus Jakarta Sans';
                    overlayCtx.textAlign = 'center';
                    overlayCtx.fillText(`${hour}h`, pt.x, pt.y - 10);
                }
            }
        }
    });
}

function drawGridLine(az1, el1, az2, el2, color, width, label) {
    const w = overlayCanvas.width;
    const h = overlayCanvas.height;
    
    overlayCtx.beginPath();
    overlayCtx.strokeStyle = color;
    overlayCtx.lineWidth = width;

    let first = true;
    for (let az = az1; az <= az2; az += 5) {
        const pt = SolarEngine.getCanvasCoordinates(az, el1, state.camAzimuth, state.camElevation, state.camFov, w, h);
        if (pt) {
            if (first) {
                overlayCtx.moveTo(pt.x, pt.y);
                first = false;
            } else {
                overlayCtx.lineTo(pt.x, pt.y);
            }
        }
    }
    overlayCtx.stroke();

    if (label) {
        const ptLabel = SolarEngine.getCanvasCoordinates(state.camAzimuth - state.camFov/2 + 5, el1, state.camAzimuth, state.camElevation, state.camFov, w, h);
        if (ptLabel) {
            overlayCtx.fillStyle = color;
            overlayCtx.font = '10px Plus Jakarta Sans';
            overlayCtx.fillText(label, 15, ptLabel.y - 4);
        }
    }
}

// Running Core Solar Calculations
let calculationResults = null;

function updateCalculations() {
    const skyView = calculateSkyViewFactor();

    // Call SolarEngine to calculate production yields
    calculationResults = SolarEngine.calculateProduction({
        latitude: state.latitude,
        longitude: state.longitude,
        panelWp: state.panelWp,
        tilt: state.panelTilt,
        azimuth: state.panelAzimuth,
        shadingMask: checkShading,
        skyViewFactor: skyView
    });

    // Update KPI panels in DOM
    document.getElementById('kpi-yield').textContent = `${calculationResults.annualYield} kWh`;
    document.getElementById('kpi-yield-sub').textContent = `Optimal: ${calculationResults.annualYieldUnshaded} kWh`;
    
    const shadedLoss = calculationResults.shadingLossPercent;
    const lossEl = document.getElementById('kpi-shading-loss');
    lossEl.textContent = `${shadedLoss}% Einbuße`;
    if (shadedLoss > 15) {
        lossEl.style.color = '#ef4444'; // Red for heavy loss
    } else if (shadedLoss > 5) {
        lossEl.style.color = '#f97316'; // Orange
    } else {
        lossEl.style.color = '#10b981'; // Green for minor/no loss
    }

    // Calculations: Financial, amortisation and environment
    // Yield * electricityPrice * selfConsumptionRate
    const annualSavings = calculationResults.annualYield * state.electricityPrice * state.selfConsumptionRate;
    document.getElementById('kpi-savings').textContent = `${annualSavings.toFixed(2).replace('.', ',')} €`;
    document.getElementById('kpi-savings-sub').textContent = `bei ${Math.round(state.selfConsumptionRate*100)}% Eigenverbrauch`;

    // Amortisation: assume standard balcony cost of 450€
    const systemCost = 450;
    const paybackYears = annualSavings > 0 ? (systemCost / annualSavings) : 99;
    document.getElementById('kpi-payback').textContent = paybackYears < 99 
        ? `${paybackYears.toFixed(1).replace('.', ',')} Jahre` 
        : 'nie';

    // CO2 offset: 380g CO2 savings per kWh solar in German grid mix
    const co2OffsetKg = Math.round(calculationResults.annualYield * 0.38);
    document.getElementById('kpi-co2').textContent = `${co2OffsetKg} kg`;

    // Redraw charts
    renderCharts();
}

function renderCharts() {
    const dailyTab = document.getElementById('tab-daily');
    if (dailyTab.classList.contains('active')) {
        renderHourlyChart();
    } else {
        renderMonthlyChart();
    }
}

// Draw dynamic SVG charts
function renderHourlyChart() {
    const container = document.getElementById('hourly-chart-wrapper');
    const season = document.getElementById('season-selector').value;
    const data = calculationResults.hourlyProfiles[season];

    if (!data || data.length === 0) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    
    // Find max value for scaling
    const maxPower = Math.max(...data.map(d => d.powerUnshaded), 100);

    const padding = { top: 20, right: 20, bottom: 30, left: 45 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    // Create SVG elements
    let svg = `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;

    // Draw grid horizontal lines
    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
        const y = padding.top + chartH - (i / gridLines) * chartH;
        const val = Math.round((i / gridLines) * maxPower);
        svg += `
            <line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="rgba(255,255,255,0.05)" stroke-width="1" />
            <text x="${padding.left - 8}" y="${y + 4}" fill="#64748b" font-size="10" font-family="Plus Jakarta Sans" text-anchor="end">${val} W</text>
        `;
    }

    // Coordinates points
    const getX = (hour) => padding.left + ((hour - 4) / 16) * chartW; // Plot hours 4:00 to 20:00
    const getY = (power) => padding.top + chartH - (power / maxPower) * chartH;

    // Filter relevant hours (4 to 20)
    const plotData = data.filter(d => d.hour >= 4 && d.hour <= 20);

    // 1. Draw Unshaded Area Path
    let areaPathUnshaded = `M ${getX(plotData[0].hour)} ${getY(0)}`;
    plotData.forEach(d => {
        areaPathUnshaded += ` L ${getX(d.hour)} ${getY(d.powerUnshaded)}`;
    });
    areaPathUnshaded += ` L ${getX(plotData[plotData.length - 1].hour)} ${getY(0)} Z`;
    
    svg += `<path d="${areaPathUnshaded}" fill="rgba(245, 158, 11, 0.05)" stroke="var(--color-solar-yellow)" stroke-width="2" stroke-dasharray="4 4" />`;

    // 2. Draw Shaded Area Path
    let areaPathShaded = `M ${getX(plotData[0].hour)} ${getY(0)}`;
    plotData.forEach(d => {
        areaPathShaded += ` L ${getX(d.hour)} ${getY(d.powerShaded)}`;
    });
    areaPathShaded += ` L ${getX(plotData[plotData.length - 1].hour)} ${getY(0)} Z`;

    svg += `<path d="${areaPathShaded}" fill="rgba(245, 158, 11, 0.2)" stroke="var(--color-solar-orange)" stroke-width="2.5" />`;

    // Draw X-axis hourly labels (every 2 hours)
    for (let h = 4; h <= 20; h += 2) {
        const x = getX(h);
        svg += `
            <line x1="${x}" y1="${padding.top + chartH}" x2="${x}" y2="${padding.top + chartH + 5}" stroke="rgba(255,255,255,0.1)" />
            <text x="${x}" y="${padding.top + chartH + 18}" fill="#64748b" font-size="10" font-family="Plus Jakarta Sans" text-anchor="middle">${h}h</text>
        `;
    }

    svg += `</svg>`;
    container.innerHTML = svg;
}

function renderMonthlyChart() {
    const container = document.getElementById('monthly-chart-wrapper');
    const months = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
    
    const unshaded = calculationResults.monthlyYieldsUnshaded;
    const shaded = calculationResults.monthlyYields;

    const width = container.clientWidth;
    const height = container.clientHeight;

    const maxVal = Math.max(...unshaded, 50);

    const padding = { top: 25, right: 15, bottom: 25, left: 45 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    let svg = `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;

    // Draw horizontal grid lines
    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
        const y = padding.top + chartH - (i / gridLines) * chartH;
        const val = Math.round((i / gridLines) * maxVal);
        svg += `
            <line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="rgba(255,255,255,0.05)" stroke-width="1" />
            <text x="${padding.left - 8}" y="${y + 4}" fill="#64748b" font-size="10" font-family="Plus Jakarta Sans" text-anchor="end">${val} kWh</text>
        `;
    }

    // Bar drawing metrics
    const barWidth = Math.max(8, (chartW / 12) * 0.3);
    const gap = (chartW / 12) * 0.15;
    const step = chartW / 12;

    for (let i = 0; i < 12; i++) {
        const xCenter = padding.left + i * step + step / 2;
        
        // Unshaded bar coordinates
        const valUnshaded = unshaded[i];
        const barHUnshaded = (valUnshaded / maxVal) * chartH;
        const yUnshaded = padding.top + chartH - barHUnshaded;

        // Shaded bar coordinates
        const valShaded = shaded[i];
        const barHShaded = (valShaded / maxVal) * chartH;
        const yShaded = padding.top + chartH - barHShaded;

        // Draw side-by-side or stacked/overlapping bars
        // Overlapping bars: Draw unshaded potential outline, and shaded solid inside
        const xBar = xCenter - barWidth;
        const doubleBarWidth = barWidth * 2;

        // Draw unshaded bar outline
        svg += `
            <rect x="${xBar}" y="${yUnshaded}" width="${doubleBarWidth}" height="${barHUnshaded}" 
                  fill="rgba(245,158,11,0.02)" stroke="var(--color-solar-yellow)" stroke-width="1.5" stroke-dasharray="3 3" rx="2" />
        `;

        // Draw shaded bar filled
        svg += `
            <rect x="${xBar}" y="${yShaded}" width="${doubleBarWidth}" height="${barHShaded}" 
                  fill="url(#solarGrad)" rx="2" />
        `;

        // Value text on top of bar (if height allows)
        if (valShaded > 0) {
            svg += `<text x="${xCenter}" y="${Math.min(yShaded - 6, yUnshaded - 6)}" fill="#f8fafc" font-size="9" font-family="Plus Jakarta Sans" text-anchor="middle" font-weight="600">${valShaded}</text>`;
        }

        // X labels
        svg += `<text x="${xCenter}" y="${padding.top + chartH + 16}" fill="#64748b" font-size="9.5" font-family="Plus Jakarta Sans" text-anchor="middle">${months[i]}</text>`;
    }

    // Gradient definition
    svg += `
        <defs>
            <linearGradient id="solarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#f59e0b" />
                <stop offset="100%" stop-color="#ea580c" />
            </linearGradient>
        </defs>
    `;

    svg += `</svg>`;
    container.innerHTML = svg;
}

// Guide / Info Modal Logic
function initModal() {
    const modal = document.getElementById('guide-modal');
    const trigger = document.getElementById('info-trigger');
    const closeBtn = document.getElementById('guide-close-btn');

    trigger.addEventListener('click', () => {
        modal.classList.add('active');
    });

    closeBtn.addEventListener('click', () => {
        modal.classList.remove('active');
    });

    // Close when clicking background mask
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.remove('active');
        }
    });

    // ESC closes too
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('active')) {
            modal.classList.remove('active');
        }
    });
}

// Notification feedback toast
function showNotification(text, type = 'info') {
    // Delete existing toast if any
    const existing = document.getElementById('toast-notification');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'toast-notification';
    toast.style.position = 'fixed';
    toast.style.bottom = '2rem';
    toast.style.left = '50%';
    toast.style.transform = 'translateX(-50%)';
    toast.style.padding = '0.75rem 1.5rem';
    toast.style.borderRadius = '0.5rem';
    toast.style.fontSize = '0.9rem';
    toast.style.fontWeight = '500';
    toast.style.zIndex = '10000';
    toast.style.boxShadow = '0 10px 25px rgba(0,0,0,0.5)';
    toast.style.pointerEvents = 'none';
    toast.style.transition = 'opacity 0.3s ease';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '0.5rem';

    if (type === 'success') {
        toast.style.background = '#065f46';
        toast.style.color = '#34d399';
        toast.style.border = '1px solid #047857';
        toast.innerHTML = '✅ ' + text;
    } else if (type === 'error') {
        toast.style.background = '#7f1d1d';
        toast.style.color = '#f87171';
        toast.style.border = '1px solid #991b1b';
        toast.innerHTML = '❌ ' + text;
    } else {
        // info
        toast.style.background = '#1e3a8a';
        toast.style.color = '#60a5fa';
        toast.style.border = '1px solid #1d4ed8';
        toast.innerHTML = 'ℹ️ ' + text;
    }

    document.body.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}
