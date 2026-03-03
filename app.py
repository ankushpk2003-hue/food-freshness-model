import streamlit as st
import serial
import serial.tools.list_ports # Windows port helper
import random
import time
from PIL import Image
from model_utils import predict_banana_pil

# ---------------- WINDOWS PORT AUTO-DETECTOR ----------------
def find_arduino_port():
    ports = list(serial.tools.list_ports.comports())
    for p in ports:
        # Most Arduinos identify as 'Arduino' or 'USB Serial'
        if "Arduino" in p.description or "USB Serial" in p.description:
            return p.device
    return None

@st.cache_resource
def get_serial_connection(port):
    if port:
        try:
            return serial.Serial(port, 9600, timeout=0.1)
        except:
            return None
    return None

# ---------------- UI INITIALIZATION ----------------
st.set_page_config(page_title="RipenessAI Pro | Windows", layout="wide")

# Sidebar for Hardware Control
with st.sidebar:
    st.title("📟 System Hardware")
    detected_port = find_arduino_port()
    
    if detected_port:
        st.success(f"Detected: {detected_port}")
        active_port = detected_port
    else:
        st.error("No Arduino Found")
        active_port = st.text_input("Manual COM Port", value="COM3")
    
    simulation_mode = st.toggle("Enable Pitch Simulation", value=not detected_port)

# ---------------- DATA ENGINE ----------------
ser = get_serial_connection(active_port)

def get_gas_reading():
    if simulation_mode:
        return random.randint(350, 450) # Simulated baseline
    if ser and ser.in_waiting > 0:
        try:
            return int(ser.readline().decode('utf-8').strip())
        except:
            return 400
    return 400

# ---------------- MAIN UI ----------------
st.markdown("<h1 style='text-align:center;'>FOOD FRESHNESS DETECTOR</h1>", unsafe_allow_html=True)

# Main Dashboard Card
with st.container():
    col1, col2 = st.columns([1, 1])
    
    gas_val = get_gas_reading()
    
    with col1:
        st.subheader("📡 Sensor Telemetry")
        st.metric("MQ-3 Gas Level", f"{gas_val} PPM", delta="Live" if not simulation_mode else "Simulated")
        st.progress(min(gas_val/1024, 1.0))
        
    with col2:
        st.subheader("📸 Visual Input")
        file = st.file_uploader("Upload Sample", type=['jpg','png','jpeg'])

# Analysis Logic
if file:
    img = Image.open(file).convert("RGB")
    label, conf, _ = predict_banana_pil(img)
    
    # Calculate Fusion
    gas_impact = min((gas_val - 200) / 600, 1.0) if gas_val > 200 else 0
    fusion_score = (conf * 0.7) + (gas_impact * 0.3)
    
    st.divider()
    res_l, res_r = st.columns(2)
    
    with res_l:
        st.image(img, use_container_width=True)
    
    with res_r:
        st.header(f"Result: {label}")
        st.write(f"Confidence Index: **{fusion_score*100:.1f}%**")
        
        if gas_val > 600 and label == "Unripe":
            st.warning("⚠️ Data Anomaly: Visual is Unripe, but Gas is High. Possible internal contamination.")
        elif gas_val > 750:
            st.error("🚨 Critical Alert: High Ethanol concentration detected!")

# Windows-friendly refresh
time.sleep(0.5)
st.rerun()