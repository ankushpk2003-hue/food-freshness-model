import uvicorn
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel
import serial
import serial.tools.list_ports
import random
import time
import io
import base64
from PIL import Image
from model_utils import predict_banana_pil
import os

app = FastAPI()

# Global Hardware State
simulation_mode = True
active_port = "COM3"
ser = None

def find_arduino_port():
    ports = list(serial.tools.list_ports.comports())
    for p in ports:
        if "Arduino" in p.description or "USB Serial" in p.description:
            return p.device
    return None

def get_serial_connection(port):
    if port:
        try:
            return serial.Serial(port, 9600, timeout=0.1)
        except:
            return None
    return None

# Try auto-detecting hardware on startup
auto_port = find_arduino_port()
if auto_port:
    active_port = auto_port
    simulation_mode = False
    ser = get_serial_connection(active_port)

class SettingsModel(BaseModel):
    simulation_mode: bool
    active_port: str

@app.post("/api/settings")
def update_settings(settings: SettingsModel):
    global simulation_mode, active_port, ser
    simulation_mode = settings.simulation_mode
    active_port = settings.active_port
    if not simulation_mode:
        if ser is None or ser.port != active_port:
            if ser:
                ser.close()
            ser = get_serial_connection(active_port)
    return {"status": "success", "simulation_mode": simulation_mode, "active_port": active_port}

@app.get("/api/telemetry")
def get_telemetry():
    global ser
    gas_val = 400
    is_connected = False
    
    if simulation_mode:
        # random walk for simulation baseline
        gas_val = random.randint(350, 450)
        if random.random() > 0.95:
            gas_val = random.randint(650, 850)
    else:
        if ser and ser.is_open:
            is_connected = True
            if ser.in_waiting > 0:
                try:
                    line = ser.readline().decode('utf-8').strip()
                    if line:
                        gas_val = int(line)
                except:
                    gas_val = 400
        else:
             gas_val = 400
    
    return {
        "gas_value": gas_val, 
        "simulation_mode": simulation_mode, 
        "active_port": active_port,
        "is_connected": is_connected
    }

class AnalyzeRequest(BaseModel):
    image_data: str  # Base64 standard format "data:image/jpeg;base64,... "
    gas_value: int

@app.post("/api/analyze")
def analyze(req: AnalyzeRequest):
    try:
        # Strip the data metadata format header completely if it exists
        if "," in req.image_data:
            base64_str = req.image_data.split(",")[1]
        else:
            base64_str = req.image_data
            
        img_bytes = base64.b64decode(base64_str)
        img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        
        # Original AI logic integration
        label, conf, _ = predict_banana_pil(img)
        
        # Computed Fusion Index matching Streamlit
        gas_val = req.gas_value
        gas_impact = min((gas_val - 200) / 600, 1.0) if gas_val > 200 else 0
        fusion_score = (conf * 0.7) + (gas_impact * 0.3)
        fusion_pct = round(fusion_score * 100)
        
        return {
            "label": label,
            "confidence": conf,
            "fusion_score": fusion_pct,
            "gas_impact": gas_impact
        }
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

# Base routes to serve the frontend directly via the FastAPI backend root
@app.get("/")
def serve_index():
    return FileResponse("frontend/index.html")
    
@app.get("/{filename}")
def serve_files(filename: str):
    if os.path.exists(f"frontend/{filename}"):
        return FileResponse(f"frontend/{filename}")
    return FileResponse("frontend/index.html")

if __name__ == "__main__":
    uvicorn.run("api:app", host="0.0.0.0", port=8000, reload=True)
