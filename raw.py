import streamlit as st
import tensorflow as tf
import numpy as np
from PIL import Image

# --- 1. PAGE CONFIG ---
st.set_page_config(page_title="Fruit Quality AI", page_icon="🍎")

# Custom Styling
st.markdown("""
    <style>
    .stAlert { border-radius: 10px; }
    .status-box { padding: 20px; border-radius: 10px; text-align: center; font-size: 24px; font-weight: bold; }
    </style>
    """, unsafe_allow_html=True)

# --- 2. LOAD MODEL ---
@st.cache_resource
def load_fruit_model():
    # Ensure this filename matches your file in the VS Code folder
    return tf.keras.models.load_model('best_model.h5')

try:
    model = load_best_model()
    # DEFINING YOUR 4 CLASSES
    # IMPORTANT: Ensure this order matches how you trained your model!
    class_names = ['Fresh/Ripe', 'Overripe', 'Rotten', 'Unripe']
except Exception as e:
    st.error(f"Model not found! Make sure 'fruit_model.h5' is in the same folder as this script.")
    st.stop()

# --- 3. UI ---
st.title("🍎 Fruit Ripeness & Quality Detector")
st.write("Upload a photo to determine if the fruit is **Unripe, Ripe, Overripe, or Rotten**.")

uploaded_file = st.file_uploader("Upload Fruit Image", type=["jpg", "png", "jpeg"])

if uploaded_file:
    # Display Image
    image = Image.open(uploaded_file)
    st.image(image, caption="Uploaded Image", use_container_width=True)
    
    if st.button("Predict Quality"):
        with st.spinner("Analyzing..."):
            # PRE-PROCESSING
            img = image.resize((224, 224)) # Adjust to your model's input size
            img_array = np.array(img) / 255.0
            img_array = np.expand_dims(img_array, axis=0)

            # PREDICTION
            predictions = model.predict(img_array)
            score = tf.nn.softmax(predictions[0])
            result_class = class_names[np.argmax(score)]
            confidence = 100 * np.max(score)

            # --- 4. BEAUTIFUL RESULTS ---
            st.divider()
            st.subheader(f"Prediction: {result_class}")
            st.progress(int(confidence))
            st.write(f"Confidence: {confidence:.2f}%")

            # Color-coded feedback
            if result_class == 'Fresh/Ripe':
                st.success("✅ Perfect for eating!")
            elif result_class == 'Unripe':
                st.info("⏳ Wait a few days for it to ripen.")
            elif result_class == 'Overripe':
                st.warning("⚠️ Use it soon (Good for smoothies/baking!)")
            else:
                st.error("❌ Rotten. Do not consume.")

else:
    st.info("Waiting for image upload...")