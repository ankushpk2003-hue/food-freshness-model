document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const simToggle = document.getElementById('sim-toggle');
    const telemetryBadge = document.getElementById('telemetry-badge');
    const gasValueEl = document.getElementById('gas-value');
    const gasProgressEl = document.getElementById('gas-progress');
    const statusText = document.getElementById('status-text');
    const uploadZone = document.getElementById('upload-zone');
    const fileInput = document.getElementById('file-input');
    const imagePreview = document.getElementById('image-preview');
    const previewImg = document.getElementById('preview-img');
    const uploadContent = document.getElementById('upload-content');
    const btnRemoveImg = document.getElementById('btn-remove-img');
    
    // Webcam specific elements
    const btnOpenCamera = document.getElementById('btn-open-camera');
    const webcamView = document.getElementById('webcam-view');
    const webcamVideo = document.getElementById('webcam-video');
    const btnCapture = document.getElementById('btn-capture');
    const btnCloseCamera = document.getElementById('btn-close-camera');
    const webcamCanvas = document.getElementById('webcam-canvas');
    
    let stream = null;

    const btnAnalyze = document.getElementById('btn-analyze');
    const btnReset = document.getElementById('btn-reset');
    
    const resultsLoader = document.getElementById('results-loader');
    const resultsSection = document.getElementById('results-section');
    const resultImg = document.getElementById('result-img');
    const resultLabel = document.getElementById('result-label');
    const fusionScore = document.getElementById('fusion-score');
    const confCircle = document.getElementById('conf-circle');
    const alertsContainer = document.getElementById('alerts-container');

    // State variables
    let gasValue = 400;
    let isSimulation = true;
    let telemetryInterval;
    let currentImageFile = null;

    // --- TELEMETRY SIMULATION ---
    function updateGasUI(val) {
        gasValueEl.textContent = val;
        
        // Progress bar logic (max 1024)
        const percent = Math.min((val / 1024) * 100, 100);
        gasProgressEl.style.width = `${percent}%`;

        // Color coding based on Streamlit logic (>600 warning, >750 critical)
        let color = 'var(--success)';
        let gradient = 'linear-gradient(90deg, var(--success), #34d399)';
        
        if (val > 750) {
            color = 'var(--danger)';
            gradient = 'linear-gradient(90deg, var(--danger), #f87171)';
        } else if (val > 600) {
            color = 'var(--warning)';
            gradient = 'linear-gradient(90deg, var(--warning), #fbbf24)';
        }
        
        gasValueEl.style.color = color;
        gasProgressEl.style.background = gradient;
    }

    async function pollTelemetry() {
        try {
            const res = await fetch('/api/telemetry');
            if (res.ok) {
                const data = await res.json();
                gasValue = data.gas_value;
                updateGasUI(gasValue);
                
                if (data.simulation_mode !== isSimulation) {
                    isSimulation = data.simulation_mode;
                    simToggle.checked = isSimulation;
                }
                
                if (isSimulation) {
                    telemetryBadge.textContent = "Simulated";
                    statusText.textContent = "Simulation Mode Enabled";
                    statusText.previousElementSibling.className = "status-indicator online";
                } else {
                    telemetryBadge.textContent = "Live";
                    if (data.is_connected) {
                        statusText.textContent = (data.active_port || "Hardware") + " Connected";
                        statusText.previousElementSibling.className = "status-indicator online";
                    } else {
                        statusText.textContent = "Hardware Disconnected";
                        statusText.previousElementSibling.className = "status-indicator offline";
                    }
                }
            }
        } catch (err) {
            console.error("Telemetry Error:", err);
        }
    }

    async function toggleSimulation(e) {
        isSimulation = e.target.checked;
        const portSelect = document.getElementById('com-port');
        const port = portSelect ? portSelect.value : "COM3";
        
        try {
            await fetch('/api/settings', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({simulation_mode: isSimulation, active_port: port})
            });
        } catch (err) {
            console.error("Settings Update Error:", err);
        }
    }

    simToggle.addEventListener('change', toggleSimulation);
    // Initialize realtime connection to FastAPI backend
    telemetryInterval = setInterval(pollTelemetry, 800);

    // --- FILE UPLOAD & WEBCAM HANDLING ---
    uploadZone.addEventListener('click', (e) => {
        // Prevent generic upload area clicks from firing when clicking specific buttons
        if(e.target === btnRemoveImg || btnRemoveImg.contains(e.target)) return;
        if(e.target === btnOpenCamera || btnOpenCamera.contains(e.target)) return;
        if(e.target === btnCapture || btnCapture.contains(e.target)) return;
        if(e.target === btnCloseCamera || btnCloseCamera.contains(e.target)) return;
        
        // Don't trigger file upload if the webcam view is actively visible
        if(!webcamView.classList.contains('hidden')) return;
        
        fileInput.click();
    });

    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.classList.remove('dragover');
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('dragover');
        if (e.dataTransfer.files.length) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) {
            handleFile(e.target.files[0]);
        }
    });

    function handleFile(file) {
        if (!file.type.match('image.*')) {
            alert("Please upload an image file (JPG, PNG)");
            return;
        }
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            previewImg.src = dataUrl;
            resultImg.src = dataUrl; // Preload in results
            currentImageFile = dataUrl; // Store the Base64 string for FastAPI!
            
            uploadContent.classList.add('hidden');
            imagePreview.classList.remove('hidden');
            
            btnAnalyze.classList.remove('disabled');
            btnAnalyze.removeAttribute('disabled');
        };
        reader.readAsDataURL(file);
    }

    btnRemoveImg.addEventListener('click', (e) => {
        e.stopPropagation();
        currentImageFile = null;
        fileInput.value = '';
        imagePreview.classList.add('hidden');
        uploadContent.classList.remove('hidden');
        btnAnalyze.classList.add('disabled');
        btnAnalyze.setAttribute('disabled', 'true');
        resultsSection.classList.add('hidden');
    });

    // --- WEBCAM LOGIC ---
    btnOpenCamera.addEventListener('click', async (e) => {
        e.stopPropagation();
        uploadContent.classList.add('hidden');
        webcamView.classList.remove('hidden');
        
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
            webcamVideo.srcObject = stream;
        } catch (err) {
            console.error("Error accessing webcam:", err);
            alert("Could not access webcam. Please ensure permissions are granted.");
            closeWebcam();
        }
    });

    btnCapture.addEventListener('click', (e) => {
        e.stopPropagation();
        if(!stream) return;
        
        // Draw the current video frame onto the hidden canvas
        webcamCanvas.width = webcamVideo.videoWidth;
        webcamCanvas.height = webcamVideo.videoHeight;
        webcamCanvas.getContext('2d').drawImage(webcamVideo, 0, 0);
        
        // Export to data URL (looks like a generic file to the UI logic)
        const dataUrl = webcamCanvas.toDataURL('image/jpeg');
        
        previewImg.src = dataUrl;
        resultImg.src = dataUrl; 
        currentImageFile = dataUrl; // Give it a truthy mock value so AI Analysis becomes clickable
        
        // Switch UI to standard image preview mode
        webcamView.classList.add('hidden');
        imagePreview.classList.remove('hidden');
        btnAnalyze.classList.remove('disabled');
        btnAnalyze.removeAttribute('disabled');
        
        // Shut down the hardware camera light/feed
        stopCameraStreams();
    });

    btnCloseCamera.addEventListener('click', (e) => {
        e.stopPropagation();
        closeWebcam();
    });

    function closeWebcam() {
        stopCameraStreams();
        webcamView.classList.add('hidden');
        uploadContent.classList.remove('hidden');
    }

    function stopCameraStreams() {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            stream = null;
        }
    }

    // --- AI ANALYSIS LOGIC (API INTEGRATION) ---
    btnAnalyze.addEventListener('click', async () => {
        if (!currentImageFile) return;
        
        // UI transitions
        btnAnalyze.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing...';
        btnAnalyze.classList.add('disabled');
        resultsSection.classList.add('hidden');
        resultsLoader.classList.remove('hidden');
        
        await executeAnalysis();
        
        // Revert button
        btnAnalyze.innerHTML = 'Run AI Analysis <i class="fa-solid fa-wand-magic-sparkles"></i>';
        btnAnalyze.classList.remove('disabled');
        
        // Show results
        resultsLoader.classList.add('hidden');
        resultsSection.classList.remove('hidden');
        
        // Scroll to results
        resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    async function executeAnalysis() {
        try {
            const response = await fetch('/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    image_data: currentImageFile,
                    gas_value: gasValue
                })
            });
            
            if (!response.ok) throw new Error("API responded with an error");
            
            const data = await response.json();
            const label = data.label;
            const fusionPercentage = data.fusion_score;
            
            // Update UI
            resultLabel.textContent = label;
            fusionScore.textContent = `${fusionPercentage}%`;
            
            // Animate circular chart (stroke-dasharray total is 100)
            confCircle.style.strokeDasharray = `${fusionPercentage}, 100`;
            
            // Dynamic coloring for results
            if (label === "Spoiled") resultLabel.style.color = "var(--danger)";
            else if (label === "Unripe") resultLabel.style.color = "var(--warning)";
            else resultLabel.style.color = "var(--success)";
            
            if(fusionPercentage < 60) confCircle.style.stroke = "var(--danger)";
            else if (fusionPercentage < 80) confCircle.style.stroke = "var(--warning)";
            else confCircle.style.stroke = "var(--success)";

            // Evaluate Alerts based on App.py logic
            alertsContainer.innerHTML = ''; // Clear previous
            
            if (gasValue > 600 && label === "Unripe") {
                createAlert(
                    "warning", 
                    "fa-triangle-exclamation", 
                    "Data Anomaly", 
                    "Visual is Unripe, but Gas is High. Possible internal contamination."
                );
            } else if (gasValue > 750) {
                createAlert(
                    "danger", 
                    "fa-skull-crossbones", 
                    "Critical Alert", 
                    "High Ethanol concentration detected!"
                );
            } else if (label === "Spoiled") {
                createAlert(
                    "danger", 
                    "fa-biohazard", 
                    "Spoilage Detected", 
                    "Do not consume. Sample shows significant rot."
                );
            } else if (gasValue < 600 && label === "Ripe") {
                createAlert(
                    "success", 
                    "fa-circle-check", 
                    "Optimal Freshness", 
                    "Ready for consumption, measurements within ideal parameters."
                );
            }
        } catch (err) {
            console.error("Analysis Error:", err);
            alertsContainer.innerHTML = '';
            createAlert("danger", "fa-network-wired", "Backend Connection Failed", "Make sure the FastAPI server is running.");
        }
    }

    function createAlert(type, iconClass, title, message) {
        // e.g., type = 'warning', 'danger', 'success' (mapping success style similarly)
        let alertTypeClass = `alert-${type}`;
        if(type === 'success') {
            // Add dynamic success styling if not in CSS
            alertTypeClass = 'alert-success'; 
        }

        const alertHTML = `
            <div class="alert ${alertTypeClass}" ${type === 'success' ? 'style="background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.2); color:#6ee7b7;"' : ''}>
                <i class="fa-solid ${iconClass} text-xl pt-1"></i>
                <div class="alert-content">
                    <h5 class="font-bold mb-1">${title}</h5>
                    <p class="text-sm opacity-90">${message}</p>
                </div>
            </div>
        `;
        alertsContainer.insertAdjacentHTML('beforeend', alertHTML);
    }

    // Reset button
    btnReset.addEventListener('click', () => {
        resultsSection.classList.add('hidden');
        btnRemoveImg.click(); // Clears image and scrolls up naturally
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
});
